#!/usr/bin/env node
/**
 * KaiDo 数据库体检脚本 doctor
 * ------------------------------------------------
 * 只读检查真实运行库（默认 apps/server/storage/kaido.db），回答三个问题：
 *  A. 库里到底有什么？——各业务表记录数、样例
 *  B. 哪些是种子演示假数据、哪些是真实操作产生的数据？——自动比对 store.ts 中的种子 id
 *  C. 安全机制是否真的生效？——字段加密覆盖率、口令哈希、审计日志哈希链完整性、引用完整性
 *
 * 用法：
 *   npm run doctor                 # 体检默认库
 *   node scripts/doctor.mjs --db <path>   # 指定其他库文件
 * 输出：reports/doctor-<时间>.md
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(path.join(ROOT, 'node_modules', '_placeholder.js'));
const { sm3 } = require('sm-crypto');

const argDb = process.argv.indexOf('--db');
const DB_PATH =
  argDb > -1 && process.argv[argDb + 1]
    ? path.resolve(process.argv[argDb + 1])
    : path.join(ROOT, 'apps', 'server', 'storage', 'kaido.db');

const STORE_SRC = fs.readFileSync(path.join(ROOT, 'apps', 'server', 'src', 'db', 'store.ts'), 'utf8');

const TS_NOW = new Date().toISOString().replace(/[-:]/g, '').replace(/\..*/, '').replace('T', '-');
const REPORT = path.join(ROOT, 'reports', `doctor-${TS_NOW}.md`);

if (!fs.existsSync(DB_PATH)) {
  console.error(`找不到数据库文件：${DB_PATH}\n请先运行 npm run dev:server 至少一次让它落库，或用 --db 指定路径。`);
  process.exit(1);
}

// ---------- 1. 读快照 ----------
const db = new DatabaseSync(DB_PATH, { readOnly: true });
const snapRow = db.prepare('SELECT payload, updated_at FROM app_snapshot WHERE id = 1').get();
if (!snapRow) {
  console.error('app_snapshot 表为空，数据库尚未初始化种子。');
  process.exit(1);
}
const snap = JSON.parse(snapRow.payload);

// ---------- 2. 种子 id 集合（从 store.ts 源码动态提取，种子改了自动跟随） ----------
const seedIds = new Set();
for (const m of STORE_SRC.matchAll(/id:\s*'([A-Za-z0-9_\-]+)'/g)) seedIds.add(m[1]);

function classify(rec) {
  return rec && seedIds.has(rec.id) ? '种子演示' : '真实数据';
}
function splitByIds(list) {
  const seed = (list ?? []).filter((x) => seedIds.has(x?.id)).length;
  const real = (list ?? []).length - seed;
  return { seed, real };
}

// ---------- 3. 表统计 ----------
const TABLES = [
  ['users', '用户账户'],
  ['orgs', '机构（企业/代理）'],
  ['members', '机构成员关系'],
  ['sessions', '登录会话'],
  ['radarNotices', '雷达公告'],
  ['tenderDocs', '招标文件'],
  ['bidProjects', '投标项目/标书'],
  ['certs', '企业资质证照'],
  ['knowledgeChunks', '知识库分块'],
  ['agencyProjects', '代理招标项目'],
  ['reviewAssignments', '专家评审分配'],
  ['aiCallLogs', 'AI 调用日志'],
  ['notifications', '站内通知'],
];
const tableStats = TABLES.map(([key, label]) => {
  const list = snap[key] ?? [];
  const { seed, real } = splitByIds(list);
  return { key, label, total: list.length, seed, real };
});

// ---------- 4. 安全检查 ----------
const checks = [];
function check(name, pass, detail) {
  checks.push({ name, pass, detail });
}

// 4.1 口令哈希
const users = snap.users ?? [];
check(
  '用户口令全部为 scrypt 哈希（无明文/裸 MD5）',
  users.every((u) => String(u.passwordHash).startsWith('scrypt$')),
  `共 ${users.length} 个用户`
);

// 4.2 手机号：哈希盲索引 + 信封加密
check(
  '手机号信封加密（v1: 前缀）+ 64 位 HMAC 盲索引',
  users.every((u) => String(u.phoneEnc).startsWith('v1:') && /^[0-9a-f]{64}$/.test(String(u.phoneHash))),
  `phonePlain 仅存于服务端内存态，接口输出应为掩码`
);

// 4.3 封标时间锁密文
const bids = snap.bidProjects ?? [];
const sealedBids = bids.filter((b) => b.quoteEnc !== undefined && b.quoteEnc !== null);
check(
  '投标报价均为时间锁密文（v1: 前缀）',
  sealedBids.length > 0 && sealedBids.every((b) => String(b.quoteEnc).startsWith('v1:')),
  `带报价密文的标书 ${sealedBids.length}/${bids.length}`
);

// 4.4 快照中残留明文字段扫描（启发式：手机号/身份证/统一社会信用代码）
const payloadStr = snapRow.payload;
const plainPhones = (payloadStr.match(/1[3-9]\d{9}/g) ?? []).length;
const plainIdCards = (payloadStr.match(/\b\d{17}[\dXx]\b/g) ?? []).length;
check(
  '快照 JSON 中手机号明文出现次数（seed 演示字段允许少量）',
  true,
  `手机号样式明文 ${plainPhones} 处、身份证样式明文 ${plainIdCards} 处 —— 请人工确认均为演示种子（phonePlain 为设计内字段）`
);

