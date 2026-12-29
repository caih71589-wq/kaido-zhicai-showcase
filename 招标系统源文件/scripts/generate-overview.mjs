#!/usr/bin/env node
/**
 * KaiDo智采 · 可点击系统总览看板生成器（零依赖）
 * 运行：npm run overview
 * 输出：docs/system-overview.html（可直接双击或 file:// 打开）
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT_FILE = path.join(ROOT, 'docs', 'system-overview.html');

function readText(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

function lineNumberAt(text, index) {
  return text.slice(0, index).split('\n').length;
}

function toFileUrl(relPath, line) {
  const abs = path.join(ROOT, relPath).replace(/\\/g, '/');
  return line ? `file://${abs}#L${line}` : `file://${abs}`;
}

function listFilesRecursive(relDir, exts) {
  const abs = path.join(ROOT, relDir);
  if (!fs.existsSync(abs)) return [];
  const results = [];
  for (const entry of fs.readdirSync(abs, { withFileTypes: true })) {
    const childRel = path.posix.join(relDir.replace(/\\/g, '/'), entry.name);
    if (entry.isDirectory()) {
      results.push(...listFilesRecursive(childRel, exts));
    } else if (!exts || exts.some((e) => entry.name.endsWith(e))) {
      results.push(childRel);
    }
  }
  return results.sort();
}

/* ---------- 1. 解析 @kaido/shared/src/permissions.ts ---------- */
function parsePermissions() {
  const src = readText('packages/shared/src/permissions.ts');
  const perms = {};
  const permsBlock = src.match(/export const PERMS\s*=\s*\{([\s\S]*?)\}\s*as const/);
  if (permsBlock) {
    const re = /([A-Z0-9_]+)\s*:\s*['"]([^'"]+)['"]/g;
    let m;
    while ((m = re.exec(permsBlock[1])) !== null) {
      perms[m[1]] = m[2];
    }
  }

  const roleLabels = {};
  const labelBlock = src.match(/export const ROLE_LABELS[\s\S]*?=\s*\{([\s\S]*?)\};/);
  if (labelBlock) {
    const re = /([A-Z0-9_]+)\s*:\s*['"]([^'"]+)['"]/g;
    let m;
    while ((m = re.exec(labelBlock[1])) !== null) {
      roleLabels[m[1]] = m[2];
    }
  }

  const rolePerms = {};
  const rpBlock = src.match(/export const ROLE_PERMS[\s\S]*?=\s*\{([\s\S]*?)\n\};/);
  if (rpBlock) {
    const re = /([A-Z0-9_]+)\s*:\s*\[([\s\S]*?)\]/g;
    let m;
    while ((m = re.exec(rpBlock[1])) !== null) {
      const codes = [];
      const pRe = /PERMS\.([A-Z0-9_]+)/g;
      let pm;
      while ((pm = pRe.exec(m[2])) !== null) {
        if (perms[pm[1]]) codes.push(perms[pm[1]]);
      }
      rolePerms[m[1]] = codes;
    }
  }

  const permList = Object.entries(perms).map(([key, code]) => ({
    key,
    code,
    group: code.split(':')[0],
  }));

  const roles = Object.keys(roleLabels).map((code) => ({
    code,
    label: roleLabels[code],
    domain: code.startsWith('B_')
      ? 'bidder'
      : code.startsWith('A_')
        ? 'agency'
        : code.startsWith('E_')
          ? 'expert'
          : code === 'ROOT_QA'
            ? 'qa'
            : 'admin',
    perms: rolePerms[code] || [],
  }));

  return { perms, permList, roles };
}

/* ---------- 2. 解析 @kaido/shared/src/errors.ts ---------- */
function parseErrors() {
  const src = readText('packages/shared/src/errors.ts');
  const block = src.match(/export const ERROR_CODES\s*=\s*\{([\s\S]*?)\}\s*as const/);
  const list = [];
  if (block) {
    const re = /([A-Z0-9_]+)\s*:\s*\{\s*http:\s*(\d+)\s*,\s*defaultMessage:\s*['"]([^'"]+)['"]\s*\}/g;
    let m;
    while ((m = re.exec(block[1])) !== null) {
      list.push({
        code: m[1],
        http: Number(m[2]),
        message: m[3],
        layer:
          Number(m[2]) === 400
            ? '传参字段/契约层'
            : Number(m[2]) === 401
              ? '身份认证/令牌层'
              : Number(m[2]) === 403
                ? '权限/空间隔离层'
                : Number(m[2]) === 404
                  ? '资源/查询层'
                  : Number(m[2]) === 409
                    ? '业务冲突/状态机层'
                    : Number(m[2]) === 423
                      ? '锁/时间锁安全层'
                      : Number(m[2]) === 429
                        ? '限流防护层'
                        : '上游/AI服务层',
      });
    }
  }
  return list;
}

/* ---------- 3. 解析 @kaido/shared/src/schemas/index.ts 状态机与 Schema ---------- */
function parseSchemasAndStages() {
  const src = readText('packages/shared/src/schemas/index.ts');
  const schemas = [];
  const sRe = /export const ([a-zA-Z0-9_]+Schema)\s*=\s*z\.object/g;
  let sm;
  while ((sm = sRe.exec(src)) !== null) {
    schemas.push({ name: sm[1], line: lineNumberAt(src, sm.index) });
  }

  let bidStages = ['evaluating', 'writing', 'compliance', 'opening', 'archived'];
  const stageArr = src.match(/export const BID_STAGES\s*=\s*\[([^\]]+)\]/);
  if (stageArr) {
    bidStages = Array.from(stageArr[1].matchAll(/['"]([^'"]+)['"]/g)).map((x) => x[1]);
  }

  const bidTransitions = {};
  const trBlock = src.match(/ALLOWED_BID_STAGE_TRANSITIONS[\s\S]*?=\s*\{([\s\S]*?)\};/);
  if (trBlock) {
    const rRe = /([a-z_]+)\s*:\s*\[([^\]]*)\]/g;
    let rm;
    while ((rm = rRe.exec(trBlock[1])) !== null) {
      bidTransitions[rm[1]] = Array.from(rm[2].matchAll(/['"]([^'"]+)['"]/g)).map((x) => x[1]);
    }
  }

  return { schemas, bidStages, bidTransitions };
}

/* ---------- 4. 解析后端 API 路由 ---------- */
function normalizeApiPath(raw) {
  return raw
    .replace(/^\/api\/v1/, '')
    .replace(/\$\{[^}]+\}/g, ':param')
    .replace(/\?.*$/, '');
}

function apiTemplateToRegex(fullPath) {
  const escaped = fullPath
    .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    .replace(/:[a-zA-Z0-9_]+/g, '[^/]+');
  return new RegExp(`^${escaped}$`);
}

