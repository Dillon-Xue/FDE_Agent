// ============================================================================
// 回归测试（P0）
// - planGenerator：7 阶段计划卡生成、demo 项目、阶段文档生成不崩溃
// - industryPacks：13 深包（含 AUTO_SENSITIVE）
// - store：project 读写往返（内存 storage mock）
// ============================================================================

import { describe, it, expect, beforeEach, vi } from 'vitest';
import type { IndustryId, ProjectOverview } from '../types';
import {
  generatePlan,
  createDemoProject,
  generateProjectDocs,
} from '../data/planGenerator';
import { INDUSTRY_PACKS, AUTO_SENSITIVE, getIndustryPack } from '../data/industryPacks';
import { useProjectStore } from '../store/useProjectStore';
import type { Project } from '../types';

// 内存版 storage（jsdom 无 IndexedDB），仅验证 store 读写逻辑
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

const OVERVIEW: ProjectOverview = {
  client: '某市三甲医院',
  industryName: '医疗',
  period: { start: '2026-07-01', end: '2026-09-01' },
  budget: '120 万',
  cost: '80 万',
  customerNeeds: '门诊部署 AI 问诊辅助',
  customerPainPoints: '数据可得性差',
  transformGoals: '分诊提速 30%',
  integrationSystems: 'HIS/EMR/PACS',
  customerTools: '',
  overview: '背景',
};

describe('回归 - planGenerator 7 阶段', () => {
  it('generatePlan 返回 7 张计划卡，阶段号 1..7', () => {
    const pack = getIndustryPack('medical');
    const cards = generatePlan(
      { industryId: 'medical', industryName: '医疗', sensitive: true, totalWeeks: 8, overview: OVERVIEW },
      pack,
      1,
    );
    expect(cards.length).toBe(7);
    cards.forEach((c, i) => expect(c.stage).toBe(i + 1));
  });

  it('createDemoProject 生成 7 个阶段', () => {
    const p = createDemoProject();
    expect(p.stages.length).toBe(7);
  });

  it('generateProjectDocs 不崩溃且至少生成 1 份文档', async () => {
    const docs = await generateProjectDocs(createDemoProject());
    expect(Array.isArray(docs)).toBe(true);
    expect(docs.length).toBeGreaterThanOrEqual(1);
    for (const d of docs) {
      expect(d.sections.length).toBeGreaterThan(0);
    }
  });
});

describe('回归 - industryPacks 13 包', () => {
  const EXPECTED_IDS: IndustryId[] = [
    'manufacturing',
    'lowaltitude',
    'insurance',
    'energystorage',
    'embodied-intelligence',
    'medical',
    'government',
    'entertainment',
    'energy',
    'aerospace',
    'crossborder-ecommerce',
    'finance',
    'retail',
  ];

  it('聚合包含 13 个行业包', () => {
    expect(INDUSTRY_PACKS.length).toBe(13);
  });

  it('13 个行业 id 均可解析，且 getIndustryPack 不抛错', () => {
    for (const id of EXPECTED_IDS) {
      expect(getIndustryPack(id).industryId).toBe(id);
    }
  });

  it('AUTO_SENSITIVE 包含医疗与金融', () => {
    expect(AUTO_SENSITIVE).toContain('medical');
    expect(AUTO_SENSITIVE).toContain('finance');
  });
});

describe('回归 - store project 读写往返', () => {
  beforeEach(() => {
    useProjectStore.setState({ projects: [], loaded: false });
  });

  it('addProject → listProjects → updateProject → getProject 往返一致', async () => {
    const p: Project = { ...createDemoProject(), projectId: 'proj-regression-rt' };
    await useProjectStore.getState().addProject(p);

    const list = await useProjectStore.getState().listProjects();
    expect(list.find((x) => x.projectId === p.projectId)).toBeTruthy();

    await useProjectStore.getState().updateProject(p.projectId, { ...p, name: '回归改名' });
    const got = useProjectStore.getState().getProject(p.projectId);
    expect(got?.name).toBe('回归改名');
  });
});
