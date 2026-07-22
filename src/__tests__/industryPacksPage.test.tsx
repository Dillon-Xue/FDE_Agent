// ============================================================================
// IndustryPacksPage 组件测试（v1.2.0，修改点 3）
// 1) 行业列表渲染为表格（一行一个行业），不再是拥挤的卡片网格；
// 2) 顶部保留「新建行业」按钮（不再放在末尾虚线卡片）；
// 3) 表头含「关联模型 / SOP / 模板集」三列；
// 4) 所有行业（内置 + 自定义）均显示删除入口，删除前检查未结束项目。
// ============================================================================

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { IndustryPacksPage } from '../pages/IndustryPacksPage';
import { useIndustryStore } from '../store/useIndustryStore';
import type { IndustryPack, Project } from '../types';

const { mockListCustomPacks, mockListProjects, mockSetSetting } = vi.hoisted(() => ({
  mockListCustomPacks: vi.fn(async (): Promise<IndustryPack[]> => []),
  mockListProjects: vi.fn(async (): Promise<Project[]> => []),
  mockSetSetting: vi.fn(async () => undefined),
}));

 // 用内存版 storage 兜底（jsdom 无 IndexedDB）。
vi.mock('../services/storage', () => ({
  storage: new Proxy(
    {},
    {
      get: (_target, prop: string) => {
        if (prop === 'listCustomPacks') return mockListCustomPacks;
        if (prop === 'listProjects') return mockListProjects;
        if (prop === 'listPackMaterials') return vi.fn(async () => []);
        if (prop === 'listIndustryOverrides') return vi.fn(async () => ({}));
        if (prop === 'getSetting') return vi.fn(async () => undefined);
        if (prop === 'setSetting') return mockSetSetting;
        if (prop === 'deleteCustomPack') return vi.fn(async () => undefined);
        return vi.fn(async () => undefined);
      },
    },
  ),
}));

const customPack: IndustryPack = {
  industryId: 'custom-test',
  name: '测试自定义行业',
  version: '1.0.0',
  depth: 'basic',
  custom: true,
  status: 'published',
  description: '用于测试删除检查',
  knowledge: { notes: [], painPoints: [], difficulties: [], policies: [], processes: [], workHabits: [], unspokenRules: [] },
  stageEnrichments: {},
  complianceChecks: [],
  painPoints: [],
  risks: [],
  aiEntryPoints: [],
};

beforeEach(async () => {
  mockListCustomPacks.mockReset().mockResolvedValue([]);
  mockListProjects.mockReset().mockResolvedValue([]);
  mockSetSetting.mockReset();
  useIndustryStore.setState({ hydrated: false, version: 0, hiddenIndustryIds: [] });
  await useIndustryStore.getState().hydrate();
});

describe('IndustryPacksPage（v1.2.0 列表化）', () => {
  it('以表格形式渲染行业行，并保留「新建行业」按钮', () => {
    render(
      <MemoryRouter>
        <IndustryPacksPage />
      </MemoryRouter>,
    );
    // 表格存在
    expect(screen.queryByRole('table')).not.toBeNull();
    // 内置行业包作为行出现
    expect(screen.queryByText('医疗')).not.toBeNull();
    expect(screen.queryByText('金融')).not.toBeNull();
    // 列表化后的「新建行业」入口（顶部，而非末尾虚线卡片）
    expect(screen.queryByText('新建行业')).not.toBeNull();
    // 关联列表头（已拆为三列）
    expect(screen.queryByText('关联模型')).not.toBeNull();
    expect(screen.queryByText('关联 SOP')).not.toBeNull();
    expect(screen.queryByText('关联模板集')).not.toBeNull();
    // 操作列：每一行都应具备「查看资料 / 管理关联 / 删除」三个入口。
    expect(screen.getAllByText('查看资料').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('管理关联').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('删除').length).toBeGreaterThanOrEqual(1);
  });

  it('自定义行业存在未结束项目时，点击删除弹出错误提示且保留行业', async () => {
    mockListCustomPacks.mockResolvedValue([customPack]);
    mockListProjects.mockResolvedValue([
      {
        projectId: 'proj-1',
        name: '活跃项目',
        industryId: 'custom-test',
        industryName: '测试自定义行业',
        status: 'in-progress',
        currentStage: 1,
        period: { start: '2026-01-01', end: '2026-12-31' },
        sensitive: false,
        paused: false,
        deleted: false,
        createdAt: '2026-01-01T00:00:00.000Z',
        client: '客户A',
        aiMode: 'cloud',
        overview: {} as Project['overview'],
        common: {} as Project['common'],
        stages: [],
        requirementVersion: 'v1',
      } satisfies Project,
    ]);

    // 先设置 mock 再 hydrate，确保自定义包被加载到内存缓存
    useIndustryStore.setState({ hydrated: false, version: 0, hiddenIndustryIds: [] });
    await useIndustryStore.getState().hydrate();

    render(
      <MemoryRouter>
        <IndustryPacksPage />
      </MemoryRouter>,
    );

    // 等待自定义行业行渲染
    await waitFor(() => expect(screen.queryByText('测试自定义行业')).not.toBeNull());

    const deleteBtn = screen.getAllByText('删除').find((el) => el.tagName === 'BUTTON');
    expect(deleteBtn).toBeTruthy();
    fireEvent.click(deleteBtn!);

    // 错误提示出现，且行业仍在列表中
    await waitFor(() => expect(screen.queryByText(/未结束项目/)).not.toBeNull());
    expect(screen.queryByText('测试自定义行业')).not.toBeNull();
  });

  it('hideIndustryId 可持久化隐藏内置行业', async () => {
    await useIndustryStore.getState().hideIndustryId('medical');
    expect(useIndustryStore.getState().hiddenIndustryIds).toContain('medical');
    expect(mockSetSetting).toHaveBeenCalledWith('hiddenIndustryIds', JSON.stringify(['medical']));
  });

  it('内置行业可删除，确认后从列表移除并持久化隐藏', async () => {
    render(
      <MemoryRouter>
        <IndustryPacksPage />
      </MemoryRouter>,
    );

    // 医疗是内置行业
    await waitFor(() => expect(screen.queryByText('医疗')).not.toBeNull());

    // 找到医疗行对应的删除按钮
    const rows = screen.getAllByRole('row');
    const medicalRow = rows.find((row) => row.textContent?.includes('医疗'));
    expect(medicalRow).toBeTruthy();
    const deleteBtn = medicalRow!.querySelectorAll('button');
    const del = Array.from(deleteBtn).find((b) => b.textContent?.includes('删除'));
    expect(del).toBeTruthy();
    fireEvent.click(del!);

    // 确认删除：在打开的 Dialog 内定位确认按钮（DialogActions 中最后一个）
    await waitFor(() => expect(screen.queryByText('删除行业')).not.toBeNull());
    const dialog = screen.getByRole('dialog');
    const buttons = dialog.querySelectorAll('button[type="button"]');
    const confirmBtn = Array.from(buttons).find((b) => b.textContent?.includes('删除'));
    expect(confirmBtn).toBeTruthy();
    fireEvent.click(confirmBtn!);

    // 医疗行从列表消失，并持久化隐藏 ID
    await waitFor(() => expect(screen.queryByText('医疗')).toBeNull());
    expect(mockSetSetting).toHaveBeenCalledWith('hiddenIndustryIds', JSON.stringify(['medical']));
  });
});