function parseServerRoutes(permsMap) {
  const routeFiles = [
    ...listFilesRecursive('apps/server/src/modules', ['.routes.ts']),
    'apps/server/src/app.ts',
  ];
  const serverTestSrc = readText('apps/server/src/server.test.ts');
  const endpoints = [];

  for (const relFile of routeFiles) {
    const src = readText(relFile);
    const modName = relFile.includes('/modules/')
      ? relFile.split('/modules/')[1].split('/')[0]
      : 'app';

    let fileWsGuard = null;
    const wsInit = src.match(/const\s+guard\s*=\s*\[[^\]]*requireWs\(['"]([^'"]+)['"]\)/);
    if (wsInit) fileWsGuard = wsInit[1];

    const re = /app\.(get|post|put|patch|delete)\s*\(\s*['"]([^'"]+)['"]/g;
    let m;
    while ((m = re.exec(src)) !== null) {
      const method = m[1].toUpperCase();
      const fullPath = m[2];
      const line = lineNumberAt(src, m.index);
      const headerChunk = src.slice(m.index, Math.min(src.length, m.index + 320)).split(/async\s*\(/)[0];

      const guards = [];
      let reqPerm = null;
      let reqWs = null;
      let reqAdmin = null;
      const usesGuardVar = /preHandler\s*:\s*(\[\s*\.\.\.guard|\bguard\b)/.test(headerChunk);
      if (usesGuardVar) {
        guards.push('authenticate');
        if (fileWsGuard) {
          reqWs = fileWsGuard;
          guards.push(`ws:${fileWsGuard}`);
        }
      } else if (/authenticate/.test(headerChunk)) {
        guards.push('authenticate');
      }

      const wsInline = headerChunk.match(/requireWs\(['"]([^'"]+)['"]\)/);
      if (wsInline) {
        reqWs = wsInline[1];
        if (!guards.includes(`ws:${wsInline[1]}`)) guards.push(`ws:${wsInline[1]}`);
      }

      const permMatch = headerChunk.match(/requirePerm\(\s*PERMS\.([A-Z0-9_]+)\s*\)/);
      if (permMatch) {
        reqPerm = permsMap[permMatch[1]] || permMatch[1];
        guards.push(`perm:${reqPerm}`);
      }

      const adminMatch = headerChunk.match(/requireAdminRole\(['"]([^'"]+)['"]\)/);
      if (adminMatch) {
        reqAdmin = adminMatch[1];
        guards.push(`admin:${reqAdmin}`);
      }

      if (guards.length === 0) {
        guards.push('public');
      }

      // 判断是否被 server.test.ts 覆盖
      const pathRe = apiTemplateToRegex(fullPath);
      const testUrls = Array.from(serverTestSrc.matchAll(/url:\s*['"]([^'"]+)['"]/g)).map((x) =>
        x[1].split('?')[0]
      );
      const tested = testUrls.some((u) => pathRe.test(u));

      endpoints.push({
        method,
        path: fullPath,
        shortPath: fullPath.replace(/^\/api\/v1/, ''),
        module: modName,
        file: relFile,
        line,
        fileUrl: toFileUrl(relFile, line),
        guards,
        reqPerm,
        reqWs,
        reqAdmin,
        tested,
        webCallers: [],
      });
    }
  }
  return endpoints;
}

/* ---------- 5. 解析前端路由、导航与页面调用的 API ---------- */
function parseNavLabels() {
  const src = readText('apps/web/src/layouts/nav.ts');
  const map = {};
  const re = /\{\s*path:\s*['"]([^'"]+)['"]\s*,\s*label:\s*['"]([^'"]+)['"]/g;
  let m;
  while ((m = re.exec(src)) !== null) {
    map[m[1].replace('/active/', '/:id/')] = m[2];
    map[m[1]] = m[2];
  }
  return map;
}

function parseFrontendComponentApis() {
  const files = listFilesRecursive('apps/web/src/pages', ['.tsx']);
  const extraFiles = ['apps/web/src/components/QaDrawer.tsx', 'apps/web/src/auth/AuthContext.tsx'];
  const componentMap = {};

  for (const relFile of [...files, ...extraFiles]) {
    const src = readText(relFile);
    const matches = Array.from(src.matchAll(/export\s+(?:default\s+)?function\s+([A-Z][a-zA-Z0-9_]*)\s*\(/g));
    if (matches.length === 0) continue;

    for (let i = 0; i < matches.length; i++) {
      const name = matches[i][1];
      const start = matches[i].index;
      const end = i + 1 < matches.length ? matches[i + 1].index : src.length;
      const chunk = src.slice(start, end);
      const calls = new Set();
      const apiRe = /(?:apiFetch|streamPost)(?:<[^>]*>)?\s*\(\s*([`'"])([^`'"]+)\1/g;
      let am;
      while ((am = apiRe.exec(chunk)) !== null) {
        if (am[2].startsWith('/')) {
          calls.add(normalizeApiPath('/api/v1' + am[2]));
        }
      }
      componentMap[name] = {
        file: relFile,
        line: lineNumberAt(src, start),
        fileUrl: toFileUrl(relFile, lineNumberAt(src, start)),
        apis: Array.from(calls),
      };
    }
  }
  return componentMap;
}

function parseWebRoutes(permsMap, endpoints) {
  const src = readText('apps/web/src/app/router.tsx');
  const navLabels = parseNavLabels();
  const compApis = parseFrontendComponentApis();
  const routes = [];

  const re = /\{\s*path:\s*['"]([^'"]+)['"]\s*,\s*element:\s*([\s\S]*?)\s*\},\s*(?=\n|\/\*|$|\{)/g;
  let m;
  while ((m = re.exec(src)) !== null) {
    const routePath = m[1];
    const elementExpr = m[2];
    if (elementExpr.includes('<Navigate ')) continue;

    const line = lineNumberAt(src, m.index);
    const compMatch = elementExpr.match(/<([A-Z][a-zA-Z0-9_]*Page|Forbidden403)\s*\/>/);
    const component = compMatch ? compMatch[1] : 'RootRedirect';
    const wsMatch = elementExpr.match(/RequireWs\s+ws=['"]([^'"]+)['"]/);
    const permMatch = elementExpr.match(/RequirePerm\s+perm=\{PERMS\.([A-Z0-9_]+)\}/);
    const needAdmin = /RequireAdmin/.test(elementExpr);
    const needAuth = /RequireAuth/.test(elementExpr);

    const compInfo = compApis[component] || null;
    const apis = compInfo ? compInfo.apis : [];

    // 反向标注到后端 endpoint
    for (const apiPath of apis) {
      const apiNorm = apiPath.replace(/:param/g, 'x');
      for (const ep of endpoints) {
        const epRe = apiTemplateToRegex(ep.shortPath);
        if (epRe.test(apiNorm) || ep.shortPath === apiPath) {
          if (!ep.webCallers.includes(routePath)) {
            ep.webCallers.push(routePath);
          }
        }
      }
    }

    const domain = routePath.startsWith('/b/')
      ? 'bidder'
      : routePath.startsWith('/a/')
        ? 'agency'
        : routePath.startsWith('/e/')
          ? 'expert'
          : routePath.startsWith('/org/')
            ? 'org'
            : routePath.startsWith('/admin')
              ? 'admin'
              : 'auth';

    routes.push({
      path: routePath,
      label: navLabels[routePath] || component,
      domain,
      component,
      file: compInfo ? compInfo.file : 'apps/web/src/app/router.tsx',
      line: compInfo ? compInfo.line : line,
      fileUrl: compInfo ? compInfo.fileUrl : toFileUrl('apps/web/src/app/router.tsx', line),
      auth: needAuth,
      ws: wsMatch ? wsMatch[1] : null,
      perm: permMatch ? permsMap[permMatch[1]] || permMatch[1] : null,
      adminOnly: needAdmin,
      apis,
    });
  }

  return routes;
}

/* ---------- 6. 解析 Prisma Schema 与真实 SQLite 状态 ---------- */
function parseDatabaseInfo() {
  const prismaSrc = readText('apps/server/prisma/schema.prisma');
  const prismaModels = Array.from(prismaSrc.matchAll(/^model\s+([A-Za-z0-9_]+)\s*\{/gm)).map((m) => m[1]);
  const prismaEnums = Array.from(prismaSrc.matchAll(/^enum\s+([A-Za-z0-9_]+)\s*\{/gm)).map((m) => m[1]);

  const sqliteInfo = {
    exists: false,
    path: 'apps/server/storage/kaido.db',
    tables: [],
    snapshotUpdatedAt: null,
    snapshotBytes: 0,
    stateKeys: [],
    auditCount: 0,
    recentAudits: [],
  };

  const dbAbs = path.join(ROOT, sqliteInfo.path);
  if (fs.existsSync(dbAbs)) {
    sqliteInfo.exists = true;
    try {
      const db = new DatabaseSync(dbAbs, { readOnly: true });
      sqliteInfo.tables = db
        .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name")
        .all()
        .map((r) => r.name);
      const snap = db.prepare('SELECT updated_at, length(payload) AS bytes, payload FROM app_snapshot WHERE id = 1').get();
      if (snap) {
        sqliteInfo.snapshotUpdatedAt = snap.updated_at;
        sqliteInfo.snapshotBytes = snap.bytes;
        try {
          const parsed = JSON.parse(snap.payload);
          sqliteInfo.stateKeys = Object.entries(parsed).map(([k, v]) => ({
            key: k,
            count: Array.isArray(v) ? v.length : typeof v === 'object' && v ? Object.keys(v).length : 1,
            type: Array.isArray(v) ? 'array' : typeof v,
          }));
        } catch {
          // ignore
        }
      }
      const aud = db.prepare('SELECT COUNT(*) AS cnt FROM audit_logs').get();
      sqliteInfo.auditCount = aud ? aud.cnt : 0;
      sqliteInfo.recentAudits = db
        .prepare('SELECT seq, action, actor_ws, target_id, is_qa_actor, created_at FROM audit_logs ORDER BY seq DESC LIMIT 10')
        .all();
      db.close();
    } catch (err) {
      sqliteInfo.error = String(err);
    }
  }

  return { prismaModels, prismaEnums, sqliteInfo };
}

/* ---------- 7. 解析测试用例 ---------- */
function parseTests() {
  const files = ['packages/shared/src/shared.test.ts', 'apps/server/src/server.test.ts'];
  const suites = [];
  for (const relFile of files) {
    const src = readText(relFile);
    const cases = Array.from(src.matchAll(/\bit\(\s*['"]([^'"]+)['"]/g)).map((m) => ({
      name: m[1],
      line: lineNumberAt(src, m.index),
      fileUrl: toFileUrl(relFile, lineNumberAt(src, m.index)),
    }));
    suites.push({ file: relFile, cases });
  }
  return suites;
}

/* ---------- 8. 构建数据并生成 HTML ---------- */
const { perms, permList, roles } = parsePermissions();
const errors = parseErrors();
const { schemas, bidStages, bidTransitions } = parseSchemasAndStages();
const endpoints = parseServerRoutes(perms);
const webRoutes = parseWebRoutes(perms, endpoints);
const dbInfo = parseDatabaseInfo();
const tests = parseTests();

const data = {
  generatedAt: new Date().toISOString(),
  rootPath: ROOT,
  stats: {
    webRoutes: webRoutes.length,
    endpoints: endpoints.length,
    testedEndpoints: endpoints.filter((e) => e.tested).length,
    unreferencedEndpoints: endpoints.filter((e) => e.webCallers.length === 0 && !e.path.startsWith('/api/v1/open/') && e.path !== '/healthz').length,
    roles: roles.length,
    perms: permList.length,
    errorCodes: errors.length,
    schemas: schemas.length,
    testCases: tests.reduce((sum, s) => sum + s.cases.length, 0),
    prismaModels: dbInfo.prismaModels.length,
    sqliteTables: dbInfo.sqliteInfo.tables.length,
  },
  anchors: [
    { label: '前端路由与权限守卫', path: 'apps/web/src/app/router.tsx', desc: '所有页面路由及 RequireWs / RequirePerm / RequireAdmin' },
    { label: '侧边栏菜单配置', path: 'apps/web/src/layouts/nav.ts', desc: '三端与企业管理菜单文案映射' },
    { label: '统一权限矩阵（真值源）', path: 'packages/shared/src/permissions.ts', desc: `${roles.length} 角色 × ${permList.length} 权限` },
    { label: '共享输入校验与状态机', path: 'packages/shared/src/schemas/index.ts', desc: `${schemas.length} 个 Zod Schema + ALLOWED_BID_STAGE_TRANSITIONS` },
    { label: '统一错误码字典', path: 'packages/shared/src/errors.ts', desc: `${errors.length} 个前后端通用错误码` },
    { label: '后端总入口与中间件', path: 'apps/server/src/app.ts', desc: 'X-Request-Id / Helmet / CORS / 限流 / 路由注册' },
    { label: '后端鉴权拦截守卫', path: 'apps/server/src/auth/guard.ts', desc: 'authenticate → requireWs → requirePerm' },
    { label: '实际运行 SQLite 存储', path: 'apps/server/src/db/store.ts', desc: 'app_snapshot + audit_logs（SM3 哈希链）' },
    { label: '规划中 Postgres Prisma 模型', path: 'apps/server/prisma/schema.prisma', desc: `${dbInfo.prismaModels.length} 个 Model（当前运行时未直连）` },
    { label: '内置灰盒查验抽屉', path: 'apps/web/src/components/QaDrawer.tsx', desc: 'ROOT00 专属：看 Qwen 真假状态与 SM3 校验' },
    { label: '后端安全集成测试', path: 'apps/server/src/server.test.ts', desc: '加解密、防重放、越权、暗标脱敏、状态机回归' },
  ].map((a) => ({ ...a, fileUrl: toFileUrl(a.path) })),
  webRoutes,
  endpoints,
  roles,
  permList,
  errors,
  schemas,
  bidStages,
  bidTransitions,
  dbInfo,
  tests,
};

const safeJson = JSON.stringify(data).replace(/</g, '\\u003c');

const html = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>KaiDo智采 v1.0 · 可点击系统总览看板</title>
<style>
  :root {
    --bg: #f6f4ef;
    --panel: #ffffff;
    --panel-alt: #fbfaf7;
    --ink: #1e2022;
    --muted: #666c75;
    --line: #e4e0d6;
    --accent: #b83b2a;
    --accent-soft: #faeae7;
    --ok: #1d6f4a;
    --ok-soft: #e6f4ed;
    --warn: #9a6208;
    --warn-soft: #fdf2dc;
    --info: #1d4e89;
    --info-soft: #e6eef8;
    --purple: #633c9e;
    --purple-soft: #f0eaf8;
    --mono: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    --sans: -apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
    --radius: 10px;
    --shadow: 0 2px 10px rgba(24, 24, 27, 0.04);
  }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    background: var(--bg);
    color: var(--ink);
    font-family: var(--sans);
    font-size: 14px;
    line-height: 1.55;
  }
  a { color: var(--info); text-decoration: none; }
  a:hover { text-decoration: underline; }
  code, .mono { font-family: var(--mono); font-size: 12.5px; }

  .topbar {
    position: sticky;
    top: 0;
    z-index: 20;
    background: rgba(255, 255, 255, 0.94);
    backdrop-filter: blur(8px);
    border-bottom: 1px solid var(--line);
    padding: 14px 24px;
    display: flex;
    flex-wrap: wrap;
    gap: 12px 20px;
    align-items: center;
    justify-content: space-between;
  }
  .brand { display: flex; align-items: center; gap: 12px; }
  .seal {
    width: 34px; height: 34px;
    border-radius: 6px;
    background: var(--accent);
    color: #fff;
    font-weight: 700;
    display: grid; place-items: center;
    font-size: 15px;
    letter-spacing: 1px;
  }
  .brand h1 { margin: 0; font-size: 17px; font-weight: 700; }
  .brand .sub { font-size: 12px; color: var(--muted); }
  .search-wrap { flex: 1; min-width: 240px; max-width: 420px; }
  .search-wrap input {
    width: 100%;
    padding: 8px 12px;
    border-radius: 8px;
    border: 1px solid var(--line);
    background: var(--panel-alt);
    font-size: 13.5px;
    color: var(--ink);
    outline: none;
  }
  .search-wrap input:focus { border-color: var(--accent); background: #fff; }
  .refresh-hint { font-size: 12px; color: var(--muted); }
  .refresh-hint code { background: var(--panel-alt); border: 1px solid var(--line); padding: 2px 6px; border-radius: 5px; }

  .container { max-width: 1420px; margin: 0 auto; padding: 20px 24px 60px; }

  .kpi-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
    gap: 12px;
    margin-bottom: 18px;
  }
  .kpi {
    background: var(--panel);
    border: 1px solid var(--line);
    border-radius: var(--radius);
    padding: 13px 15px;
    box-shadow: var(--shadow);
    cursor: pointer;
    transition: transform 0.12s, border-color 0.12s;
  }
  .kpi:hover { transform: translateY(-1px); border-color: var(--accent); }
  .kpi .num { font-size: 24px; font-weight: 700; font-family: var(--mono); line-height: 1.2; }
  .kpi .lbl { font-size: 12px; color: var(--muted); margin-top: 2px; }
  .kpi .hint { font-size: 11px; color: var(--ok); margin-top: 4px; }
  .kpi.warn .hint { color: var(--warn); }

  .tabs {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin-bottom: 16px;
    border-bottom: 1px solid var(--line);
    padding-bottom: 10px;
  }
  .tab-btn {
    border: 1px solid var(--line);
    background: var(--panel);
    color: var(--ink);
    padding: 7px 14px;
    border-radius: 999px;
    font-size: 13px;
    cursor: pointer;
    font-weight: 500;
    transition: all 0.12s;
  }
  .tab-btn:hover { border-color: var(--accent); color: var(--accent); }
  .tab-btn.active { background: var(--ink); color: #fff; border-color: var(--ink); }

  .panel {
    background: var(--panel);
    border: 1px solid var(--line);
    border-radius: var(--radius);
    padding: 18px 20px;
    box-shadow: var(--shadow);
    margin-bottom: 16px;
  }
  .panel h2 { margin: 0 0 12px; font-size: 15.5px; display: flex; align-items: center; justify-content: space-between; gap: 10px; }
  .panel h3 { margin: 14px 0 8px; font-size: 14px; }

  .filter-bar { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 12px; align-items: center; }
  .chip {
    border: 1px solid var(--line);
    background: var(--panel-alt);
    color: var(--muted);
    padding: 4px 10px;
    border-radius: 999px;
    font-size: 12px;
    cursor: pointer;
  }
  .chip.active { background: var(--accent); color: #fff; border-color: var(--accent); }
  .chip:hover { border-color: var(--accent); color: var(--accent); }
  .chip.active:hover { color: #fff; }

  .arch-grid {
    display: grid;
    grid-template-columns: 1fr auto 0.9fr auto 1fr auto 0.8fr;
    gap: 10px;
    align-items: stretch;
  }
  .arch-col {
    background: var(--panel-alt);
    border: 1px solid var(--line);
    border-radius: var(--radius);
    padding: 12px;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .arch-col-title { font-size: 12px; font-weight: 700; color: var(--muted); text-transform: uppercase; letter-spacing: 0.4px; }
  .arch-node {
    background: #fff;
    border: 1px solid var(--line);
    border-radius: 8px;
    padding: 9px 11px;
    cursor: pointer;
    transition: border-color 0.12s, transform 0.12s;
  }
  .arch-node:hover { border-color: var(--accent); transform: translateY(-1px); }
  .arch-node strong { display: block; font-size: 13px; }
  .arch-node span { font-size: 11.5px; color: var(--muted); }
  .arch-arrow { display: grid; place-items: center; font-size: 18px; color: var(--muted); font-weight: 700; }

  .alert-box {
    border-left: 4px solid var(--warn);
    background: var(--warn-soft);
    padding: 10px 14px;
    border-radius: 0 8px 8px 0;
    margin-bottom: 12px;
    font-size: 13px;
  }
  .alert-box.ok { border-color: var(--ok); background: var(--ok-soft); }

  table { width: 100%; border-collapse: collapse; font-size: 13px; }
  th, td { text-align: left; padding: 8px 10px; border-bottom: 1px solid var(--line); vertical-align: top; }
  th { background: var(--panel-alt); color: var(--muted); font-weight: 600; font-size: 12px; position: sticky; top: 63px; }
  tr:hover td { background: #fcfbf8; }
  .table-wrap { overflow-x: auto; }

  .badge {
    display: inline-block;
    padding: 2px 7px;
    border-radius: 5px;
    font-size: 11px;
    font-weight: 600;
    font-family: var(--mono);
    margin: 1px 3px 1px 0;
    white-space: nowrap;
  }
  .b-GET { background: var(--ok-soft); color: var(--ok); }
  .b-POST { background: var(--info-soft); color: var(--info); }
  .b-PATCH, .b-PUT { background: var(--warn-soft); color: var(--warn); }
  .b-DELETE { background: var(--accent-soft); color: var(--accent); }
  .b-perm { background: var(--purple-soft); color: var(--purple); cursor: pointer; }
  .b-perm:hover { outline: 1px solid var(--purple); }
  .b-ws { background: var(--info-soft); color: var(--info); }
  .b-ok { background: var(--ok-soft); color: var(--ok); }
  .b-warn { background: var(--warn-soft); color: var(--warn); }
  .b-err { background: var(--accent-soft); color: var(--accent); }
  .b-muted { background: #efede7; color: var(--muted); }

  .matrix-table th, .matrix-table td { text-align: center; padding: 5px 4px; font-size: 11.5px; }
  .matrix-table td.perm-cell { text-align: left; white-space: nowrap; font-family: var(--mono); position: sticky; left: 0; background: #fff; z-index: 1; }
  .matrix-table tr:hover td.perm-cell { background: #fcfbf8; }
  .matrix-table th.role-head { writing-mode: vertical-rl; text-orientation: mixed; height: 112px; font-size: 11px; cursor: pointer; white-space: nowrap; }
  .matrix-table th.role-head.hl { background: var(--accent-soft); color: var(--accent); }
  .matrix-table tr.hl td { background: #fdf6f4 !important; }
  .dot-yes { color: var(--ok); font-weight: 700; font-size: 14px; }
  .dot-no { color: #dad5c9; }

  .stage-flow { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; margin: 12px 0; }
  .stage-node {
    padding: 10px 14px;
    border: 2px solid var(--line);
    border-radius: 9px;
    background: #fff;
    cursor: pointer;
    min-width: 126px;
    text-align: center;
    transition: all 0.12s;
  }
  .stage-node.selected { border-color: var(--accent); background: var(--accent-soft); }
  .stage-node.allowed { border-color: var(--ok); background: var(--ok-soft); }
  .stage-node.blocked { opacity: 0.45; }
  .stage-node code { font-weight: 700; display: block; }
  .stage-node small { color: var(--muted); font-size: 11px; }

  .two-col { display: grid; grid-template-columns: repeat(auto-fit, minmax(360px, 1fr)); gap: 16px; }
  .anchor-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 10px; }
  .anchor-card {
    border: 1px solid var(--line);
    border-radius: 8px;
    padding: 10px 12px;
    background: var(--panel-alt);
    display: flex;
    flex-direction: column;
    gap: 3px;
  }
  .anchor-card strong { font-size: 13px; }
  .anchor-card small { color: var(--muted); font-size: 12px; }

  .prompt-card {
    border: 1px solid var(--line);
    border-radius: 8px;
    padding: 12px 14px;
    background: var(--panel-alt);
    margin-bottom: 10px;
  }
  .prompt-card pre {
    margin: 8px 0 0;
    padding: 10px;
    background: #fff;
    border: 1px solid var(--line);
    border-radius: 6px;
    white-space: pre-wrap;
    font-family: var(--sans);
    font-size: 12.5px;
    line-height: 1.5;
  }
  .copy-btn {
    border: 1px solid var(--line);
    background: #fff;
    color: var(--ink);
    padding: 3px 9px;
    border-radius: 6px;
    font-size: 12px;
    cursor: pointer;
  }
  .copy-btn:hover { border-color: var(--accent); color: var(--accent); }

  .wizard-btn {
    border: 1px solid var(--line);
    background: #fff;
    padding: 7px 14px;
    border-radius: 7px;
    cursor: pointer;
    margin-right: 8px;
    font-size: 13px;
  }
  .wizard-btn.yes { border-color: var(--ok); color: var(--ok); }
  .wizard-btn.no { border-color: var(--accent); color: var(--accent); }
  .hidden { display: none !important; }

  @media (max-width: 980px) {
    .arch-grid { grid-template-columns: 1fr; }
    .arch-arrow { transform: rotate(90deg); }
  }
</style>
</head>
<body>
<header class="topbar">
  <div class="brand">
    <div class="seal">凯</div>
    <div>
      <h1>KaiDo智采 v1.0 · 系统总览看板</h1>
      <div class="sub" id="gen-meta">自动扫描真实源码生成 · 离线可用</div>
    </div>
  </div>
  <div class="search-wrap">
    <input id="global-search" type="search" placeholder="全局搜索：路由 / 接口 / 权限 / 角色 / 错误码 / 文件..." />
  </div>
  <div class="refresh-hint">更新数据：<code>npm run overview</code></div>
</header>

<main class="container">
  <section class="kpi-grid" id="kpi-grid"></section>

  <nav class="tabs" id="tabs">
    <button class="tab-btn active" data-tab="arch">🗺 全局架构与锚点</button>
    <button class="tab-btn" data-tab="routes">🖥 前端页面地图</button>
    <button class="tab-btn" data-tab="apis">🔌 后端接口索引</button>
    <button class="tab-btn" data-tab="rbac">🔐 角色权限矩阵</button>
    <button class="tab-btn" data-tab="states">🔄 状态机与错误码</button>
    <button class="tab-btn" data-tab="qa">🧪 数据库 / 真假核验 / 排障</button>
  </nav>

  <section id="tab-arch" class="tab-pane"></section>
  <section id="tab-routes" class="tab-pane hidden"></section>
  <section id="tab-apis" class="tab-pane hidden"></section>
  <section id="tab-rbac" class="tab-pane hidden"></section>
  <section id="tab-states" class="tab-pane hidden"></section>
  <section id="tab-qa" class="tab-pane hidden"></section>
</main>

<script id="overview-data" type="application/json">${safeJson}</script>
<script>
const DATA = JSON.parse(document.getElementById('overview-data').textContent);
let currentTab = 'arch';
let searchQ = '';
let routeDomain = 'all';
let apiModule = 'all';
let apiMethod = 'all';
let apiFilter = 'all';
let selectedRole = null;
let selectedPerm = null;
let selectedStage = 'evaluating';
let wizardStep = 0;

const STAGE_LABELS = {
  evaluating: '评估中',
  writing: '编标中',
  compliance: '标前体检',
  opening: '开标 / 封标',
  archived: '已归档',
};

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function switchTab(tab) {
  currentTab = tab;
  document.querySelectorAll('.tab-btn').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
  document.querySelectorAll('.tab-pane').forEach((p) => p.classList.toggle('hidden', p.id !== 'tab-' + tab));
  renderCurrent();
}

function jumpToPerm(permCode) {
  selectedPerm = permCode;
  selectedRole = null;
  switchTab('rbac');
}

function jumpToApiFilter(query) {
  document.getElementById('global-search').value = query;
  searchQ = query.trim().toLowerCase();
  apiModule = 'all';
  apiMethod = 'all';
  apiFilter = 'all';
  switchTab('apis');
}

function renderMetaAndKpis() {
  const dt = new Date(DATA.generatedAt).toLocaleString('zh-CN', { hour12: false });
  document.getElementById('gen-meta').textContent = \`生成时间 \${dt} · 源码真值扫描（零手工维护）\`;
  const s = DATA.stats;
  const kpis = [
    { num: s.webRoutes, lbl: '前端业务路由', hint: '点击查看页面→接口映射', tab: 'routes' },
    { num: s.endpoints, lbl: '后端 API 接口', hint: \`\${s.testedEndpoints} 个已有自动化测试\`, tab: 'apis' },
    { num: \`\${s.roles} × \${s.perms}\`, lbl: '角色 × 权限点', hint: '可点击高亮交叉权限', tab: 'rbac' },
    { num: s.errorCodes, lbl: '统一错误码', hint: \`含 \${DATA.bidStages.length} 个标书状态阶段\`, tab: 'states' },
    { num: \`\${s.sqliteTables} / \${s.prismaModels}\`, lbl: '运行表 / Prisma模型', hint: '双轨存储差异提醒', tab: 'qa', warn: true },
    { num: s.testCases, lbl: 'Vitest 测试用例', hint: \`审计链现有 \${DATA.dbInfo.sqliteInfo.auditCount} 条\`, tab: 'qa' },
  ];
  document.getElementById('kpi-grid').innerHTML = kpis.map((k) => \`
    <div class="kpi \${k.warn ? 'warn' : ''}" onclick="switchTab('\${k.tab}')">
      <div class="num">\${esc(k.num)}</div>
      <div class="lbl">\${esc(k.lbl)}</div>
      <div class="hint">\${esc(k.hint)}</div>
    </div>
  \`).join('');
}

function renderArch() {
  const modCounts = {};
  DATA.endpoints.forEach((e) => { modCounts[e.module] = (modCounts[e.module] || 0) + 1; });
  const domCounts = {};
  DATA.webRoutes.forEach((r) => { domCounts[r.domain] = (domCounts[r.domain] || 0) + 1; });

  const q = searchQ;
  const anchors = DATA.anchors.filter((a) => !q || (a.label + a.path + a.desc).toLowerCase().includes(q));

  document.getElementById('tab-arch').innerHTML = \`
    <div class="panel">
      <h2>
        <span>三层 Monorepo 调用链（点击任意模块直接跳转筛选）</span>
        <span class="badge b-ok">本次已修复：暗标 realName 泄露 & 状态机跳转校验</span>
      </h2>
      <div class="arch-grid">
        <div class="arch-col">
          <div class="arch-col-title">前端 @kaido/web (:5173)</div>
          <div class="arch-node" onclick="routeDomain='bidder';switchTab('routes')"><strong>投标工作台 /b/*</strong><span>\${domCounts.bidder || 0} 页 · 商机/解读/编标/体检</span></div>
          <div class="arch-node" onclick="routeDomain='agency';switchTab('routes')"><strong>招采工作台 /a/*</strong><span>\${domCounts.agency || 0} 页 · 审查/澄清/清标/专家</span></div>
          <div class="arch-node" onclick="routeDomain='expert';switchTab('routes')"><strong>评审工作台 /e/*</strong><span>\${domCounts.expert || 0} 页 · 回避签署/暗标打分</span></div>
          <div class="arch-node" onclick="routeDomain='org';switchTab('routes')"><strong>企业与三员 /org/* /admin</strong><span>\${(domCounts.org || 0) + (domCounts.admin || 0)} 页 · 成员/策略/审计</span></div>
        </div>
        <div class="arch-arrow">→</div>
        <div class="arch-col">
          <div class="arch-col-title">共享契约 @kaido/shared</div>
          <div class="arch-node" onclick="switchTab('rbac')"><strong>permissions.ts</strong><span>\${DATA.stats.roles} 角色 / \${DATA.stats.perms} 权限</span></div>
          <div class="arch-node" onclick="switchTab('states')"><strong>schemas/index.ts</strong><span>\${DATA.stats.schemas} Schema + 状态转移表</span></div>
          <div class="arch-node" onclick="switchTab('states')"><strong>errors.ts</strong><span>\${DATA.stats.errorCodes} 个统一错误码</span></div>
        </div>
        <div class="arch-arrow">→</div>
        <div class="arch-col">
          <div class="arch-col-title">后端 @kaido/server (:8787)</div>
          <div class="arch-node" onclick="apiModule='auth';switchTab('apis')"><strong>auth.routes.ts</strong><span>\${modCounts.auth || 0} 接口 · RSA登录/2FA/会话</span></div>
          <div class="arch-node" onclick="apiModule='bidder';switchTab('apis')"><strong>bidder.routes.ts</strong><span>\${modCounts.bidder || 0} 接口 · 编标/封标/体检</span></div>
          <div class="arch-node" onclick="apiModule='agency';switchTab('apis')"><strong>agency.routes.ts</strong><span>\${modCounts.agency || 0} 接口 · 招标/清标/回避</span></div>
          <div class="arch-node" onclick="apiModule='expert';switchTab('apis')"><strong>expert.routes.ts</strong><span>\${modCounts.expert || 0} 接口 · 承诺书/防锚定/暗标</span></div>
          <div class="arch-node" onclick="apiModule='orgs';switchTab('apis')"><strong>orgs(\${modCounts.orgs||0}) / admin(\${modCounts.admin||0})</strong><span>企业治理、三员分立、QA探针</span></div>
        </div>
        <div class="arch-arrow">→</div>
        <div class="arch-col">
          <div class="arch-col-title">持久化与外部服务</div>
          <div class="arch-node" onclick="switchTab('qa')"><strong>SQLite kaido.db</strong><span>实际运行：app_snapshot + audit_logs</span></div>
          <div class="arch-node" onclick="switchTab('qa')"><strong>Qwen AI 网关</strong><span>6类脱敏 + auto fallback</span></div>
          <div class="arch-node" onclick="switchTab('qa')"><strong>Prisma PostgreSQL</strong><span>规划模型：\${DATA.stats.prismaModels} 张表（未直连）</span></div>
        </div>
      </div>
    </div>

    <div class="panel">
      <h2>日常只需盯住的 \${anchors.length} 个关键锚点文件（点击直达源码）</h2>
      <div class="anchor-grid">
        \${anchors.map((a) => \`
          <div class="anchor-card">
            <strong>\${esc(a.label)}</strong>
            <a class="mono" href="\${esc(a.fileUrl)}">\${esc(a.path)}</a>
            <small>\${esc(a.desc)}</small>
          </div>
        \`).join('')}
      </div>
    </div>
  \`;
}

function renderRoutes() {
  const domains = [
    ['all', '全部'],
    ['bidder', '投标端 /b'],
    ['agency', '招采端 /a'],
    ['expert', '评审端 /e'],
    ['org', '企业管理 /org'],
    ['admin', '三员 /admin'],
    ['auth', '登录/公共'],
  ];
  const filtered = DATA.webRoutes.filter((r) => {
    if (routeDomain !== 'all' && r.domain !== routeDomain) return false;
    if (!searchQ) return true;
    return [r.path, r.label, r.component, r.perm || '', r.file, ...r.apis].join(' ').toLowerCase().includes(searchQ);
  });

  document.getElementById('tab-routes').innerHTML = \`
    <div class="panel">
      <h2><span>前端页面 → 守卫 → 调用接口映射（\${filtered.length} / \${DATA.webRoutes.length}）</span></h2>
      <div class="filter-bar">
        \${domains.map(([k, l]) => \`<button class="chip \${routeDomain === k ? 'active' : ''}" onclick="routeDomain='\${k}';renderRoutes()">\${l}</button>\`).join('')}
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>路由路径</th><th>菜单 / 名称</th><th>空间与权限守卫</th><th>调用的后端接口（可点击查定义）</th><th>源码位置</th></tr></thead>
          <tbody>
            \${filtered.map((r) => \`
              <tr>
                <td><code style="font-weight:700">\${esc(r.path)}</code></td>
                <td>\${esc(r.label)}<div class="mono" style="color:var(--muted);font-size:11px">\${esc(r.component)}</div></td>
                <td>
                  \${r.ws ? \`<span class="badge b-ws">ws:\${esc(r.ws)}</span>\` : ''}
                  \${r.adminOnly ? \`<span class="badge b-err">三员管理员</span>\` : ''}
                  \${r.perm ? \`<span class="badge b-perm" onclick="jumpToPerm('\${esc(r.perm)}')">\${esc(r.perm)}</span>\` : (r.auth ? '<span class="badge b-muted">仅需登录</span>' : '<span class="badge b-ok">公开页</span>')}
                </td>
                <td>
                  \${r.apis.length ? r.apis.map((a) => \`<a class="badge b-GET" href="javascript:void(0)" onclick="jumpToApiFilter('\${esc(a.replace(/:param/g, ''))}')">\${esc(a)}</a>\`).join('') : '<span style="color:var(--muted);font-size:12px">静态页或通过子组件调用</span>'}
                </td>
                <td><a class="mono" href="\${esc(r.fileUrl)}">\${esc(r.file)}:\${r.line}</a></td>
              </tr>
            \`).join('')}
          </tbody>
        </table>
      </div>
    </div>
  \`;
}

function renderApis() {
  const modules = ['all', 'auth', 'orgs', 'admin', 'bidder', 'agency', 'expert', 'app'];
  const methods = ['all', 'GET', 'POST', 'PATCH', 'PUT', 'DELETE'];
  const filtered = DATA.endpoints.filter((e) => {
    if (apiModule !== 'all' && e.module !== apiModule) return false;
    if (apiMethod !== 'all' && e.method !== apiMethod) return false;
    if (apiFilter === 'tested' && !e.tested) return false;
    if (apiFilter === 'untested' && e.tested) return false;
    if (apiFilter === 'unused' && e.webCallers.length > 0) return false;
    if (!searchQ) return true;
    return [e.method, e.path, e.module, e.reqPerm || '', e.reqWs || '', e.guards.join(' '), e.webCallers.join(' ')].join(' ').toLowerCase().includes(searchQ);
  });

  document.getElementById('tab-apis').innerHTML = \`
    <div class="panel">
      <h2><span>后端 API 接口索引（\${filtered.length} / \${DATA.endpoints.length}）</span></h2>
      <div class="filter-bar">
        <span style="font-size:12px;color:var(--muted)">模块:</span>
        \${modules.map((m) => \`<button class="chip \${apiModule === m ? 'active' : ''}" onclick="apiModule='\${m}';renderApis()">\${m === 'all' ? '全部' : m}</button>\`).join('')}
      </div>
      <div class="filter-bar">
        <span style="font-size:12px;color:var(--muted)">方法:</span>
        \${methods.map((m) => \`<button class="chip \${apiMethod === m ? 'active' : ''}" onclick="apiMethod='\${m}';renderApis()">\${m === 'all' ? '全部' : m}</button>\`).join('')}
        <span style="font-size:12px;color:var(--muted);margin-left:8px">状态:</span>
        <button class="chip \${apiFilter === 'all' ? 'active' : ''}" onclick="apiFilter='all';renderApis()">全部</button>
        <button class="chip \${apiFilter === 'tested' ? 'active' : ''}" onclick="apiFilter='tested';renderApis()">有测试</button>
        <button class="chip \${apiFilter === 'untested' ? 'active' : ''}" onclick="apiFilter='untested';renderApis()">待补测试</button>
        <button class="chip \${apiFilter === 'unused' ? 'active' : ''}" onclick="apiFilter='unused';renderApis()">无前端直调</button>
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>方法</th><th>接口路径</th><th>守卫与权限</th><th>前端调用页</th><th>测试</th><th>源码位置</th></tr></thead>
          <tbody>
            \${filtered.map((e) => \`
              <tr>
                <td><span class="badge b-\${e.method}">\${e.method}</span></td>
                <td><code style="font-weight:700">\${esc(e.path)}</code><div style="font-size:11px;color:var(--muted)">模块：\${esc(e.module)}</div></td>
                <td>
                  \${e.guards.map((g) => {
                    if (g.startsWith('perm:')) return \`<span class="badge b-perm" onclick="jumpToPerm('\${esc(g.slice(5))}')">\${esc(g)}</span>\`;
                    if (g.startsWith('ws:')) return \`<span class="badge b-ws">\${esc(g)}</span>\`;
                    if (g === 'public') return \`<span class="badge b-ok">public</span>\`;
                    return \`<span class="badge b-muted">\${esc(g)}</span>\`;
                  }).join('')}
                </td>
                <td>\${e.webCallers.length ? e.webCallers.map((w) => \`<span class="badge b-muted">\${esc(w)}</span>\`).join('') : '<span style="color:var(--muted);font-size:12px">未在页面组件直连</span>'}</td>
                <td>\${e.tested ? '<span class="badge b-ok">已测</span>' : '<span class="badge b-warn">未测</span>'}</td>
                <td><a class="mono" href="\${esc(e.fileUrl)}">\${esc(e.file)}:\${e.line}</a></td>
              </tr>
            \`).join('')}
          </tbody>
        </table>
      </div>
    </div>
  \`;
}

function renderRbac() {
  const perms = DATA.permList.filter((p) => !searchQ || (p.code + p.key + p.group).toLowerCase().includes(searchQ));
  const detailHtml = selectedPerm ? (() => {
    const allowedRoles = DATA.roles.filter((r) => r.perms.includes(selectedPerm));
    const usingApis = DATA.endpoints.filter((e) => e.reqPerm === selectedPerm);
    const usingRoutes = DATA.webRoutes.filter((r) => r.perm === selectedPerm);
    return \`<div class="alert-box ok">
      <strong>已选中权限 <code>\${esc(selectedPerm)}</code></strong>（<a href="javascript:void(0)" onclick="selectedPerm=null;renderRbac()">清除</a>）<br/>
      拥有该权限的角色：\${allowedRoles.map((r) => \`<span class="badge b-ok">\${esc(r.code)} \${esc(r.label)}</span>\`).join('') || '无'}<br/>
      关联页面：\${usingRoutes.map((r) => \`<span class="badge b-ws">\${esc(r.path)}</span>\`).join('') || '无'} ·
      关联接口：\${usingApis.map((a) => \`<span class="badge b-\${a.method}">\${a.method} \${esc(a.shortPath)}</span>\`).join('') || '无'}
    </div>\`;
  })() : selectedRole ? (() => {
    const r = DATA.roles.find((x) => x.code === selectedRole);
    return r ? \`<div class="alert-box ok">
      <strong>已选中角色 <code>\${esc(r.code)}</code>（\${esc(r.label)}）</strong>（<a href="javascript:void(0)" onclick="selectedRole=null;renderRbac()">清除</a>）
      共拥有 <strong>\${r.perms.length}</strong> 项权限。
    </div>\` : '';
  })() : '<div class="alert-box">点击任意 <strong>角色表头</strong> 或 <strong>权限行</strong>，即可高亮它的全部权限边界及关联的页面/接口。</div>';

  document.getElementById('tab-rbac').innerHTML = \`
    <div class="panel">
      <h2><span>RBAC 角色权限矩阵（\${DATA.roles.length} 角色 × \${perms.length} 权限）</span></h2>
      \${detailHtml}
      <div class="table-wrap">
        <table class="matrix-table">
          <thead>
            <tr>
              <th style="text-align:left;position:sticky;left:0;z-index:2;min-width:190px">权限代码</th>
              \${DATA.roles.map((r) => \`<th class="role-head \${selectedRole === r.code ? 'hl' : ''}" onclick="selectedRole=selectedRole==='\${r.code}'?null:'\${r.code}';selectedPerm=null;renderRbac()" title="\${esc(r.code)} \${esc(r.label)}">\${esc(r.code)} \${esc(r.label)}</th>\`).join('')}
            </tr>
          </thead>
          <tbody>
            \${perms.map((p) => \`
              <tr class="\${selectedPerm === p.code ? 'hl' : ''}">
                <td class="perm-cell" style="cursor:pointer" onclick="selectedPerm=selectedPerm==='\${p.code}'?null:'\${p.code}';selectedRole=null;renderRbac()">
                  <span class="badge b-muted">\${esc(p.group)}</span> <code>\${esc(p.code)}</code>
                </td>
                \${DATA.roles.map((r) => {
                  const has = r.perms.includes(p.code);
                  return \`<td style="\${selectedRole === r.code && has ? 'background:var(--ok-soft)' : ''}">\${has ? '<span class="dot-yes">●</span>' : '<span class="dot-no">·</span>'}</td>\`;
                }).join('')}
              </tr>
            \`).join('')}
          </tbody>
        </table>
      </div>
    </div>
  \`;
}

function renderStates() {
  const allowedNext = DATA.bidTransitions[selectedStage] || [];
  const filteredErrors = DATA.errors.filter((e) => !searchQ || (e.code + e.message + e.layer + e.http).toLowerCase().includes(searchQ));
  document.getElementById('tab-states').innerHTML = \`
    <div class="panel">
      <h2>
        <span>投标标书状态机（bid.stage · 点击任意阶段看允许的下一步）</span>
        <span class="badge b-ok">前后端已收口至 @kaido/shared</span>
      </h2>
      <div class="stage-flow">
        \${DATA.bidStages.map((st, idx) => {
          const cls = st === selectedStage ? 'selected' : allowedNext.includes(st) ? 'allowed' : 'blocked';
          return \`
            \${idx > 0 ? '<span style="color:var(--muted)">→</span>' : ''}
            <div class="stage-node \${cls}" onclick="selectedStage='\${st}';renderStates()">
              <code>\${esc(st)}</code>
              <small>\${esc(STAGE_LABELS[st] || st)}</small>
            </div>
          \`;
        }).join('')}
      </div>
      <div class="alert-box ok">
        当前选中 <code>\${esc(selectedStage)}</code>（\${esc(STAGE_LABELS[selectedStage] || '')}）：
        \${allowedNext.length
          ? '允许流转至 ' + allowedNext.map((n) => \`<span class="badge b-ok">\${esc(n)} (\${esc(STAGE_LABELS[n] || '')})</span>\`).join('')
          : '终态，不允许再修改。'}
        · 其余跨阶段跳转会被后端拒绝并返回 <code>409 INVALID_STAGE_TRANSITION</code>。
      </div>
      <div class="two-col" style="margin-top:14px">
        <div class="anchor-card">
          <strong>标书章节状态（section.status）</strong>
          <small><code>todo</code> → <code>writing</code> → <code>done</code> → <code>in_review</code> → <code>approved</code>（驳回回到 <code>writing</code>）</small>
        </div>
        <div class="anchor-card">
          <strong>专家评审状态（task.status）</strong>
          <small><code>PENDING</code>（待签承诺书）→ <code>SIGNED</code>（暗标评审，已剥离 <code>realName</code>）→ <code>SUBMITTED</code>（组长汇总签署）</small>
        </div>
      </div>
    </div>

    <div class="panel">
      <h2><span>统一错误码速查表（\${filteredErrors.length} / \${DATA.errors.length}）</span></h2>
      <div class="table-wrap">
        <table>
          <thead><tr><th>HTTP</th><th>错误码</th><th>默认提示文案</th><th>所属故障层</th></tr></thead>
          <tbody>
            \${filteredErrors.map((e) => \`
              <tr>
                <td><span class="badge \${e.http >= 500 ? 'b-err' : e.http >= 400 ? 'b-warn' : 'b-ok'}">\${e.http}</span></td>
                <td><code>\${esc(e.code)}</code></td>
                <td>\${esc(e.message)}</td>
                <td>\${esc(e.layer)}</td>
              </tr>
            \`).join('')}
          </tbody>
        </table>
      </div>
    </div>
  \`;
}

const WIZARD_STEPS = [
  {
    q: '1. 打开浏览器 F12 → Console，有没有红色 JS 报错？',
    yes: '故障在【① 前端渲染/逻辑层】：直接把红色报错堆栈和页面路径发给 AI 修复。',
    no: null,
  },
  {
    q: '2. 切到 F12 → Network，过滤输入 api/v1，点击按钮后有发出请求吗？',
    yes: null,
    no: '故障在【② 前端事件或守卫层】：检查按钮事件、表单校验，或被 RequirePerm/RequireWs 拦住了。',
  },
  {
    q: '3. 请求状态码是 400 / 422 吗？',
    yes: '故障在【③ 前后端传参契约层】：对比 Network Payload 和 packages/shared/src/schemas/index.ts 字段。',
    no: null,
  },
  {
    q: '4. 请求状态码是 401 / 403 / 409 / 423 吗？',
    yes: '故障在【④ 权限或业务规则拦截层】：看 Response.code（去「状态机与错误码」Tab 查含义）。',
    no: null,
  },
  {
    q: '5. 返回 200 但页面数据不对，或者返回 500？',
    yes: '若 500：把 Response Headers 的 X-Request-Id 发给 AI 查后端路由与 store.ts。若 200 但数据不对：先看 Response JSON 对不对（对=前端读错字段；不对=后端查询或 AI 走了 fallback）。',
    no: '回到上一步核对 Network 状态码，并硬刷新页面（F5）验证是否真落盘。',
  },
];

function renderQa() {
  const sq = DATA.dbInfo.sqliteInfo;
  const prompts = [
    {
      title: '模板 A · 改功能前评估影响范围（先别改代码）',
      body: '我想修改【功能名/需求描述】。先不要改代码，请给我一张影响范围卡片：\\n1. 需要改 @kaido/shared 的哪些类型/权限/Schema？\\n2. 会影响后端哪些 *.routes.ts、状态字段和 store.ts 结构？\\n3. 会影响前端 router.tsx 里的哪些页面与角色？\\n4. 需要同步补哪些 server.test.ts 断言与 docs/ 文档？\\n等我确认后再动手。',
    },
    {
      title: '模板 B · 报 Bug 精准定位（替代“页面坏了”）',
      body: '页面【路径】操作【动作】后异常：\\n- 接口：【方法 /api/v1/...】（状态码 ___，X-Request-Id：___）\\n- Payload 关键字段：___\\n- Response：{ code: ___, message: ___ }\\n- Console 报错：有 / 无\\n请先用 3 句话定位根因层，再修复并补测试断言。',
    },
    {
      title: '模板 C · 防假数据与防文档漂移验收',
      body: '修改完成后请汇报真实证据：\\n1. 运行 npm run typecheck && npm test && npm run overview 并贴出结果；\\n2. 说明数据写入了哪张表或哪个 store.state 字段，是否存在 fallback/mock；\\n3. 列出我只需在浏览器点哪 2～3 步即可肉眼确认。',
    },
  ];

  const stepObj = WIZARD_STEPS[wizardStep];
  const dbKeysHtml = sq.stateKeys.map((k) => \`<span class="badge b-muted">\${esc(k.key)}: \${k.count}</span>\`).join('');

  document.getElementById('tab-qa').innerHTML = \`
    <div class="two-col">
      <div class="panel">
        <h2><span>双轨数据库实况（真假落库一眼看清）</span></h2>
        <div class="alert-box">
          <strong>当前实际运行数据库：SQLite</strong>（<code>\${esc(sq.path)}</code>）<br/>
          仅有 <strong>\${sq.tables.length} 张表</strong>：<code>\${sq.tables.join('</code>, <code>') || '无'}</code>。<br/>
          <code>app_snapshot</code> 大小：\${Math.round((sq.snapshotBytes || 0) / 1024)} KB · 最近写入：\${sq.snapshotUpdatedAt ? new Date(sq.snapshotUpdatedAt).toLocaleString('zh-CN', { hour12: false }) : '未知'} · SM3 审计日志：<strong>\${sq.auditCount}</strong> 条。
        </div>
        <h3>store.state 内存/快照字段计数</h3>
        <div style="margin-bottom:12px">\${dbKeysHtml || '<span style="color:var(--muted)">暂未生成快照</span>'}</div>
        <h3>规划中的 PostgreSQL Prisma 模型（\${DATA.dbInfo.prismaModels.length} 个，当前未直连）</h3>
        <div>\${DATA.dbInfo.prismaModels.map((m) => \`<span class="badge b-ws">\${esc(m)}</span>\`).join('')}</div>
      </div>

      <div class="panel">
        <h2><span>5 步故障定位互动向导</span></h2>
        <div class="anchor-card" style="padding:14px">
          <strong style="font-size:14px">\${esc(stepObj.q)}</strong>
          <div style="margin-top:12px">
            <button class="wizard-btn yes" onclick="wizardAnswer('yes')">是</button>
            <button class="wizard-btn no" onclick="wizardAnswer('no')">否</button>
            <button class="wizard-btn" onclick="wizardStep=0;document.getElementById('wiz-result').textContent='';renderQa()">重置</button>
          </div>
          <div id="wiz-result" style="margin-top:12px;font-weight:600;color:var(--accent)"></div>
        </div>
        <h3 style="margin-top:16px">灰盒核验与真假 AI 判别</h3>
        <ul style="margin:6px 0 0;padding-left:18px;font-size:13px">
          <li>登录 <code>ROOT00 / root / Root@2026#qa</code> 打开顶栏灰盒抽屉，直接看 <code>Qwen=LIVE</code> 还是 <code>AUTO_FALLBACK</code>、<code>SM3=OK</code> 还是 <code>BROKEN</code>。</li>
          <li>任何增删改操作后按 <code>F5</code> 硬刷新验证是否真落盘，并重新跑 <code>npm run overview</code> 确认审计条数和快照时间变化。</li>
          <li>终端一键验证：<code>npm run typecheck && npm test</code>（共 \${DATA.stats.testCases} 条断言）。</li>
        </ul>
      </div>
    </div>

    <div class="panel">
      <h2><span>最近 10 条 SM3 审计日志（来自 kaido.db 只读直读）</span></h2>
      <div class="table-wrap">
        <table>
          <thead><tr><th>序号</th><th>动作 action</th><th>空间</th><th>目标 ID</th><th>QA账号</th><th>时间</th></tr></thead>
          <tbody>
            \${sq.recentAudits.map((a) => \`
              <tr>
                <td class="mono">#\${a.seq}</td>
                <td><code>\${esc(a.action)}</code></td>
                <td>\${a.actor_ws ? \`<span class="badge b-ws">\${esc(a.actor_ws)}</span>\` : '-'}</td>
                <td class="mono">\${esc(a.target_id || '-')}</td>
                <td>\${a.is_qa_actor ? '<span class="badge b-warn">ROOT/QA</span>' : '业务'}</td>
                <td class="mono">\${esc(String(a.created_at).slice(0, 19).replace('T', ' '))}</td>
              </tr>
            \`).join('') || '<tr><td colspan="6" style="color:var(--muted)">暂无审计记录</td></tr>'}
          </tbody>
        </table>
      </div>
    </div>

    <div class="two-col">
      <div class="panel">
        <h2><span>自动化测试覆盖清单（\${DATA.stats.testCases} 条）</span></h2>
        \${DATA.tests.map((suite) => \`
          <h3><code>\${esc(suite.file)}</code></h3>
          <ul style="margin:4px 0 8px;padding-left:18px;font-size:12.5px">
            \${suite.cases.map((c) => \`<li><a href="\${esc(c.fileUrl)}">\${esc(c.name)}</a></li>\`).join('')}
          </ul>
        \`).join('')}
      </div>
      <div class="panel">
        <h2><span>可直接复制给 AI 的 3 个标准提示词</span></h2>
        \${prompts.map((p, i) => \`
          <div class="prompt-card">
            <div style="display:flex;justify-content:space-between;align-items:center">
              <strong>\${esc(p.title)}</strong>
              <button class="copy-btn" onclick="copyPrompt(\${i}, this)">复制</button>
            </div>
            <pre id="prompt-\${i}">\${esc(p.body)}</pre>
          </div>
        \`).join('')}
      </div>
    </div>
  \`;
}

function wizardAnswer(ans) {
  const step = WIZARD_STEPS[wizardStep];
  const msg = step[ans];
  if (msg) {
    document.getElementById('wiz-result').textContent = msg;
  } else if (wizardStep < WIZARD_STEPS.length - 1) {
    wizardStep += 1;
    renderQa();
  }
}

function copyPrompt(idx, btn) {
  const text = document.getElementById('prompt-' + idx).textContent;
  navigator.clipboard?.writeText(text).then(() => {
    const old = btn.textContent;
    btn.textContent = '已复制';
    setTimeout(() => { btn.textContent = old; }, 1200);
  });
}

function renderCurrent() {
  if (currentTab === 'arch') renderArch();
  else if (currentTab === 'routes') renderRoutes();
  else if (currentTab === 'apis') renderApis();
  else if (currentTab === 'rbac') renderRbac();
  else if (currentTab === 'states') renderStates();
  else if (currentTab === 'qa') renderQa();
}

document.querySelectorAll('.tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => switchTab(btn.dataset.tab));
});
document.getElementById('global-search').addEventListener('input', (e) => {
  searchQ = e.target.value.trim().toLowerCase();
  renderCurrent();
});

renderMetaAndKpis();
renderCurrent();
</script>
</body>
</html>
`;

fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true });
fs.writeFileSync(OUT_FILE, html, 'utf8');
console.log(`Generated ${OUT_FILE}`);
console.log(
  `Stats: ${data.stats.webRoutes} routes, ${data.stats.endpoints} APIs (${data.stats.testedEndpoints} tested), ${data.stats.roles} roles x ${data.stats.perms} perms, ${data.stats.errorCodes} errors, ${data.stats.testCases} tests`
);
