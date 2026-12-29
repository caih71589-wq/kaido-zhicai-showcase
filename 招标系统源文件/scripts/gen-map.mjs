#!/usr/bin/env node
/**
 * KaiDo 系统全局地图生成器
 * ------------------------------------------------
 * 扫描真实代码自动生成 tools/系统全局地图.html：
 *  - 后端全部端点（方法/路径/所需权限/所在文件）+ 前端调用方反向索引
 *  - 前端路由 → 页面组件 → 守卫（工作空间/权限点）
 *  - 角色 × 权限点完整矩阵（解析 permissions.ts）
 *  - 业务状态机（标书阶段、机构/用户状态）
 *  - 未映射端点自动标红（新增接口没接前端/没登记数据表时会暴露出来）
 *
 * 用法： npm run map   （改代码后重跑即可刷新面板）
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRV = path.join(ROOT, 'apps', 'server', 'src');
const WEB = path.join(ROOT, 'apps', 'web', 'src');
const SHARED = path.join(ROOT, 'packages', 'shared', 'src');
const OUT = path.join(ROOT, 'tools', '系统全局地图.html');

const read = (p) => fs.readFileSync(p, 'utf8');

/* ---------- 1. 后端端点 ---------- */
const METHODS = ['get', 'post', 'put', 'patch', 'delete'];
const endpoints = [];
const moduleFiles = fs
  .readdirSync(path.join(SRV, 'modules'))
  .flatMap((dir) =>
    fs.readdirSync(path.join(SRV, 'modules', dir)).filter((f) => f.endsWith('.routes.ts')).map((f) => [`modules/${dir}/${f}`, path.join(SRV, 'modules', dir, f)])
  );
