# KaiDo智采 v1.0 · 招投标三方协同 AI 工作平台（企业级全栈 Monorepo）

> **赛道**：产业服务与行业应用（覆盖企业内标书协同审批办公场景）
> **AI 引擎**：通义千问 Qwen（阿里云百炼 DashScope OpenAI 兼容接口 + 六类敏感实体出域自动脱敏 + 离线自动兜底）

---

## 1. 工程架构（npm workspaces Monorepo）

```text
招标系统源文件/
├── packages/shared/       # @kaido/shared：三端类型、RBAC 权限矩阵、统一错误码、GB 32100 校验、区号与密码安全策略
├── apps/server/           # @kaido/server：Fastify 5 企业级后端（RSA-OAEP 登录加密、AES-256-GCM/SM4 信封加密、HKDF 时间锁、SM3 审计链、通义千问 SSE、PDF/DOCX 解析与 .docx 导出、SQLite/PostgreSQL+pgvector）
├── apps/web/              # @kaido/web：React 18 + Vite 6 + TypeScript + 本地化字体的三端隔离前端工程
├── docker-compose.yml     # pgvector + Redis + Fastify Server + Nginx（安全响应头 + SSE 无缓冲反代）
└── scripts/backup.sh      # AES-256 加密每日自动备份脚本
```

## 2. 本地一键运行

```bash
cd 招标系统源文件
cp .env.example .env      # 如需真实调用通义千问，请填写 QWEN_API_KEY
npm install
npm run build
npm run dev               # 同时启动后端 http://127.0.0.1:8787 与前端 http://127.0.0.1:5173
```

## 3. 测试与灰盒验收账号

| 空间 / 身份 | 登录方式 | 账号 | 密码 |
| :--- | :--- | :--- | :--- |
| 投标测试员（华信智联 `HXZL01`） | 密码登录 | `+86 11111111` | `123456abc` |
| 招采测试员（正衡代理 `ZHZB01`） | 密码登录 | `+86 22222222` | `123456abc` |
| 评标测试专家（评标组长） | 密码登录 | `+86 33333333` | `123456abc` |
| 全局灰盒总管（含顶栏灰盒查验抽屉与三端切镜） | 企业员工登录 | `ROOT00` / `root` | `Root@2026#qa` |
| 平台三员分立管理后台（`/admin`） | 企业员工登录 | `SYS000` / `root-admin` | `Root@2026#qa` |
| 标准业务示例账号 | 密码登录 | `+86 13800000001 / 02 / 03` | `Kaido@2026` |

## 4. Docker Compose 私有化部署

```bash
cp .env.example .env
docker compose up -d --build
curl -I http://127.0.0.1/api/v1/system/time
```
