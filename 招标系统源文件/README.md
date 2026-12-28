# KaiDo智采 — 智能招采全流程展示系统

基于 **React 18 + TypeScript + Vite** 构建的纯前端高仿真招采展示系统（零后端依赖，支持静态构建部署），采用 **「墨·朱 Ink & Vermilion v0.2」** 视觉设计体系。

> 详细功能拆解、交互细节与跨模块联动说明请参阅：[功能介绍文档.md](./功能介绍文档.md)

## 功能交付进度

| 序号 | 板块名称 | 路由 | 状态 | 说明 |
| :---: | :--- | :--- | :---: | :--- |
| 01 | 门户大屏与商机雷达 | `/radar` | 已交付 | 海军蓝 Hero + 3D 金币与代码雨、AI 匹配推荐、即时扫描 |
| 02 | 招标文件 AI 智能解读 | `/ai-reader` | 已交付 | 双栏 A4 原文预览、废标红线朱线溯源、评分拆解与流式追问 |
| 03 | AI 标书智能编写工作台 | `/bid-writer` | 已交付 | 三栏协同编辑器（大纲树与 RAG 素材拖拽）、段落 AI 改写、40ms/字流式方案生成、偏离表与宣纸卷轴导出预览 |
| 04 | 合规体检与防串标风控 | `/compliance` | 已交付 | 21 项落墨体检矩阵、AI 一键修正、关系图谱与双栏查重 Diff |
| 05 | 远程开标大厅与 AI 评标 | `/opening-eval` | 已交付 | 海军蓝机械金锁开标大厅、SM4 批量解密、摇摆天平评标矩阵 |
| 06 | 企业资质与 RAG 知识库 | `/knowledge` | 已交付 | 资质防盗水印核验、OCR 模拟入库、Top-3 向量切片检索 |
| 07 | 全流程项目看板与演示中心 | `/projects` | 已交付 | 五列拖拽泳道看板、甘特图今日红线、7 步全链路演示控制台 |

## 目录结构

```text
├── 00-总控设计与集成规范.md     # 总控架构与美学规范
├── 功能介绍文档.md               # 系统全功能与跨模块联动说明文档
├── frontend-template/          # 墨·朱 v0.2 设计规范、Token 与组件速查
├── modules/                    # 01–07 各板块设计文档
├── public/                     # 静态图标资源
└── src/
    ├── assets/objects/         # 业务语义巨物 SVG（金币、朱印、公章、金锁、天平、卷轴）
    ├── components/             # 共享 UI 原语、BrandLogo 与 DemoController
    ├── context/                # DemoContext 全局演示状态机
    ├── layouts/                # AppShell 全局外框（竖排导航 + 顶栏）
    ├── mock/                   # 纯前端 Mock 数据契约与仿真数据集（含 bidEditorData.ts）
    ├── modules/                # 01–07 业务板块独立实现（含 bid-writer/ 工作台）
    └── styles/                 # tokens / app / components / modules / bid-writer 样式表
```

## 本地运行与静态打包

```bash
# 安装依赖
npm install

# 启动开发预览 (http://127.0.0.1:5173)
npm run dev

# 类型检查与生产环境静态打包 (输出至 dist/)
npm run build

# 本地预览打包产物 (http://localhost:4173)
npm run preview
```
