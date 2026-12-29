#!/usr/bin/env node
/**
 * KaiDo 一键接口体检脚本 qa-suite
 * ------------------------------------------------
 * 自动完成：
 *  1. 在独立端口(8790)+独立临时 SQLite 库拉起后端（不碰你的演示数据）
 *  2. 正向联动测试：三端登录 → 切空间 → 核心读链路
 *  3. 负向安全测试：未登录 / 跨空间越权 / 越权管理端 / 时间锁 / 非法输入 / 专家回避
 *  4. 落库验证：调用写接口后，直接读临时 SQLite 确认数据真的写入 + 审计日志增长
 *  5. 生成 Markdown 报告 reports/qa-report-*.md，并清理临时库与进程
 *
 * 用法： npm run qa        （根目录）
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SERVER_DIR = path.join(ROOT, 'apps', 'server');
const TSX_CLI = path.join(ROOT, 'node_modules', 'tsx', 'dist', 'cli.mjs');
const PORT = 8790;
const BASE = `http://127.0.0.1:${PORT}`;

const runId = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 12);
const TMP_DB = path.join(os.tmpdir(), `kaido-qa-${runId}.db`);
const REPORT_DIR = path.join(ROOT, 'reports');
const REPORT = path.join(REPORT_DIR, `qa-report-${runId}.md`);

const results = []; // {group,name,expect,actual,pass,detail}
let serverProc = null;

function record(group, name, expect, actual, pass, detail = '') {
  results.push({ group, name, expect, actual, pass, detail });
  const mark = pass ? '✅' : '❌';
  console.log(`${mark} [${group}] ${name}${pass ? '' : `  期望=${expect} 实际=${actual} ${detail}`}`);
}

async function req(method, urlPath, { token, body } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${BASE}${urlPath}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  let json = null;
  try {
    json = await res.json();
  } catch {
    /* empty body */
  }
  return { status: res.status, json };
}

async function login(phone, password) {
  const r = await req('POST', '/api/v1/auth/login', {
    method: undefined,
    body: { type: 'password', dialCode: '+86', phone, password },
  });
  return r;
}

async function loginAndSwitch(phone, password, ws, orgId) {
  const r = await login(phone, password);
  if (r.status !== 200 || !r.json?.accessToken) {
    return { ok: false, resp: r };
  }
  let token = r.json.accessToken;
  const active = r.json.activeWorkspace;
  if (!active || active.ws !== ws) {
    const sw = await req('POST', '/api/v1/auth/switch-workspace', {
      token,
      body: { ws, ...(orgId ? { orgId } : {}) },
    });
    if (sw.status !== 200 || !sw.json?.accessToken) {
      return { ok: false, resp: sw };
    }
    token = sw.json.accessToken;
  }
  return { ok: true, token, workspaces: r.json.workspaces };
}

function waitForServer(timeoutMs = 45000) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const tick = async () => {
      try {
        const res = await fetch(`${BASE}/healthz`);
        if (res.ok) return resolve();
      } catch {
        /* not up yet */
      }
      if (Date.now() - start > timeoutMs) return reject(new Error('后端启动超时'));
      setTimeout(tick, 500);
    };
    tick();
  });
}