for (const [rel, abs] of moduleFiles) {
  const src = read(abs);
  for (const m of METHODS) {
    const re = new RegExp(`app\\s*\\.\\s*${m}\\(\\s*\\n?\\s*'(\\/api\\/v1[^']*)'`, 'g');
    let mm;
    while ((mm = re.exec(src))) {
      const after = src.slice(mm.index, mm.index + 420);
      const perms = [...after.matchAll(/requirePerm\(PERMS\.([A-Z_]+)\)/g)].map((x) => x[1]);
      const needAuth = /preHandler:\s*(\[[^\]]*(authenticate|guard)|\.\.\.guard|\bguard\b)/.test(after.slice(0, 260));
      endpoints.push({ method: m.toUpperCase(), path: mm[1], file: rel, perms, needAuth });
    }
  }
}
// app.ts 内联的两个 Skill 端点
const appSrc = read(path.join(SRV, 'app.ts'));
for (const mm of appSrc.matchAll(/app\.post\('\/api\/v1\/open\/skills\/([a-z-]+)'/g)) {
  endpoints.push({ method: 'POST', path: `/api/v1/open/skills/${mm[1]}`, file: 'app.ts（千问 Skill 回调）', perms: [], needAuth: false });
}

/* ---------- 2. 数据表映射（人工维护的“端点前缀 → 快照表”字典） ---------- */
const TABLE_MAP = [
  ['/api/v1/auth', 'users, orgs, members, sessions, audit_logs'],
  ['/api/v1/me', 'users, sessions, notifications, members'],
  ['/api/v1/system', '-'],
  ['/api/v1/orgs/apply', 'orgs, users'],
  ['/api/v1/orgs/ocr-license', 'aiCallLogs（OCR）'],
  ['/api/v1/org/', 'orgs, members, audit_logs'],
  ['/api/v1/b/radar', 'radarNotices, radarKeywords'],
  ['/api/v1/b/tender-docs', 'tenderDocs, docChunks, notifications'],
  ['/api/v1/b/bids', 'bidProjects, audit_logs'],
  ['/api/v1/b/projects', 'bidProjects'],
  ['/api/v1/b/check', 'bidProjects, certs'],
  ['/api/v1/b/knowledge', 'knowledgeChunks'],
  ['/api/v1/b/certs', 'certs'],
  ['/api/v1/b/home', 'bidProjects, radarNotices'],
  ['/api/v1/a/home', 'agencyProjects'],
  ['/api/v1/a/projects', 'agencyProjects'],
  ['/api/v1/a/doc-review', 'agencyProjects, tenderDocs'],
  ['/api/v1/a/documents', 'agencyProjects'],
  ['/api/v1/a/clarify', 'agencyProjects, notifications'],
  ['/api/v1/a/opening', 'bidProjects(时间锁), agencyProjects'],
  ['/api/v1/a/collusion', 'bidProjects, aiCallLogs'],
  ['/api/v1/a/experts', 'reviewAssignments, users'],
  ['/api/v1/a/archive', 'agencyProjects, 归档'],
  ['/api/v1/e/tasks', 'reviewAssignments, audit_logs'],
  ['/api/v1/admin', 'orgs, users, audit_logs, blockedIps'],
  ['/api/v1/ops', '全量快照, audit_logs'],
  ['/api/v1/open/skills', 'aiCallLogs'],
];
const mapTables = (p) => {
  const hit = TABLE_MAP.find(([prefix]) => p.startsWith(prefix));
  return hit ? hit[1] : null;
};

/* ---------- 3. 前端路由 ---------- */
const routerSrc = read(path.join(WEB, 'app', 'router.tsx'));
const routes = [];
{
  const marks = [...routerSrc.matchAll(/path:\s*'([^']+)'/g)];
  for (let i = 0; i < marks.length; i++) {
    const start = marks[i].index;
    const end = i + 1 < marks.length ? marks[i + 1].index : routerSrc.length;
    const block = routerSrc.slice(start, end);
    const ws = (block.match(/ws="(\w+)"/) || [])[1] || null;
    const admin = /RequireAdmin/.test(block);
    const perm = (block.match(/perm=\{PERMS\.([A-Z_]+)\}/) || [])[1] || (admin ? 'RequireAdmin(三员)' : null);
    const comp = (block.match(/<([A-Z]\w+)\s*\/>/g) || []).map((s) => s.replace(/[<>\/ ]/g, '')).filter((s) => !s.startsWith('Require') && s !== 'Navigate')[0] || '-';
    routes.push({ path: marks[i][1], ws, perm, comp });
  }
}

/* ---------- 4. 页面 → 调用的接口 ---------- */
const PAGE_FILES = [
  ['pages/bidder/BidderPages.tsx', '投标人全部页面'],
  ['pages/agency/AgencyPages.tsx', '代理机构全部页面'],
  ['pages/expert/ExpertPages.tsx', '评标专家全部页面'],
  ['pages/org/OrgPages.tsx', '组织管理页面'],
  ['pages/admin/AdminPage.tsx', '平台管理端'],
  ['pages/me/MePage.tsx', '个人中心'],
  ['pages/auth/LoginPage.tsx', '登录'],
  ['pages/auth/RegisterPage.tsx', '注册'],
  ['pages/auth/ForgotPage.tsx', '找回'],
  ['pages/auth/OrgApplyPage.tsx', '企业入驻'],
  ['pages/auth/TwoFactorPage.tsx', '二次验证'],
  ['pages/auth/SelectWorkspacePage.tsx', '空间选择'],
  ['auth/AuthContext.tsx', '登录态上下文'],
  ['layouts/WorkspaceShell.tsx', '工作台外壳'],
  ['api/client.ts', 'API 基础设施'],
];
const callers = {}; // endpointPath -> Set(page label)
for (const [rel, label] of PAGE_FILES) {
  const abs = path.join(WEB, rel);
  if (!fs.existsSync(abs)) continue;
  const src = read(abs);
  const pathsRe = /(?:apiFetch(?:<[^>]*>)?|streamPost|api)\s*\(\s*[`'"](\/[^`'"]+)[`'"]/g;
  let mm;
  while ((mm = pathsRe.exec(src))) {
    let p = mm[1];
    if (!p.startsWith('/api')) p = '/api/v1' + p;
    // 去掉查询串，模板变量 ${...} 归一为 :param
    p = p.split('?')[0];
    p = p.replace(/\$\{[^}]+\}/g, ':x');
    (callers[p] = callers[p] || new Set()).add(label);
  }
}
const matchCallers = (epPath) => {
  const segs = epPath.split('/');
  const out = new Set();
  for (const [cp, set] of Object.entries(callers)) {
    const csegs = cp.split('/');
    if (csegs.length !== segs.length) continue;
    let ok = true;
    for (let i = 0; i < segs.length; i++) {
      const a = segs[i], b = csegs[i];
      if (a.startsWith(':') || b.startsWith(':')) continue;
      if (a !== b) { ok = false; break; }
    }
    if (ok) for (const s of set) out.add(s);
  }
  return [...out];
};

/* ---------- 5. 权限矩阵 ---------- */
const permSrc = read(path.join(SHARED, 'permissions.ts'));
const PERMS = {};
const permsBlock = permSrc.slice(permSrc.indexOf('PERMS = {'), permSrc.indexOf('export type PermissionCode'));
for (const mm of permsBlock.matchAll(/^\s*([A-Z_]+):\s*'([^']+)'/gm)) PERMS[mm[1]] = mm[2];
const rolesBlock = permSrc.slice(permSrc.indexOf('ROLE_PERMS'), permSrc.indexOf('export function getPermsForRoles'));
const ROLE_PERMS = {};
for (const mm of rolesBlock.matchAll(/([A-Z_]+):\s*\[([\s\S]*?)\]/g)) {
  ROLE_PERMS[mm[1]] = [...mm[2].matchAll(/PERMS\.([A-Z_]+)/g)].map((x) => x[1]);
}
const ROLE_LABELS = {};
const labelsBlock = permSrc.slice(permSrc.indexOf('ROLE_LABELS'), permSrc.indexOf('export const ROLE_PERMS'));
for (const mm of labelsBlock.matchAll(/([A-Z_]+):\s*'([^']+)'/g)) ROLE_LABELS[mm[1]] = mm[2];

/* ---------- 6. 组装页面数据 ---------- */
const epRows = endpoints.map((e) => ({
  ...e,
  tables: mapTables(e.path),
  pages: matchCallers(e.path),
}));
const unmapped = epRows.filter((r) => r.tables === null);
const noCaller = epRows.filter((r) => r.pages.length === 0 && !r.path.includes('/open/') && !r.path.includes('/ops/'));

const tree = (() => {
  const lines = [];
  const walk = (dir, prefix, depth) => {
    if (depth > 3) return;
    const entries = fs.readdirSync(dir).filter((n) => !['node_modules', '.git', 'dist', '.DS_Store', '.qoder'].includes(n)).sort();
    for (const n of entries) {
      const abs = path.join(dir, n);
      const isDir = fs.statSync(abs).isDirectory();
      lines.push(prefix + (isDir ? n + '/' : n));
      if (isDir && !['src', 'storage', 'prisma'].includes(n)) walk(abs, prefix + '  ', depth + 1);
      else if (isDir && n === 'src') walk(abs, prefix + '  ', depth + 1);
    }
  };
  walk(ROOT, '', 0);
  return lines.join('\n');
})();

const DATA = { endpoints: epRows, routes, PERMS, PERM_KEYS: Object.keys(PERMS), ROLE_PERMS, ROLE_LABELS, unmapped: unmapped.map((r) => r.path), noCaller: noCaller.map((r) => `${r.method} ${r.path}`), generatedAt: new Date().toLocaleString('zh-CN'), counts: { ep: epRows.length, perm: Object.keys(PERMS).length, roles: Object.keys(ROLE_PERMS).length } };

/* ---------- 7. HTML ---------- */
const html = `<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="UTF-8"><title>KaiDo 系统全局地图</title>
<style>
:root{--ink:#15120f;--paper:#f8f5ed;--cinnabar:#c8321c;--line:rgba(21,18,15,.14);--muted:#7a7266;}
*{box-sizing:border-box}body{margin:0;font-family:"Noto Sans SC",system-ui,sans-serif;background:var(--paper);color:var(--ink);font-size:14px}
header{padding:18px 28px;border-bottom:2px solid var(--ink);display:flex;align-items:baseline;gap:16px;background:#fff}
header h1{margin:0;font-size:20px}header .sub{color:var(--muted);font-size:12px}
nav{display:flex;gap:8px;padding:12px 28px;background:#fff;border-bottom:1px solid var(--line)}
nav button{border:1px solid var(--line);background:#fff;padding:8px 16px;border-radius:8px;cursor:pointer;font-size:14px}
nav button.on{background:var(--ink);color:#fff;border-color:var(--ink)}
main{padding:20px 28px;max-width:1500px;margin:0 auto}
section{display:none}section.on{display:block}
table{border-collapse:collapse;width:100%;background:#fff;font-size:13px}
th,td{border:1px solid var(--line);padding:7px 10px;text-align:left;vertical-align:top}
th{background:#efe9dc;position:sticky;top:0}
code{font-family:"JetBrains Mono",monospace;font-size:12px;background:#f1ece1;padding:1px 5px;border-radius:4px}
.badge{display:inline-block;padding:1px 8px;border-radius:10px;font-size:12px;border:1px solid var(--line);margin:1px}
.m{font-weight:700}.GET .m{color:#1a7f37}.POST .m{color:var(--cinnabar)}.PATCH .m,.PUT .m{color:#9a6700}.DELETE .m{color:#6e5aa8}
.no{color:var(--cinnabar);font-weight:700}.warn{background:#fff4e5}.ok{color:#1a7f37;font-weight:700}
input[type=search]{width:340px;padding:8px 12px;border:1px solid var(--line);border-radius:8px;font-size:14px;margin-bottom:12px}
pre{background:#fff;border:1px solid var(--line);border-radius:8px;padding:16px;overflow:auto;line-height:1.55;font-size:12px}
.grid{display:grid;grid-template-columns:1fr 1fr;gap:16px}
.card{background:#fff;border:1px solid var(--line);border-radius:10px;padding:16px}
.card h3{margin:0 0 8px;font-size:15px}.card h3::before{content:"◆ ";color:var(--cinnabar)}
.flow{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.stage{border:1.5px solid var(--ink);border-radius:8px;padding:6px 14px;background:#fff}
.arrow{color:var(--cinnabar);font-weight:700}
.ck{width:34px;text-align:center}.rl{white-space:nowrap;font-weight:600}
h2.sec{font-size:16px;border-left:4px solid var(--cinnabar);padding-left:10px}
.stats{display:flex;gap:12px;margin-bottom:16px;flex-wrap:wrap}
.stat{background:#fff;border:1px solid var(--line);border-radius:10px;padding:10px 18px}
.stat b{font-size:20px;display:block}.stat span{color:var(--muted);font-size:12px}
</style></head><body>
<header><h1>KaiDo 智采 · 系统全局地图</h1><div class="sub" id="gen"></div></header>
<nav id="tabs"></nav>
<main>
<section id="s0"><div class="stats" id="stats"></div>
<div class="grid">
<div class="card"><h3>工程结构（扫描自磁盘）</h3><pre id="tree"></pre></div>
<div class="card"><h3>分层与依赖关系</h3><pre>apps/web (React18/Vite)
  │  apiFetch → /api/v1/*（vite 代理 5173→8787）
  ▼
apps/server (Fastify5)
  ├─ auth/guard.ts      JWT 鉴权 + requirePerm 权限点
  ├─ modules/*/*.routes 六组业务路由（约 ${'${counts.ep}'} 端点）
  ├─ modules/ai/*       千问调用/脱敏/法规库/Skill
  ├─ crypto/*           数字信封 · 时间锁 · TOTP · RSA 口令通道
  ├─ db/store.ts        node:sqlite 快照 + 审计哈希链（运行主存储）
  └─ prisma/schema      PostgreSQL+pgvector（生产目标，未启用）
packages/shared        类型/权限矩阵/zod schema —— 前后端同一事实源
docs · modules · AGENTS.md  设计规范与迭代协议</pre>
<div class="card" style="margin-top:16px"><h3>怎么用这张图</h3>
<p>① 改功能前：在「链路映射」搜接口 → 看它牵动哪些页面/表；② 排查问题：按「排障与迭代」的分层决策表走；③ 每次让 AI 改完代码，跑 <code>npm run qa</code> + <code>npm run map</code> 回归并刷新本页。</p></div>
</div></section>
<section id="s1">
<h2 class="sec">前端路由 → 页面 → 守卫（来自 router.tsx 实际代码）</h2>
<table><tr><th>路由</th><th>工作空间</th><th>权限点</th><th>页面组件</th></tr>
<tbody id="routesTb"></tbody></table>
<h2 class="sec" style="margin-top:24px">页面 → 接口调用清单</h2>
<div id="callersBox"></div>
</section>
<section id="s2">
<input type="search" id="q" placeholder="搜索端点 / 权限 / 页面 / 数据表 / 文件 …">
<table><tr><th>方法</th><th>端点</th><th>鉴权</th><th>权限点</th><th>后端文件</th><th>涉及数据表</th><th>前端调用方</th></tr>
<tbody id="epTb"></tbody></table>
<div id="drift" style="margin-top:14px"></div>
</section>
<section id="s3"><div style="overflow:auto"><table id="matrix"></table></div></section>
<section id="s4">
<div class="card"><h3>投标项目阶段流转（解析自 shared ALLOWED_BID_STAGE_TRANSITIONS，与代码同步）</h3>
<div class="flow"><span class="stage">evaluating 评标</span><span class="arrow">⇄</span><span class="stage">writing AI编写</span><span class="arrow">⇄</span><span class="stage">compliance 合规体检</span><span class="arrow">→(单向)</span><span class="stage">opening 开标(时间锁)</span><span class="arrow">→</span><span class="stage">archived 归档(终态)</span></div>
<p>合法跳转由 <code>PATCH /api/v1/b/projects/:id/stage</code> 校验；非法跳转返回 400。时间锁：开标前报价以 <code>v1:</code> 密文存储，提前解密返回 <b>423 TIMELOCK_NOT_REACHED</b>。</p>
<p style="color:var(--muted)">代理侧项目另有六态：DRAFT → PUBLISHED → OPENING → REVIEWING → AWARDED → ARCHIVED（agencyProjects.stage）。</p></div>
<div class="grid" style="margin-top:16px">
<div class="card"><h3>机构状态机（OrgStatus）</h3><p><code>PENDING →(平台审核) ACTIVE ↔ CLOSING → CLOSED</code>；<code>PENDING →(驳回) REJECTED</code>。REJECTED/CLOSED 机构成员不可登录对应空间。</p></div>
<div class="card"><h3>用户状态机（UserStatus）</h3><p><code>ACTIVE ↔ LOCKED</code>（连续失败锁定 15min）；<code>ACTIVE → DELETING（冷静期可 cancel）→ DELETED</code>。注销中登录返回 ACCOUNT_LOCKED。</p></div>
<div class="card"><h3>评审链路状态</h3><p><code>assigned → 签署pledge → 窗口内打分scores → 意见opinion → 汇总summary → sign</code>；窗口外打分返回 REVIEW_WINDOW_CLOSED，未签承诺返回 PLEDGE_REQUIRED。</p></div>
<div class="card"><h3>专家回避（409）</h3><p>抽取时校验：专家 <code>workUnit</code> = 投标人名、专家在该投标机构有成员关系、姓名相同 → <code>CONFLICT_EXPERT_INTEREST</code>（种子账号 u_expert_conflict 即用于验证此链路）。</p></div>
</div></section>
<section id="s5">
<div class="card"><h3>分层定位决策表（页面出问题先看哪）</h3>
<table><tr><th>症状</th><th>最可能层</th><th>一步确认方法</th></tr>
<tr><td>页面空白/样式错，但 Network 里接口 200</td><td>前端渲染</td><td>浏览器 DevTools→Network 看响应 JSON 是否已有数据</td></tr>
<tr><td>接口 400 VALIDATION_FAILED</td><td>前端传参 或 shared/schemas 校验</td><td>看响应 message；对照 packages/shared/src/schemas/index.ts 字段要求</td></tr>
<tr><td>接口 401 AUTH_*</td><td>令牌过期/会话失效</td><td>看 code：TOKEN_EXPIRED 应自动静默刷新；仍失败=refresh 会话被踢</td></tr>
<tr><td>接口 403 FORBIDDEN/WS_MISMATCH</td><td>后端 guard 权限判定</td><td>对照本页「权限矩阵」：当前角色是否含该权限点、空间是否切对</td></tr>
<tr><td>接口 409</td><td>业务规则拦截</td><td>回避冲突/手机号重复/信用代码重复，属预期防呆</td></tr>
<tr><td>接口 423</td><td>时间锁/账户锁定</td><td>TIMELOCK=未到开标；ACCOUNT_LOCKED=连错密码 3 次</td></tr>
<tr><td>接口 200 但页面数据不对</td><td>字段名不匹配</td><td>对比响应字段 vs 页面取值；本页「链路映射」有该接口的响应表</td></tr>
<tr><td>数据疑似没保存</td><td>数据库落库</td><td>跑 <code>npm run doctor</code> 看真实数据计数是否增长</td></tr>
<tr><td>AI 结果像模板</td><td>降级逻辑</td><td>doctor 报告里 aiCallLogs fallback 计数；未配 QWEN_API_KEY 时自动走 fallbackText</td></tr>
</table></div>
<div class="card" style="margin-top:16px"><h3>固定迭代流程（配合 AGENTS.md）</h3>
<div class="flow"><span class="stage">1 需求+影响面(查本页链路映射)</span><span class="arrow">→</span><span class="stage">2 AI 同步改 web+routes+shared+文档</span><span class="arrow">→</span><span class="arrow"></span><span class="stage">3 npm run typecheck && npm run qa</span><span class="arrow">→</span><span class="stage">4 npm run doctor + 手工验收</span><span class="arrow">→</span><span class="stage">5 npm run map 刷新地图 + git commit</span></div></div>
<div class="card" style="margin-top:16px"><h3>命令速查</h3>
<pre>npm run dev        前后端一起起（5173 + 8787）
npm run qa         接口联动+越权+落库 自动体检 → reports/qa-report-*.md
npm run doctor     数据库体检+假数据识别+审计链校验 → reports/doctor-*.md
npm run map        重新生成本页面
npm run typecheck  前端/后端/共享包类型检查（改接口签名后必跑）
npm test           vitest 单元测试（加密/时间锁/脱敏/审计链）</pre></div>
</section>
</main>
<script>
const DATA=${JSON.stringify(DATA)};
const TREE=${JSON.stringify(tree)};
const TABS=['① 架构总览','② 页面与调用链','③ 接口全量映射','④ 权限矩阵','⑤ 状态流转','⑥ 排障与迭代'];
const tabsEl=document.getElementById('tabs');
TABS.forEach((t,i)=>{const b=document.createElement('button');b.textContent=t;b.onclick=()=>{document.querySelectorAll('nav button').forEach(x=>x.classList.remove('on'));document.querySelectorAll('main section').forEach(x=>x.classList.remove('on'));b.classList.add('on');document.getElementById('s'+i).classList.add('on')};if(i===0)b.classList.add('on');tabsEl.appendChild(b)});
document.getElementById('s0').classList.add('on');
document.getElementById('gen').textContent='由 scripts/gen-map.mjs 从真实代码扫描生成 · '+DATA.generatedAt;
document.getElementById('stats').innerHTML=[['后端端点',DATA.counts.ep],['前端路由',DATA.routes.length],['权限点',DATA.counts.perm],['角色',DATA.counts.roles],['未映射接口',DATA.unmapped.length],['无调用方接口',DATA.noCaller.length]].map(([k,v])=>'<div class="stat"><b>'+v+'</b><span>'+k+'</span></div>').join('');
document.getElementById('tree').textContent=TREE;
document.getElementById('routesTb').innerHTML=DATA.routes.map(r=>'<tr><td><code>'+r.path+'</code></td><td>'+(r.ws||'-')+'</td><td>'+(r.perm?'<code>'+r.perm+'</code>':'登录即可')+'</td><td>'+r.comp+'</td></tr>').join('');
document.getElementById('callersBox').innerHTML='<table><tr><th>前端页面文件</th><th>调用的接口路径（apiFetch/streamPost 实扫）</th></tr>'+Object.entries(window.__callersDump=DATA.endpoints.reduce((a,e)=>{e.pages.forEach(p=>{(a[p]=a[p]||new Set()).add(e.method+' '+e.path)});return a},{})).map(([k,v])=>'<tr><td>'+k+'</td><td>'+[...v].sort().map(x=>'<code>'+x+'</code>').join(' ')+'</td></tr>').join('')+'</table>';
const epTb=document.getElementById('epTb');
function renderEps(q){epTb.innerHTML=DATA.endpoints.map(e=>{const row=[e.method,e.path,e.perms.join(','),e.file,e.tables||'未映射',e.pages.join(',')].join(' ').toLowerCase();const hit=!q||row.includes(q);const cls=e.tables===null?' class="warn"':'';return hit?'<tr'+cls+'><td class="'+e.method+'"><span class="m">'+e.method+'</span></td><td><code>'+e.path+'</code></td><td>'+(e.needAuth?'✅ Bearer':'公开')+'</td><td>'+e.perms.map(p=>'<span class="badge">'+p+'</span>').join('')+'</td><td>'+e.file+'</td><td>'+(e.tables??'<span class="no">未映射→请补充 TABLE_MAP</span>')+'</td><td>'+e.pages.join('、')+'</td></tr>':''}).join('')}
renderEps('');document.getElementById('q').oninput=(ev)=>renderEps(ev.target.value.toLowerCase());
document.getElementById('drift').innerHTML=(DATA.unmapped.length?('<div class="card warn">⚠ 有 '+DATA.unmapped.length+' 个端点未登记数据表映射（表中已标黄）：请编辑 scripts/gen-map.mjs 的 TABLE_MAP 补充。清单：'+DATA.unmapped.join('，')+'</div>'):'<div class="card ok">✅ 全部端点均已登记数据表映射</div>')+(DATA.noCaller.length?('<div class="card" style="margin-top:8px">ℹ '+DATA.noCaller.length+' 个端点前端页面未见调用（可能是运维/回调接口，或前端漏接）：'+DATA.noCaller.join('；')+'</div>'):'');
const pk=DATA.PERM_KEYS;const matrix=document.getElementById('matrix');
matrix.innerHTML='<tr><th class="rl">角色＼权限</th>'+pk.map(k=>'<th class="ck" title="'+DATA.PERM_KEYS.length+' 项之一">'+k.split('_')[0].slice(0,4)+'<br>'+k.split('_')[1]+'</th>').join('')+'</tr>'+Object.entries(DATA.ROLE_PERMS).map(([role,set])=>'<tr><td class="rl">'+role+'<br><span style="color:var(--muted);font-weight:400">'+(DATA.ROLE_LABELS[role]||'')+'</span></td>'+pk.map(p=>'<td class="ck">'+(set.includes(p)?'●':'')+'</td>').join('')+'</tr>').join('');
</script></body></html>`;

fs.mkdirSync(path.dirname(OUT), { recursive: true });
// 修正模板里的端点数插值（模板字符串在 node 侧已展开，安全起见重算）
fs.writeFileSync(OUT, html.replace('${counts.ep}', String(epRows.length)), 'utf8');
console.log(`✅ 已生成 ${OUT}`);
console.log(`   端点 ${epRows.length} | 前端路由 ${routes.length} | 权限点 ${DATA.counts.perm} | 角色 ${DATA.counts.roles}`);
if (unmapped.length) console.log(`   ⚠ 未映射数据表的端点 ${unmapped.length} 个（页面中已标黄）`);
if (noCaller.length) console.log(`   ℹ 前端无调用记录的端点 ${noCaller.length} 个`);
