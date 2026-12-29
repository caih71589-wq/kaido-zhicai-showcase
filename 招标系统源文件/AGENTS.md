# AGENTS.md — KaiDo 智采 AI 迭代协议

> 本文件是给「后续接手的 AI 助手」的强制工作守则，也适合作为你的人工核对清单。
> 目标：任何人（含 AI）修改本系统时，前端、后端、共享包、文档、验证脚本五者保持同步，改一处不漏一片。

## 项目一句话

npm workspaces Monorepo：`apps/web`（React18+Vite，5173）→ `/api/v1` → `apps/server`（Fastify5，8787，node:sqlite 快照存储）；`packages/shared` 是前后端唯一事实源（类型/权限矩阵/zod schema）。

## 每次修改代码的标准流程（必须按序执行）

1. **定影响面**：先打开/重跑 `tools/系统全局地图.html`（`npm run map` 生成），检索要改的端点或页面，确认牵动的：路由文件、权限点、数据表、前端调用方页面。
2. **同步修改**：凡是改了一个接口/字段/枚举/权限点，必须在同一次提交内同步检查以下五处：
   - `apps/server/src/modules/**`（路由实现）
   - `packages/shared/src/**`（schema / PERMS / ROLE_PERMS / types —— 改这里必须 `npm run build -w @kaido/shared`）
   - `apps/web/src/**`（apiFetch 调用点、router.tsx 守卫、页面取值字段、nav.ts）
   - `scripts/gen-map.mjs` 的 `TABLE_MAP`（新增端点时必须补登记，否则地图标黄）
   - 文档：`功能介绍文档.md` / `modules/0X-*.md`（行为变化时更新对应模块说明）
3. **静态验证**：`npm run typecheck`（前后端+shared 全量）；涉及加密/时间锁/脱敏逻辑时加跑 `npm test`。
4. **动态验证**：`npm run qa`（自动拉起独立后端跑联动+越权+落库用例）；若新增了业务流程，把关键断言追加进 `scripts/qa-suite.mjs`。
5. **数据验证与收尾**：`npm run doctor` 确认真实库落数正确、审计链完整；`npm run map` 刷新全局地图；git 提交信息注明「改动点+影响的端点」。

## 硬性约束（AI 必须遵守）

- 权限判定只允许走 `requirePerm(PERMS.X)` + shared 的 `ROLE_PERMS`，禁止在路由内手写角色字符串比较。
- 新增枚举/状态值必须同时改 `packages/shared/src/types.ts` 与 zod schema，禁止只在后端定义。
- 涉及敏感字段（报价、手机号、证照号）必须走 `crypto/envelope.ts` / `timelock.ts` 现有函数，禁止自行拼接加密逻辑。
- 修改演示种子数据（store.ts seed）时注意：`npm run doctor` 的种子识别直接来源于这份源码，二者天然同步，不要另建假数据清单。
- 不修改 `reports/` 与 `tools/系统全局地图.html` 的手工内容——它们是生成产物，改生成器（scripts/）。
- 完成定义（DoD）：typecheck 通过 + qa 全绿（或在新报告中明确标注失败原因）+ doctor 审计链 ✅ + 地图已重新生成。

## 日常操作速查

| 想干什么 | 命令 / 入口 |
|---|---|
| 起开发环境 | `npm run dev`（前端 5173 + 后端 8787） |
| 全链路自动测试 | `npm run qa` → 看 `reports/qa-report-*.md` |
| 查数据库里真有什么 | `npm run doctor` → 看 `reports/doctor-*.md` |
| 看结构/依赖/权限/链路 | 双击 `tools/系统全局地图.html`（改码后先 `npm run map`） |
| 页面出问题定位分层 | 全局地图 ⑥「排障与迭代」决策表 |
| 恢复演示数据 | 管理端「重置种子」或 `POST /api/v1/ops/reset-seed`（Root 账号） |

## 演示账户（仅本地/演示环境，生产必须关闭 DEMO_MODE 与 ENABLE_ROOT_QA）

| 角色 | 手机号 | 密码 |
|---|---|---|
| 投标管理员 林致远 | 13800000001 | Kaido@2026 |
| 代理 PM 苏明华 | 13800000002 | Kaido@2026 |
| 专家 陈志明 | 13800000003 | Kaido@2026 |
| 便捷测试号（B/A/E） | 11111111 / 22222222 / 33333333 | 123456abc |
| Root 灰盒总管 | 员工登录 ROOT00/root | Root@2026#qa |
