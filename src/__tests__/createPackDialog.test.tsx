// ============================================================================
// CreatePackDialog 组件测试（v1.2.0，修改点 2）
// 1) 含 3 个关联下拉：关联 AI 模型 / 关联 SOP / 关联模板集；
// 2) 填好名称 + ID 后点击「创建」，创建成功后调用 industryAssocService.setAssoc
//    （空选择 → 三外键均传 null，即「不关联」），并触发 onCreated。
// 通过 mock 对应 store / 关联服务，验证关联双写入口不被绕开。
// ============================================================================

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { CreatePackDialog } from '../pages/IndustryPacksPage';
import { useAiModelStore } from '../store/useAiModelStore';
import { useSopStore } from '../store/useSopStore';
import { useTemplateSetStore } from '../store/useTemplateSetStore';

// storage 兜底（jsdom 无 IndexedDB）
vi.mock('../services/storage', () => ({
  storage: new Proxy({}, { get: () => vi.fn(async () => undefined) }),
}));

// 单写者双写入口：mock setAssoc，验证创建后确实被调用
vi.mock('../services/industryAssocService', () => ({
  getAssoc: vi.fn(() => ({}) as Record<string, string | undefined>),
  getIndustriesBySop: vi.fn(() => []),
  getIndustriesByModel: vi.fn(() => []),
  getIndustriesByTemplateSet: vi.fn(() => []),
  setAssoc: vi.fn(async () => ({}) as Record<string, string | undefined>),
  clearAssoc: vi.fn(async () => undefined),
  diffWithBound: vi.fn(() => ({ changed: false, fields: [] })),
}));

import { setAssoc } from '../services/industryAssocService';

beforeEach(() => {
  // 灌入三个下拉的可选项，并标记已 hydrate（跳过弹窗内的 hydrate 副作用）
  useAiModelStore.setState({
    aiModels: [{ id: 'm1', name: '模型A', industryIds: [] }],
    loaded: true,
  });
  useSopStore.setState({
    sops: [
      {
        id: 's1',
        title: 'SOP甲',
        content: '# x',
        tags: [],
        status: 'published',
        favorite: false,
        industryIds: [],
        source: 'seed',
        version: 1,
        createdAt: '',
        updatedAt: '',
      },
    ],
    loaded: true,
  });
  useTemplateSetStore.setState({
    templateSets: [{ id: 't1', name: '模板集A', industryIds: [] }],
    loaded: true,
  });
});

describe('CreatePackDialog（v1.2.0 关联下拉）', () => {
  it('渲染 3 个关联下拉（模型 / SOP / 模板集）', () => {
    render(
      <MemoryRouter>
        <CreatePackDialog open onClose={() => {}} onCreated={() => {}} />
      </MemoryRouter>,
    );
    // MUI Select 会同时渲染显式 InputLabel 与 label 属性生成的占位标签，
    // 同一文案会出现两次，故用 getAllByText 表达「页面确实渲染了该下拉」。
    expect(screen.getAllByText('关联 AI 模型').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('关联 SOP').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('关联模板集').length).toBeGreaterThanOrEqual(1);
  });

  it('填好名称与 ID 后创建，调用 setAssoc（默认不关联 → 三外键均为 null）', async () => {
    const onCreated = vi.fn();
    render(
      <MemoryRouter>
        <CreatePackDialog open onClose={() => {}} onCreated={onCreated} />
      </MemoryRouter>,
    );

    // 源码 label 为「行业名称」「行业 ID / 英文名」，但 MUI required 会在 label 后追加
    // 视觉星号「 *」，导致精确匹配失败；用 exact:false 放宽匹配（不改源码文案）。
    fireEvent.change(screen.getByLabelText('行业名称', { exact: false }), { target: { value: '测试行业' } });
    fireEvent.change(screen.getByLabelText('行业 ID / 英文名', { exact: false }), { target: { value: 'testind' } });
    fireEvent.click(screen.getByText('创建'));

    await waitFor(() => expect(setAssoc).toHaveBeenCalledTimes(1));
    expect(setAssoc).toHaveBeenCalledWith('testind', {
      modelId: null,
      sopId: null,
      templateSetId: null,
    });
    expect(onCreated).toHaveBeenCalledTimes(1);
  });
});
