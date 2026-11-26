import { useDemo } from '../../context/DemoContext';
import { Seal } from '../../components/ui';

export function PendingModule({
  code,
  title,
  docPath,
  summary,
}: {
  code: string;
  title: string;
  docPath: string;
  summary: string;
}) {
  const { navigate, activeProjectId, projects } = useDemo();
  const activeProject = projects.find((p) => p.id === activeProjectId) ?? projects[0];

  return (
    <section style={{ marginTop: 'var(--s4)' }}>
      <div className="head">
        <div>
          <div className="eyebrow">{code} — Module Roadmap</div>
          <h1>{title}</h1>
          <p>{summary}</p>
        </div>
        <Seal variant="quiet">待开发</Seal>
      </div>

      <div className="panel" style={{ marginTop: 'var(--s5)' }}>
        <div className="eyebrow" style={{ marginBottom: '10px' }}>
          当前关联演示项目 · {activeProject.code}
        </div>
        <h2 style={{ font: '700 var(--t-xl)/1.4 var(--f-display)', marginBottom: '12px' }}>{activeProject.title}</h2>
        <p style={{ color: 'var(--ink-2)', fontSize: 'var(--t-sm)', marginBottom: '20px' }}>
          本板块已完成「墨·朱 v0.2」交互与 Mock 接口设计规范（详见 <code>{docPath}</code>），目前优先交付了「板块 01 商机雷达」与「板块 06 资质与知识库」。
        </p>
        <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
          <button className="btn primary" onClick={() => navigate('/radar')}>
            返回 01 · 商机雷达
          </button>
          <button className="btn" onClick={() => navigate('/knowledge')}>
            前往 06 · 资质与知识库
          </button>
        </div>
      </div>
    </section>
  );
}