function startServer() {
  if (!fs.existsSync(TSX_CLI)) {
    throw new Error(`找不到 tsx：${TSX_CLI}，请先在根目录执行 npm install`);
  }
  const sharedDist = path.join(ROOT, 'packages', 'shared', 'dist', 'index.js');
  if (!fs.existsSync(sharedDist)) {
    console.log('共享包尚未构建，先执行 npm run build -w @kaido/shared ...');
    spawnSyncNpm(['run', 'build', '-w', '@kaido/shared']);
  }
  serverProc = spawn(process.execPath, [TSX_CLI, 'src/main.ts'], {
    cwd: SERVER_DIR,
    env: {
      ...process.env,
      PORT: String(PORT),
      HOST: '127.0.0.1',
      SQLITE_PATH: TMP_DB,
      DEMO_MODE: 'true',
      NODE_ENV: 'development',
      // tsx 的 IPC socket 路径受 macOS 104 字符限制，固定用短临时目录
      TMPDIR: process.platform === 'win32' ? process.env.TMPDIR : '/tmp',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let logBuf = '';
  serverProc.stdout.on('data', (d) => (logBuf += d));
  serverProc.stderr.on('data', (d) => (logBuf += d));
  serverProc.on('exit', (code) => {
    if (code !== 0 && code !== null && !cleanupDone) {
      console.error(`后端进程异常退出 code=${code}\n${logBuf.slice(-2000)}`);
    }
  });
}

function spawnSyncNpm(args) {
  const { spawnSync } = require_child();
  const r = spawnSync('npm', args, { cwd: ROOT, stdio: 'inherit', shell: process.platform === 'win32' });
  if (r.status !== 0) throw new Error(`npm ${args.join(' ')} 失败`);
}
function require_child() {
  return { spawnSync: globalThis.__spawnSync };
}

let cleanupDone = false;
function cleanup() {
  cleanupDone = true;
  if (serverProc && !serverProc.killed) {
    serverProc.kill('SIGTERM');
  }
  for (const f of [TMP_DB, TMP_DB + '-wal', TMP_DB + '-shm']) {
    try {
      fs.rmSync(f, { force: true });
    } catch {
      /* ignore */
    }
  }
}

function assertEq(group, name, expectedStatus, resp, extraCheck) {
  const actual = `${resp.status}${resp.json?.code ? `/${resp.json.code}` : ''}`;
  let pass = resp.status === expectedStatus;
  let detail = resp.json?.message ?? resp.json?.code ?? '';
  if (pass && extraCheck) {
    const c = extraCheck(resp.json);
    if (c !== true) {
      pass = false;
      detail = typeof c === 'string' ? c : '响应结构断言失败';
    }
  }
  record(group, name, String(expectedStatus), actual, pass, detail);
}

async function main() {
  // 用 child_process.spawnSync 直接引入，避免包装函数
  const cp = await import('node:child_process');
  globalThis.__spawnSync = cp.spawnSync;

  console.log('== 1/4 拉起独立后端（临时库，不影响演示数据）==');
  startServer();
  await waitForServer();
  console.log(`后端就绪：${BASE}  临时库：${TMP_DB}`);

  console.log('== 2/4 正向联动测试 ==');
  const h = await req('GET', '/healthz');
  record('正向', 'GET /healthz 服务健康', '200', String(h.status), h.status === 200);

  const bidder = await loginAndSwitch('13800000001', 'Kaido@2026', 'bidder');
  record('正向', '投标人登录+切空间(林致远/B_ADMIN)', '200', bidder.ok ? '200' : String(bidder.resp?.status), bidder.ok, bidder.resp?.json?.message);
  const agency = await loginAndSwitch('13800000002', 'Kaido@2026', 'agency');
  record('正向', '代理登录+切空间(苏明华/A_PM)', '200', agency.ok ? '200' : String(agency.resp?.status), agency.ok, agency.resp?.json?.message);
  const expert = await loginAndSwitch('13800000003', 'Kaido@2026', 'expert');
  record('正向', '专家登录+切空间(陈志明/E_EXPERT)', '200', expert.ok ? '200' : String(expert.resp?.status), expert.ok, expert.resp?.json?.message);

  if (bidder.ok) {
    assertEq('正向', 'GET /me 当前用户', 200, await req('GET', '/api/v1/me', { token: bidder.token }), (j) => j?.user?.name === '林致远' || 'user.name 不符');
    assertEq('正向', 'GET /b/home 投标人工作台', 200, await req('GET', '/api/v1/b/home', { token: bidder.token }));
    assertEq('正向', 'GET /b/radar/notices 商机雷达', 200, await req('GET', '/api/v1/b/radar/notices', { token: bidder.token }), (j) => (j?.notices?.length >= 5 ? true : `公告数=${j?.notices?.length}`));
    assertEq('正向', 'GET /b/bids 标书列表', 200, await req('GET', '/api/v1/b/bids', { token: bidder.token }));
    assertEq('正向', 'GET /b/check 合规体检', 200, await req('GET', '/api/v1/b/check', { token: bidder.token }));
    assertEq('正向', 'GET /b/knowledge 知识库', 200, await req('GET', '/api/v1/b/knowledge', { token: bidder.token }));
  }
  if (agency.ok) {
    assertEq('正向', 'GET /a/home 代理工作台', 200, await req('GET', '/api/v1/a/home', { token: agency.token }));
    assertEq('正向', 'GET /a/projects 项目列表', 200, await req('GET', '/api/v1/a/projects', { token: agency.token }));
    assertEq('正向', 'GET /a/experts/prj_001 专家候选', 200, await req('GET', '/api/v1/a/experts/prj_001', { token: agency.token }), (j) => (Array.isArray(j?.candidates) ? true : 'candidates 缺失'));
  }
  if (expert.ok) {
    assertEq('正向', 'GET /e/tasks 评审任务', 200, await req('GET', '/api/v1/e/tasks', { token: expert.token }));
  }
  assertEq('正向', 'GET /system/time 服务器时间', 200, await req('GET', '/api/v1/system/time'));

  console.log('== 3/4 负向安全测试（越权/异常输入/时间锁）==');
  assertEq('负向', '无 token 访问 /me 应 401', 401, await req('GET', '/api/v1/me'));
  if (bidder.ok && agency.ok && expert.ok) {
    assertEq('负向', '投标人 token 访问代理端 /a/projects 应 403', 403, await req('GET', '/api/v1/a/projects', { token: bidder.token }));
    assertEq('负向', '投标人 token 访问专家端 /e/tasks 应 403', 403, await req('GET', '/api/v1/e/tasks', { token: bidder.token }));
    assertEq('负向', '代理 token 访问投标端 /b/bids 应 403', 403, await req('GET', '/api/v1/b/bids', { token: agency.token }));
    assertEq('负向', '普通企业用户访问管理端 /admin/sys/overview 应 403', 403, await req('GET', '/api/v1/admin/sys/overview', { token: bidder.token }));
    assertEq('负向', '投标人 token 调 ops/reset-seed 应 403', 403, await req('POST', '/api/v1/ops/reset-seed', { token: bidder.token }));
    assertEq('负向', '未到开标时间解密预览应 423 时间锁', 423, await req('POST', '/api/v1/b/bids/bid_001/decrypt-preview', { token: bidder.token }), (j) => j?.code === 'TIMELOCK_NOT_REACHED' || `code=${j?.code}`);
    assertEq('负向', '非法阶段跳转 writing→archived 应被拒', 409, await req('PATCH', '/api/v1/b/projects/bid_001/stage', { token: bidder.token, body: { stage: 'archived' } }), (j) => j?.code === 'INVALID_STAGE_TRANSITION' || `code=${j?.code}`);
  }
  const badPwd = await login('13800000001', 'WrongPwd!123');
  assertEq('负向', '错误密码登录应拒绝', 401, badPwd, (j) => j?.code === 'AUTH_INVALID_CREDENTIALS' || `code=${j?.code}`);
  const badUscc = await req('POST', '/api/v1/orgs/apply', {
    token: bidder.token,
    body: { type: 'BIDDER', name: '假公司', uscc: '91320100FAKE9K9253', legalRep: '张三', address: '南京市某某路 1 号' },
  });
  record('负向', '非法统一社会信用代码应 400 校验失败', '400', `${badUscc.status}/${badUscc.json?.code ?? '-'}`, badUscc.status === 400, badUscc.json?.message);
  if (agency.ok) {
    const conflictAssign = await req('POST', '/api/v1/a/experts/prj_001/assign', { token: agency.token, body: { expertUserId: 'u_expert_conflict' } });
    record('负向', '分配有利益冲突专家应 409 回避拦截', '409', `${conflictAssign.status}/${conflictAssign.json?.code ?? '-'}`, conflictAssign.status === 409, conflictAssign.json?.message);
  }

  console.log('== 4/4 落库验证（写接口 → 直读 SQLite 确认）==');
  // prj_003 种子未收藏（favoritedByOrgIds: []），POST 应翻转为已收藏
  const fav = await req('POST', '/api/v1/b/radar/notices/prj_003/favorite', { token: bidder.token });
  record('落库', 'POST 收藏雷达公告(prj_003) 应 200', '200', `${fav.status}${fav.json?.code ? '/' + fav.json.code : ''}`, fav.status === 200, fav.json?.message);

  // 直读临时库校验
  const db = new DatabaseSync(TMP_DB, { readOnly: true });
  try {
    const row = db.prepare("SELECT payload, updated_at FROM app_snapshot WHERE id = 1").get();
    const snap = row ? JSON.parse(row.payload) : null;
    record('落库', 'app_snapshot 已持久化', '存在', row ? '存在' : '缺失', !!row, `updated_at=${row?.updated_at}`);

    const notice = snap?.radarNotices?.find((n) => n.id === 'prj_003');
    const isFav = notice?.favoritedByOrgIds?.includes('org_hxzl');
    record('落库', '收藏关系写入快照(prj_003 含 org_hxzl)', 'true', String(isFav), isFav === true);

    const auditCount = db.prepare('SELECT COUNT(*) AS c FROM audit_logs').get().c;
    record('落库', '审计日志有新增记录', '>0', String(auditCount), Number(auditCount) > 0);

    const users = snap?.users ?? [];
    const encOk = users.every((u) => String(u.passwordHash).startsWith('scrypt$'));
    record('落库', '口令全部为 scrypt 哈希（无明文）', 'true', String(encOk), encOk);
    const phoneEncOk = users.every((u) => String(u.phoneEnc).startsWith('v1:'));
    record('落库', '手机号字段级加密(v1: 信封)', 'true', String(phoneEncOk), phoneEncOk);

    const sealed = (snap?.bidProjects ?? []).find((b) => b.id === 'bid_001');
    const tlEnc = String(sealed?.quoteEnc ?? '').startsWith('v1:');
    record('落库', '报价为时间锁密文存储', 'true', String(tlEnc), tlEnc, sealed ? '' : 'bid_001 不存在');
  } finally {
    db.close();
  }

  // 合法流转 writing→compliance，再验证快照同步
  const stage = await req('PATCH', '/api/v1/b/projects/bid_001/stage', { token: bidder.token, body: { stage: 'compliance' } });
  const db2 = new DatabaseSync(TMP_DB);
  try {
    const row = db2.prepare('SELECT payload FROM app_snapshot WHERE id = 1').get();
    const snap = JSON.parse(row.payload);
    const bid = snap.bidProjects.find((b) => b.id === 'bid_001');
    const stageOk = stage.status === 200 && bid?.stage === 'compliance';
    record('落库', 'PATCH stage=compliance 后快照同步更新', 'compliance', String(bid?.stage), stageOk, `HTTP ${stage.status} ${stage.json?.message ?? ''}`);
  } finally {
    db2.close();
  }

  writeReport();
}

function writeReport() {
  const passed = results.filter((r) => r.pass).length;
  const failed = results.length - passed;
  const groups = [...new Set(results.map((r) => r.group))];
  const lines = [
    `# KaiDo 接口联调体检报告`,
    ``,
    `- 时间：${new Date().toISOString()}`,
    `- 环境：端口 ${PORT} / 临时库 ${TMP_DB}`,
    `- 结论：**${failed === 0 ? '全部通过' : `${failed} 项失败`}**（通过 ${passed} / 共 ${results.length}）`,
    ``,
    ...groups.map((g) => {
      const rs = results.filter((r) => r.group === g);
      return [
        `## ${g}（${rs.filter((r) => r.pass).length}/${rs.length} 通过）`,
        ``,
        `| 结果 | 用例 | 期望 | 实际 | 说明 |`,
        `|---|---|---|---|---|`,
        ...rs.map((r) => `| ${r.pass ? '✅' : '❌'} | ${r.name} | ${r.expect} | ${r.actual} | ${r.detail || '-'} |`),
      ].join('\n');
    }),
    ``,
    `> 排障提示：失败用例中的 HTTP 码即定位分层入口——401/403 看后端 guard 与权限矩阵，400 看 shared/schemas 校验，423 是时间锁业务规则，5xx 看 apps/server 终端日志与 store 逻辑。`,
  ];
  fs.mkdirSync(REPORT_DIR, { recursive: true });
  fs.writeFileSync(REPORT, lines.join('\n'), 'utf8');
  console.log(`\n========== 汇总 ==========`);
  console.log(`通过 ${passed} / ${results.length}，失败 ${failed}`);
  console.log(`报告：${REPORT}`);
}

try {
  await main();
} catch (err) {
  console.error('QA 套件执行异常：', err);
  process.exitCode = 1;
} finally {
  cleanup();
}
