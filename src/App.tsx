import { DemoProvider, useDemo } from './context/DemoContext';
import { AppShell } from './layouts/AppShell';
import RadarModule from './modules/radar/RadarModule';
import AiReaderModule from './modules/ai-reader/AiReaderModule';
import ComplianceModule from './modules/compliance/ComplianceModule';
import OpeningEvalModule from './modules/opening-eval/OpeningEvalModule';
import KnowledgeModule from './modules/knowledge/KnowledgeModule';
import ProjectHubModule from './modules/project-hub/ProjectHubModule';
import { PendingModule } from './modules/placeholder/PendingModule';

function ModuleRouter() {
  const { route } = useDemo();

  switch (route.path) {
    case '/radar':
      return <RadarModule />;
    case '/ai-reader':
      return <AiReaderModule />;
    case '/bid-writer':
      return (
        <PendingModule
          code="03 — AI Bid Writer"
          title="AI 标书智能编写工作台"
          docPath="modules/03-AI标书编写工作台.md"
          summary="三栏协同编辑器：大纲树、RAG 素材拖拽、40ms 流式方案与偏离表自动生成（已规划至三期交付）。"
        />
      );
    case '/compliance':
      return <ComplianceModule />;
    case '/opening-eval':
      return <OpeningEvalModule />;
    case '/knowledge':
      return <KnowledgeModule />;
    case '/projects':
      return <ProjectHubModule />;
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
