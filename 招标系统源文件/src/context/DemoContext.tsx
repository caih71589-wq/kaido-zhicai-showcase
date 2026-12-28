import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { INITIAL_BID_OUTLINE } from '../mock/bidEditorData';
import { INITIAL_COMPLIANCE_RULES } from '../mock/complianceData';
import { INITIAL_CERTS } from '../mock/knowledgeData';
import { INITIAL_OPENING_ROOM_DATA } from '../mock/openingRoomData';
import { INITIAL_HUB_PROJECTS } from '../mock/projectHubData';
import { INITIAL_PROJECTS, INITIAL_RADAR_KEYWORDS } from '../mock/projects';
import type {
  BidParagraph,
  BidderVaultItem,
  CertItem,
  ComplianceRule,
  DemoRole,
  DeviationRow,
  EvalCriterion,
  HubProjectCard,
  OutlineNode,
  PipelineStage,
  RadarProject,
} from '../mock/types';

export interface RouteState {
  path: string;
  query: URLSearchParams;
}

function parseHash(): RouteState {
  const raw = window.location.hash.replace(/^#/, '') || '/radar';
  const [pathPart, searchPart = ''] = raw.split('?');
  const path = pathPart === '/' || !pathPart ? '/radar' : pathPart;
  return { path, query: new URLSearchParams(searchPart) };
}

function cloneTable(table?: OutlineNode['aiDraftTable']): OutlineNode['aiDraftTable'] {
  if (!table) return undefined;
  return {
    ...table,
    headers: [...table.headers],
    rows: table.rows.map((row) => [...row]),
  };
}

function cloneBidOutline(nodes: OutlineNode[]): OutlineNode[] {
  return nodes.map((node) => ({
    ...node,
    paragraphs: node.paragraphs.map((p) => ({
      ...p,
      table: cloneTable(p.table),
    })),
    aiDraftTable: cloneTable(node.aiDraftTable),
  }));
}

function cloneInitialOpening() {
  return {
    bidders: INITIAL_OPENING_ROOM_DATA.bidders.map((b) => ({ ...b })),
    criteria: INITIAL_OPENING_ROOM_DATA.criteria.map((c) => ({
      ...c,
      expertScores: { ...c.expertScores },
      aiScores: { ...c.aiScores },
    })),
  };
}

interface DemoContextValue {
  route: RouteState;
  navigate: (to: string) => void;
  activeProjectId: string;
  setActiveProject: (id: string) => void;
  role: DemoRole;
  setRole: (role: DemoRole) => void;
  projects: RadarProject[];
  toggleFavorite: (id: string) => void;
  addScannedProject: (keyword: string) => RadarProject;
  radarKeywords: string[];
  addRadarKeyword: (kw: string) => boolean;
  removeRadarKeyword: (kw: string) => void;
  certs: CertItem[];
  addCert: (cert: CertItem) => void;
  // Module 02: AI Reader acknowledged redlines
  acknowledgedClauses: Record<string, boolean>;
  toggleClauseAck: (clauseId: string) => void;
  // Module 03: AI Bid Writer state
  bidOutlineNodes: OutlineNode[];
  bidLastSavedAt: string;
  updateBidParagraphText: (
    nodeId: string,
    paragraphId: string,
    newText: string,
    markAi?: boolean
  ) => void;
  appendBidParagraph: (nodeId: string, paragraph: BidParagraph, markDone?: boolean) => void;
  adoptBidDraft: (
    nodeId: string,
    draftText: string,
    table?: OutlineNode['aiDraftTable'],
    diagramId?: OutlineNode['aiDraftDiagramId']
  ) => void;
  insertBidDeviationTable: (nodeId: string, rows: DeviationRow[]) => void;
  // Module 04: Compliance 21-rule state
  complianceRules: ComplianceRule[];
  complianceScore: number;
  fixComplianceRule: (ruleId: string) => void;
  // Module 05: Opening Hall & AI Evaluation state
  openingBidders: BidderVaultItem[];
  openingCriteria: EvalCriterion[];
  lockOpened: boolean;
  openingCountdown: number;
  setOpeningCountdown: React.Dispatch<React.SetStateAction<number>>;
  setLockOpened: (open: boolean) => void;
  markBidderDecrypted: (bidderId: string) => void;
  updateExpertScore: (criterionId: string, bidderId: string, score: number) => void;
  // Module 07: Project Lifecycle Hub state
  hubProjects: HubProjectCard[];
  moveHubProjectStage: (projectId: string, stage: PipelineStage) => void;
  // UI feedback & reset
  toast: string | null;
  showToast: (msg: string) => void;
  pulseNavPath: string | null;
  triggerNavPulse: (path: string) => void;
  resetAll: () => void;
}

const DemoContext = createContext<DemoContextValue | null>(null);

export const ROLE_META: Record<DemoRole, { stamp: string; label: string; chip: string }> = {
  bidder: { stamp: '标', label: '投标经理 · 林', chip: '投标方' },
  tenderer: { stamp: '代', label: '招标代理 · 周', chip: '代理' },
  expert: { stamp: '评', label: '评标专家 · 陈', chip: '专家' },
};

const INITIAL_ACK_CLAUSES: Record<string, boolean> = {
  'cl-red-1': true,
  'cl-red-3': true,
  'cl-red-4': true,
  'cl-red-5': true,
  'cl-qual-1': true,
  'cl-qual-2': true,
};

export function DemoProvider({ children }: { children: React.ReactNode }) {
  const [route, setRoute] = useState<RouteState>(parseHash);
  const [activeProjectId, setActiveProjectId] = useState<string>('PRJ-2026-001');
  const [role, setRole] = useState<DemoRole>('bidder');
  const [projects, setProjects] = useState<RadarProject[]>(INITIAL_PROJECTS);
  const [radarKeywords, setRadarKeywords] = useState<string[]>(INITIAL_RADAR_KEYWORDS);
  const [certs, setCerts] = useState<CertItem[]>(INITIAL_CERTS);

  // Module 02
  const [acknowledgedClauses, setAcknowledgedClauses] =
    useState<Record<string, boolean>>(INITIAL_ACK_CLAUSES);

  // Module 03
  const [bidOutlineNodes, setBidOutlineNodes] = useState<OutlineNode[]>(() =>
    cloneBidOutline(INITIAL_BID_OUTLINE)
  );
  const [bidLastSavedAt, setBidLastSavedAt] = useState<string>('刚刚');

  // Module 04
  const [complianceRules, setComplianceRules] = useState<ComplianceRule[]>(() =>
    INITIAL_COMPLIANCE_RULES.map((r) => ({ ...r }))
  );

  // Module 05
  const [openingBidders, setOpeningBidders] = useState<BidderVaultItem[]>(
    () => cloneInitialOpening().bidders
  );
  const [openingCriteria, setOpeningCriteria] = useState<EvalCriterion[]>(
    () => cloneInitialOpening().criteria
  );
  const [lockOpened, setLockOpened] = useState(false);
  const [openingCountdown, setOpeningCountdown] = useState(15);

  // Module 07
  const [hubProjects, setHubProjects] = useState<HubProjectCard[]>(() =>
    INITIAL_HUB_PROJECTS.map((p) => ({ ...p, timeline: p.timeline.map((t) => ({ ...t })) }))
  );

  const [toast, setToast] = useState<string | null>(null);
  const [pulseNavPath, setPulseNavPath] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const pulseTimerRef = useRef<number | null>(null);

  const complianceScore = complianceRules.reduce((acc, r) => {
    if (r.status === 'risk' || r.status === 'warn') return acc - r.scoreImpact;
    return acc;
  }, 100);

  useEffect(() => {
    const onHashChange = () => {
      const next = parseHash();
      setRoute(next);
      const qProject = next.query.get('projectId');
      if (qProject) setActiveProjectId(qProject);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

  const navigate = useCallback((to: string) => {
    const target = to.startsWith('/') ? to : `/${to}`;
    const [pathPart, searchPart = ''] = target.split('?');
    const path = pathPart === '/' || !pathPart ? '/radar' : pathPart;
    const query = new URLSearchParams(searchPart);
    const qProject = query.get('projectId');
    if (qProject) setActiveProjectId(qProject);
    setRoute({ path, query });
    if (window.location.hash !== `#${target}`) {
      window.location.hash = `#${target}`;
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const setActiveProject = useCallback((id: string) => {
    setActiveProjectId(id);
  }, []);

  const toggleFavorite = useCallback(
    (id: string) => {
      setProjects((prev) =>
        prev.map((p) => {
          if (p.id !== id) return p;
          const nextFav = !p.isFavorited;
          showToast(nextFav ? `已将「${p.title}」加入投标看板` : `已从投标看板移出「${p.title}」`);
          return { ...p, isFavorited: nextFav };
        })
      );
    },
    [showToast]
  );

  const addRadarKeyword = useCallback((kw: string) => {
    const trimmed = kw.trim();
    if (!trimmed) return false;
    setRadarKeywords((prev) => (prev.includes(trimmed) ? prev : [trimmed, ...prev]));
    return true;
  }, []);

  const removeRadarKeyword = useCallback((kw: string) => {
    setRadarKeywords((prev) => prev.filter((item) => item !== kw));
  }, []);

  const addScannedProject = useCallback((keyword: string): RadarProject => {
    const clean = keyword.trim() || '数字孪生';
    const seq = Math.floor(150 + Math.random() * 800);
    const created: RadarProject = {
      id: `PRJ-2026-SCAN-${seq}`,
      code: `KD-AI-2026${seq}`,
      title: `市域${clean}城市治理协同平台一期采购项目`,
      tenderer: '某市城市运行与数字政务管理中心',
      region: '华东',
      city: '杭州',
      industry: '智慧城市',
      tenderType: '公开招标',
      budget: 1280,
      publishDate: '2026-11-26',
      deadline: '12.01 10:00',
      hoursRemaining: 107,
      aiMatchScore: 95,
      matchReasons: [
        `命中雷达即时订阅关键词「${clean}」`,
        '企业知识库含 3 份高相关方案切片（余弦相似度 0.94）',
        '资质门槛与 CMMI5 / 电子智能化壹级完全契合',
      ],
      riskCount: 1,
      status: '报名中',
      isFavorited: false,
      summary: `面向全区建设围绕「${clean}」为核心的实时态势感知与多部门协同指挥系统，要求提供国产化全栈适配方案及 3 年驻场运维承诺。`,
      contact: '林工 · 0571-8700****',
      acquireWindow: '2026.11.26 10:00 — 2026.11.30 17:00',
    };
    setProjects((prev) => [created, ...prev]);
    return created;
  }, []);

  const addCert = useCallback(
    (cert: CertItem) => {
      setCerts((prev) => [cert, ...prev]);
      showToast(`OCR 核验完成：已归档「${cert.name}」`);
    },
    [showToast]
  );

  const toggleClauseAck = useCallback((clauseId: string) => {
    setAcknowledgedClauses((prev) => ({ ...prev, [clauseId]: !prev[clauseId] }));
  }, []);

  const updateBidParagraphText = useCallback(
    (nodeId: string, paragraphId: string, newText: string, markAi?: boolean) => {
      setBidOutlineNodes((prev) =>
        prev.map((node) =>
          node.id !== nodeId
            ? node
            : {
                ...node,
                paragraphs: node.paragraphs.map((p) =>
                  p.id !== paragraphId
                    ? p
                    : {
                        ...p,
                        text: newText,
                        ...(markAi !== undefined ? { isAiGenerated: markAi } : {}),
                      }
                ),
              }
        )
      );
      setBidLastSavedAt('刚刚 · 已自动同步');
    },
    []
  );

  const appendBidParagraph = useCallback(
    (nodeId: string, paragraph: BidParagraph, markDone?: boolean) => {
      const cloned: BidParagraph = {
        ...paragraph,
        table: cloneTable(paragraph.table),
      };
      setBidOutlineNodes((prev) =>
        prev.map((node) => {
          if (node.id !== nodeId) return node;
          const nextStatus = markDone
            ? 'done'
            : node.status === 'todo'
              ? 'writing'
              : node.status;
          const nextCovered = markDone ? node.totalPoints : node.coveredPoints;
          return {
            ...node,
            status: nextStatus,
            coveredPoints: nextCovered,
            paragraphs: [...node.paragraphs, cloned],
          };
        })
      );
      setBidLastSavedAt('刚刚 · 已自动同步');
    },
    []
  );

  const adoptBidDraft = useCallback(
    (
      nodeId: string,
      draftText: string,
      table?: OutlineNode['aiDraftTable'],
      diagramId?: OutlineNode['aiDraftDiagramId']
    ) => {
      setBidOutlineNodes((prev) =>
        prev.map((node) => {
          if (node.id !== nodeId) return node;
          const newParagraph: BidParagraph = {
            id: `p-draft-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            heading: `${node.code} AI 智能生成方案正文`,
            headingLevel: 3,
            text: draftText,
            isAiGenerated: true,
            table: cloneTable(table),
            diagramId,
          };
          return {
            ...node,
            status: 'done',
            coveredPoints: node.totalPoints,
            paragraphs: [...node.paragraphs, newParagraph],
          };
        })
      );
      setBidLastSavedAt('刚刚 · 已自动同步');
    },
    []
  );

  const insertBidDeviationTable = useCallback((nodeId: string, rows: DeviationRow[]) => {
    setBidOutlineNodes((prev) =>
      prev.map((node) => {
        if (node.id !== nodeId) return node;
        const deviationParagraph: BidParagraph = {
          id: `p-dev-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          heading: '技术与商务规格偏离响应表',
          headingLevel: 3,
          text: `针对招标文件核心技术与商务条款，我方逐条核验响应如下（共 ${rows.length} 项，无任何负偏离）：`,
          isAiGenerated: true,
          table: {
            caption: '表：技术与商务规格偏离响应明细表',
            headers: ['类别', '条款号', '招标要求', '投标响应', '偏离结论'],
            rows: rows.map((r) => [r.type, r.clauseNo, r.requirement, r.response, r.deviation]),
          },
        };
        return {
          ...node,
          status: node.status === 'todo' ? 'writing' : node.status,
          paragraphs: [...node.paragraphs, deviationParagraph],
        };
      })
    );
    setBidLastSavedAt('刚刚 · 已自动同步');
  }, []);

  const fixComplianceRule = useCallback(
    (ruleId: string) => {
      setComplianceRules((prev) => {
        const next = prev.map((r) => (r.id === ruleId ? { ...r, status: 'fixed' as const } : r));
        const nextScore = next.reduce((acc, r) => (r.status === 'risk' || r.status === 'warn' ? acc - r.scoreImpact : acc), 100);
        const hasRemainingRisk = next.some((r) => r.status === 'risk' || r.status === 'warn');
        setHubProjects((hub) =>
          hub.map((p) =>
            p.id === 'PRJ-2026-001'
              ? { ...p, complianceScore: nextScore, hasRisk: hasRemainingRisk }
              : p
          )
        );
        return next;
      });
      showToast('合规项已自动修正并同步至标书与项目看板');
    },
    [showToast]
  );

  const markBidderDecrypted = useCallback((bidderId: string) => {
    setOpeningBidders((prev) =>
      prev.map((b) => (b.id === bidderId ? { ...b, decrypted: true } : b))
    );
  }, []);

  const updateExpertScore = useCallback((criterionId: string, bidderId: string, score: number) => {
    setOpeningCriteria((prev) =>
      prev.map((c) =>
        c.id === criterionId
          ? { ...c, expertScores: { ...c.expertScores, [bidderId]: score } }
          : c
      )
    );
  }, []);

  const moveHubProjectStage = useCallback(
    (projectId: string, stage: PipelineStage) => {
      const stageProgressMap: Record<PipelineStage, number> = {
        evaluating: 25,
        writing: 65,
        compliance: 88,
        opening: 96,
        archived: 100,
      };
      setHubProjects((prev) =>
        prev.map((p) =>
          p.id === projectId
            ? { ...p, stage, progress: Math.max(p.progress, stageProgressMap[stage]) }
            : p
        )
      );
      showToast('阶段流转成功');
    },
    [showToast]
  );

  const triggerNavPulse = useCallback((path: string) => {
    setPulseNavPath(path);
    if (pulseTimerRef.current) window.clearTimeout(pulseTimerRef.current);
    pulseTimerRef.current = window.setTimeout(() => setPulseNavPath(null), 1100);
  }, []);

  const resetAll = useCallback(() => {
    setProjects(INITIAL_PROJECTS);
    setRadarKeywords(INITIAL_RADAR_KEYWORDS);
    setCerts(INITIAL_CERTS);
    setActiveProjectId('PRJ-2026-001');
    setRole('bidder');
    setAcknowledgedClauses(INITIAL_ACK_CLAUSES);
    setBidOutlineNodes(cloneBidOutline(INITIAL_BID_OUTLINE));
    setBidLastSavedAt('刚刚');
    setComplianceRules(INITIAL_COMPLIANCE_RULES.map((r) => ({ ...r })));
    const freshOpening = cloneInitialOpening();
    setOpeningBidders(freshOpening.bidders);
    setOpeningCriteria(freshOpening.criteria);
    setLockOpened(false);
    setOpeningCountdown(15);
    setHubProjects(
      INITIAL_HUB_PROJECTS.map((p) => ({ ...p, timeline: p.timeline.map((t) => ({ ...t })) }))
    );
    showToast('已重置 KaiDo智采 全部演示状态');
  }, [showToast]);

  return (
    <DemoContext.Provider
      value={{
        route,
        navigate,
        activeProjectId,
        setActiveProject,
        role,
        setRole,
        projects,
        toggleFavorite,
        addScannedProject,
        radarKeywords,
        addRadarKeyword,
        removeRadarKeyword,
        certs,
        addCert,
        acknowledgedClauses,
        toggleClauseAck,
        bidOutlineNodes,
        bidLastSavedAt,
        updateBidParagraphText,
        appendBidParagraph,
        adoptBidDraft,
        insertBidDeviationTable,
        complianceRules,
        complianceScore,
        fixComplianceRule,
        openingBidders,
        openingCriteria,
        lockOpened,
        openingCountdown,
        setOpeningCountdown,
        setLockOpened,
        markBidderDecrypted,
        updateExpertScore,
        hubProjects,
        moveHubProjectStage,
        toast,
        showToast,
        pulseNavPath,
        triggerNavPulse,
        resetAll,
      }}
    >
      {children}
    </DemoContext.Provider>
  );
}

export function useDemo() {
  const ctx = useContext(DemoContext);
  if (!ctx) throw new Error('useDemo must be used inside DemoProvider');
  return ctx;
}
