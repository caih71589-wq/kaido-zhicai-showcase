import { DemoProvider, useDemo } from './context/DemoContext';
import { AppShell } from './layouts/AppShell';
import RadarModule from './modules/radar/RadarModule';
import AiReaderModule from './modules/ai-reader/AiReaderModule';
import BidWriterModule from './modules/bid-writer/BidWriterModule';
import ComplianceModule from './modules/compliance/ComplianceModule';
import OpeningEvalModule from './modules/opening-eval/OpeningEvalModule';
import KnowledgeModule from './modules/knowledge/KnowledgeModule';
import ProjectHubModule from './modules/project-hub/ProjectHubModule';

function ModuleRouter() {
  const { route } = useDemo();

  switch (route.path) {
    case '/radar':
      return <RadarModule />;
    case '/ai-reader':
      return <AiReaderModule />;
    case '/bid-writer':
      return <BidWriterModule />;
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
