// ============================================================================
// TemplateManagerPage 组件测试（方案 3：左侧树 + 右侧详情面板）
// 断言：
//   1) 左侧存在可展开模板集树，且 17 个内置模板名称全部出现；
//   2) 点击模板后，右侧详情面板展示该模板名称与操作按钮；
//   3) 不再使用表格（Table）展示模板列表；
//   4) 删除模板集前检查未结束项目。
// 仅校验结构，不过度 mock；用内存版 storage 兜底 jsdom 无 IndexedDB。
// ============================================================================

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { TemplateManagerPage } from '../pages/Settings/TemplateManagerPage';
import { TEMPLATES } from '../data/templates';
import { useTemplateSetStore } from '../store/useTemplateSetStore';
import type { Project, TemplateSet } from '../types';

const { mockListTemplateSets, mockListProjects } = vi.hoisted(() => ({
  mockListTemplateSets: vi.fn(async (): Promise<TemplateSet[]> => []),
  mockListProjects: vi.fn(async (): Promise<Project[]> => []),
}));

// 内存版 storage 兜底（jsdom 无 IndexedDB）。listTemplateSets / listUserTemplates
// 必须返回数组，否则渲染时崩溃。
vi.mock('../services/storage', () => {
  const noop = (): Promise<undefined> => Promise.resolve(undefined);
  const storage = new Proxy(
    {
      listUserTemplates: (): Promise<unknown[]> => Promise.resolve([]),
      listTemplateSets: (): Promise<TemplateSet[]> => mockListTemplateSets(),
      getTemplateSet: (): Promise<undefined> => Promise.resolve(undefined),
      ensureSeedTemplateSet: noop,
      listProjects: (): Promise<Project[]> => mockListProjects(),
    },
    {
      get(target, prop: string): unknown {
        if (prop in target) return (target as Record<string, unknown>)[prop];
        return noop;
      },
    },
  );
  return { storage };
});

const customSet: TemplateSet = {
  id: 'tplset-custom-1',
  name: '测试模板集',
  templateIds: ['tpl-01'],
  industryIds: [],
};

beforeEach(() => {
  mockListTemplateSets.mockReset().mockResolvedValue([]);
  mockListProjects.mockReset().mockResolvedValue([]);
  useTemplateSetStore.setState({ templateSets: [], loaded: false });
});

describe('TemplateManagerPage（左侧树 + 右侧详情）', () => {
  it('以树结构渲染模板集，且 17 个内置模板名称全部出现', () => {
    const { container } = render(
      <MemoryRouter>
        <TemplateManagerPage />
      </MemoryRouter>,
    );

    // 1) 不再渲染任何 MUI Table
    expect(screen.queryByRole('table')).toBeNull();

    // 2) 17 个内置模板名称全部出现在树中
    expect(TEMPLATES.length).toBe(17);
    TEMPLATES.forEach((t) => {
      expect(screen.queryByText(t.name)).not.toBeNull();
    });

    // 3) 左侧存在「全部模板」节点
    expect(screen.getByText('全部模板')).not.toBeNull();
  });

  it('点击模板后，右侧详情面板展示模板名称与操作按钮', () => {
    render(
      <MemoryRouter>
        <TemplateManagerPage />
      </MemoryRouter>,
    );

    const firstTemplate = TEMPLATES[0];
    const templateNode = screen.getByText(firstTemplate.name);
    fireEvent.click(templateNode);

    // 右侧详情面板应出现该模板名称（树节点 + 详情标题至少 2 处）
    expect(screen.getAllByText(firstTemplate.name).length).toBeGreaterThanOrEqual(2);

    // 操作按钮应存在
    expect(screen.getByText('可视化编辑')).not.toBeNull();
    expect(screen.getByText('docx 替换')).not.toBeNull();
  });

  it('删除模板集时若存在未结束项目，弹出错误提示且保留模板集', async () => {
    mockListTemplateSets.mockResolvedValue([customSet]);
    mockListProjects.mockResolvedValue([
      {
        projectId: 'proj-1',
        name: '活跃项目',
        industryId: 'general',
        industryName: '通用',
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
        boundTemplateSetId: 'tplset-custom-1',
      } satisfies Project,
    ]);

    render(
      <MemoryRouter>
        <TemplateManagerPage />
      </MemoryRouter>,
    );

    // 等待自定义模板集渲染
    await waitFor(() => expect(screen.queryByText('测试模板集')).not.toBeNull());

    // 展开模板集节点（点击名称或展开图标均可）
    fireEvent.click(screen.getByText('测试模板集'));

    // 点击删除图标（图标按钮没有文案，用 aria-label 或选择器）
    const deleteBtn = screen.getByLabelText('删除模板集');
    fireEvent.click(deleteBtn);

    // 确认对话框出现，点击确认删除
    await waitFor(() => expect(screen.queryByText('删除模板集')).not.toBeNull());
    const confirmDeleteBtn = screen.getAllByText('删除').find((el) => el.tagName === 'BUTTON');
    expect(confirmDeleteBtn).toBeTruthy();
    fireEvent.click(confirmDeleteBtn!);

    // 错误提示出现，且模板集仍在列表中
    await waitFor(() => expect(screen.queryByText(/未结束项目/)).not.toBeNull());
    expect(screen.queryByText('测试模板集')).not.toBeNull();
  });
});
