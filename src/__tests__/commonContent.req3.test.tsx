// ============================================================================
// REQ 3 通用内容去重 —— 组件 / 集成测试
// 1) CommonContentPage：渲染 6+ 类项目级内容区块；对缺新字段的旧项目不崩溃（?? [] 守卫生效）
// 2) PlanCard：不再重复渲染 注意事项/AI切入/AI受限/风险/架构/汇报；保留「📌 项目通用内容 →」链接
// ============================================================================

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { CommonContentPage } from '../pages/CommonContentPage';
import { PlanCard } from '../components/kanban/PlanCard';
import { useProjectStore } from '../store/useProjectStore';
import type { Project, CommonContent, PlanCard as PlanCardType } from '../types';

// 用内存版 storage 替换 Dexie（jsdom 无 IndexedDB），仅验证 store/组件逻辑
vi.mock('../services/storage', () => {
  const projects = new Map<string, Project>();
  return {
    storage: {
      listProjects: vi.fn(async () => [...projects.values()].filter((p) => !p.deleted)),
      saveProject: vi.fn(async (p: Project) => {
        projects.set(p.projectId, p);
      }),
      getProject: vi.fn(async (id: string) => projects.get(id)),
      softDeleteProject: vi.fn(async (id: string) => {
        const p = projects.get(id);
        if (p) projects.set(id, { ...p, deleted: true });
      }),
      setPaused: vi.fn(async (id: string, paused: boolean) => {
        const p = projects.get(id);
        if (p) projects.set(id, { ...p, paused });
      }),
      saveDoc: vi.fn(),
      listDocs: vi.fn(async () => []),
      getDoc: vi.fn(),
      saveVersion: vi.fn(),
      listVersions: vi.fn(async () => []),
      saveAttachment: vi.fn(),
      listAttachments: vi.fn(async () => []),
      saveKnowledge: vi.fn(),
      getSetting: vi.fn(),
      setSetting: vi.fn(),
    },
  };
});

const CATEGORY_TITLES = [
  'AI 切入点',
  '风险点',
  '行业痛点',
  '注意事项',
  'AI 受限点',
  '架构提示',
  '客户汇报要点',
];

function makeProject(id: string, common: CommonContent | undefined): Project {
  return {
    projectId: id,
    name: '测试项目',
    industryId: 'medical',
    industryName: '医疗',
    aiMode: 'cloud',
    status: 'in-progress',
    currentStage: 1,
    period: { start: '2026-01-01', end: '2026-06-30' },
    sensitive: false,
    paused: false,
    deleted: false,
    createdAt: '2026-01-01',
    client: '客户X',
    overview: {
      client: '客户X',
      industryName: '医疗',
      period: { start: '2026-01-01', end: '2026-06-30' },
      budget: '100 万',
      cost: '60 万',
      customerNeeds: '需求',
      customerPainPoints: '痛点',
      transformGoals: '目标',
      integrationSystems: 'HIS',
      customerTools: '',
      overview: '背景',
    },
    common: common as CommonContent,
    stages: [],
    requirementVersion: 'V1.0.0',
  };
}

function fullCommon(): CommonContent {
  return {
    aiEntryPoints: [{ id: 'a1', title: '智能分诊' }],
    riskPoints: [{ id: 'r1', title: '数据合规', level: '高' }],
    industryPainPoints: [{ id: 'p1', title: '基层薄弱', quantified: '80%' }],
    notes: ['注意口径统一'],
    aiLimitations: ['涉密不可上云'],
    archHints: ['采用微服务'],
    reportPoints: ['周报重点'],
  };
}

describe('REQ 3 - CommonContentPage', () => {
  const id = 'proj-req3-full';

  beforeEach(() => {
    useProjectStore.setState({ projects: [makeProject(id, fullCommon())], loaded: true });
  });

  it('渲染全部 6+ 类项目级内容区块标题', () => {
    render(
      <MemoryRouter initialEntries={[`/projects/${id}/common`]}>
        <Routes>
          <Route path="/projects/:id/common" element={<CommonContentPage />} />
        </Routes>
      </MemoryRouter>,
    );

    for (const title of CATEGORY_TITLES) {
      expect(screen.getByText(title), `应渲染区块标题：${title}`).toBeTruthy();
    }
  });

  it('旧项目（common 缺新字段）不崩溃，守卫生效渲染空区块', () => {
    // 模拟旧持久化项目：common 整个缺失
    useProjectStore.setState({
      projects: [makeProject('proj-req3-old', undefined as unknown as CommonContent)],
      loaded: true,
    });

    expect(() =>
      render(
        <MemoryRouter initialEntries={['/projects/proj-req3-old/common']}>
          <Routes>
            <Route path="/projects/:id/common" element={<CommonContentPage />} />
          </Routes>
        </MemoryRouter>,
      ),
    ).not.toThrow();

    // 即便数据为空，区块标题仍应渲染（safeCommon 兜底为 []）
    for (const title of CATEGORY_TITLES) {
      expect(screen.getByText(title)).toBeTruthy();
    }
  });

  it('旧项目（common = {} 空对象）同样不崩溃', () => {
    useProjectStore.setState({
      projects: [makeProject('proj-req3-empty', {} as CommonContent)],
      loaded: true,
    });

    expect(() =>
      render(
        <MemoryRouter initialEntries={['/projects/proj-req3-empty/common']}>
          <Routes>
            <Route path="/projects/:id/common" element={<CommonContentPage />} />
          </Routes>
        </MemoryRouter>,
      ),
    ).not.toThrow();
  });
});

describe('REQ 3 - PlanCard 去重', () => {
  function makeStage(): PlanCardType {
    return {
      stage: 1,
      name: '需求调研',
      goal: '完成需求梳理',
      timeWindow: { startWeek: 1, endWeek: 2, remainingDays: 10 },
      tasks: [{ id: 't1', text: '梳理业务需求', done: false }],
      notes: [],
      aiEntryPoints: [],
      aiLimitations: [],
      risks: [],
      archHints: [],
      reportPoints: [],
      inputs: [],
      outputs: [],
      keyPeople: [],
      audit: { severity: 'info', deviation: false, note: '暂无偏离' },
    };
  }

  function renderCard() {
    return render(
      <MemoryRouter>
        <PlanCard stage={makeStage()} projectId="proj-card-x" onToggleTask={() => {}} onChangeIO={() => {}} />
      </MemoryRouter>,
    );
  }

  it('不再重复渲染 注意事项/AI切入/AI受限/风险/架构/汇报 等阶段内段落', () => {
    renderCard();

    // 这些原属被移除的「阶段内重复段」标题不应出现
    for (const removed of ['风险', 'AI 切入', '注意事项', 'AI 受限点', '架构提示', '客户汇报要点']) {
      expect(screen.queryByText(removed), `不应重复渲染：${removed}`).toBeNull();
    }
  });

  it('保留「📌 项目通用内容 →」链接且指向 /projects/<id>/common', () => {
    renderCard();

    const link = screen.getByRole('link', { name: /项目通用内容/ });
    expect(link).toBeTruthy();
    expect(link.getAttribute('href')).toBe('/projects/proj-card-x/common');
  });
});