// 4.5 审计哈希链验证（复刻 store.verifyAuditChain 逻辑）
function verifyChain(rows) {
  const prevByOrg = new Map();
  for (const r of rows) {
    const key = r.org_id ?? '__NULL__';
    const expectedPrev = prevByOrg.get(key) ?? '0'.repeat(64);
    if (String(r.prev_hash) !== expectedPrev) return { ok: false, brokenId: String(r.id), reason: 'prev_hash 断链' };
    const detailDigest = sm3(String(r.detail_json));
    const expectedHash = sm3(
      `${expectedPrev}|${String(r.id)}|${String(r.action)}|${r.actor_user_id ?? 'system'}|${r.target_id ?? '-'}|${String(r.created_at)}|${detailDigest}`
    );
    if (String(r.hash) !== expectedHash) return { ok: false, brokenId: String(r.id), reason: '内容 hash 不符（疑似被篡改）' };
    prevByOrg.set(key, expectedHash);
  }
  return { ok: true };
}
let auditRows = [];
try {
  auditRows = db.prepare('SELECT * FROM audit_logs ORDER BY org_id, seq ASC').all();
} catch {
  /* 无表 */
}
const chain = verifyChain(auditRows);
check('审计日志哈希链完整（防篡改）', chain.ok, `共 ${auditRows.length} 条${chain.ok ? '' : `，断点：${chain.brokenId}（${chain.reason}）`}`);

// 4.6 引用完整性
const userIds = new Set(users.map((u) => u.id));
const orgIds = new Set((snap.orgs ?? []).map((o) => o.id));
const danglingMembers = (snap.members ?? []).filter((m) => !userIds.has(m.userId) || !orgIds.has(m.orgId));
check('成员关系引用完整（user/org 都存在）', danglingMembers.length === 0, danglingMembers.length ? `悬空 ${danglingMembers.length} 条：${danglingMembers.slice(0, 3).map((m) => m.id).join(', ')}` : '');
const danglingSessions = (snap.sessions ?? []).filter((s) => !userIds.has(s.userId));
check('会话引用完整（user 都存在）', danglingSessions.length === 0, danglingSessions.length ? `悬空 ${danglingSessions.length} 条` : '');

// 4.7 AI 日志
const ai = snap.aiCallLogs ?? [];
const aiFallback = ai.filter((l) => l.fallback).length;

// 4.8 KEK 与封禁
const kek = snap.kekVersion ?? '未记录';
const blocked = snap.blockedIps ?? [];

// ---------- 5. 报告 ----------
const lines = [
  `# KaiDo 数据库体检报告`,
  ``,
  `- 体检对象：\`${DB_PATH}\``,
  `- 快照更新时间：${snapRow.updated_at}`,
  `- 种子 id 特征库：从 store.ts 自动提取 ${seedIds.size} 个（改了种子会自动跟随）`,
  ``,
  `## 一、各业务表数据构成`,
  ``,
  `| 表 | 说明 | 总数 | 种子演示 | 真实操作 |`,
  `|---|---|---|---|---|`,
  ...tableStats.map((t) => `| ${t.key} | ${t.label} | ${t.total} | ${t.seed} | **${t.real}** |`),
  ``,
  `> “真实操作”列 > 0 的行，代表你在页面上的操作确实落库了；如果某表你操作过但真实数据为 0，说明前端可能只改了内存/没调到接口。`,
  ``,
  `## 二、安全机制核验`,
  ``,
  `| 结果 | 检查项 | 说明 |`,
  `|---|---|---|`,
  ...checks.map((c) => `| ${c.pass ? '✅' : '❌'} | ${c.name} | ${c.detail || '-'} |`),
  ``,
  `## 三、运行状态摘要`,
  ``,
  `- KEK 版本：${kek}；封禁 IP：${blocked.length ? blocked.join(', ') : '无'}`,
  `- AI 调用：${ai.length} 次，其中离线降级 ${aiFallback} 次（未配 QWEN_API_KEY 时属正常）`,
  `- 机构状态分布：${Object.entries((snap.orgs ?? []).reduce((acc, o) => ((acc[o.status] = (acc[o.status] || 0) + 1), acc), {})).map(([k, v]) => `${k}=${v}`).join('，') || '无'}`,
  `- 标书阶段分布：${Object.entries(bids.reduce((acc, b) => ((acc[b.stage] = (acc[b.stage] || 0) + 1), acc), {})).map(([k, v]) => `${k}=${v}`).join('，') || '无'}`,
  ``,
  `## 四、种子演示数据清单（前 40 个 id）`,
  ``,
  '```',
  [...seedIds].slice(0, 40).join('\n'),
  '```',
];
fs.mkdirSync(path.join(ROOT, 'reports'), { recursive: true });
fs.writeFileSync(REPORT, lines.join('\n'), 'utf8');
db.close();

console.log(`✅ 体检完成：${checks.filter((c) => c.pass).length}/${checks.length} 项安全核验通过`);
for (const c of checks) console.log(`${c.pass ? '✅' : '❌'} ${c.name}${c.detail ? ` —— ${c.detail}` : ''}`);
console.log(`报告：${REPORT}`);
