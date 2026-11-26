import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { INITIAL_CERTS } from '../mock/knowledgeData';
import { INITIAL_PROJECTS, INITIAL_RADAR_KEYWORDS } from '../mock/projects';
import type { CertItem, DemoRole, RadarProject } from '../mock/types';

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

export function DemoProvider({ children }: { children: React.ReactNode }) {
  const [route, setRoute] = useState<RouteState>(parseHash);
  const [activeProjectId, setActiveProjectId] = useState<string>('PRJ-2026-001');
  const [role, setRole] = useState<DemoRole>('bidder');
  const [projects, setProjects] = useState<RadarProject[]>(INITIAL_PROJECTS);
  const [radarKeywords, setRadarKeywords] = useState<string[]>(INITIAL_RADAR_KEYWORDS);
  const [certs, setCerts] = useState<CertItem[]>(INITIAL_CERTS);
  const [toast, setToast] = useState<string | null>(null);
  const [pulseNavPath, setPulseNavPath] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const pulseTimerRef = useRef<number | null>(null);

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
