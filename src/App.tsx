import { DemoProvider, useDemo } from './context/DemoContext';
import { AppShell } from './layouts/AppShell';
import RadarModule from './modules/radar/RadarModule';
import KnowledgeModule from './modules/knowledge/KnowledgeModule';
import { PendingModule } from './modules/placeholder/PendingModule';

function ModuleRouter() {
  const { route } = useDemo();

  switch (route.path) {
    case '/radar':
      return <RadarModule />;
    case '/knowledge':
      return <KnowledgeModule />;
    case '/ai-reader':
      return (
        <PendingModule
          code="02 — Tender AI Reader"
          title="招标文件 AI 智能解读"
          docPath="modules/02-招标文件AI解读.md"
          summary="双栏 A4 原文预览与 AI 结构化拆解工作台（废标红线朱线溯源、评分拆解与 Mini Q&A）。"
        />
      );
    case '/bid-writer':
      return (
        <PendingModule
          code="03 — AI Bid Writer"
          title="AI 标书智能编写工作台"
          docPath="modules/03-AI标书编写工作台.md"
          summary="三栏协同编辑器：大纲树、RAG 素材拖拽、40ms 流式方案与偏离表自动生成。"
        />
      );
    case '/compliance':
      return (
        <PendingModule
          code="04 — Compliance & Anti-Collusion"
          title="合规体检与防串标风控"
          docPath="modules/04-合规体检与风控中心.md"
          summary="21 项规则 3×7 落墨体检矩阵、AI 一键修正废标项、关系图谱与双栏查重 Diff。"
        />
      );
    case '/opening-eval':
      return (
        <PendingModule
          code="05 — Opening Hall & AI Evaluation"
          title="远程开标大厅与 AI 辅助评标"
          docPath="modules/05-开标大厅与AI评标.md"
          summary="海军蓝仪式感开标大厅（金锁解密与报价线对比）及天平矩阵 AI 辅助评标。"
        />
      );
    case '/projects':
      return (
        <PendingModule
          code="07 — Project Lifecycle Hub"
          title="全流程项目看板与演示中心"
          docPath="modules/07-项目看板与演示中心.md"
          summary="五列阶段泳道看板、甘特进度视图与项目全周期时间轴。"
        />
      );
    default:
      return <RadarModule />;
  }
}

export default function App() {
  return (
    <DemoProvider>
      <AppShell>
        <ModuleRouter />
      </AppShell>
    </DemoProvider>
  );
}
