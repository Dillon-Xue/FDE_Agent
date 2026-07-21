// ============================================================================
// IndustryPacksPage 组件测试（v1.2.0，修改点 3）
// 1) 行业列表渲染为表格（一行一个行业），不再是拥挤的卡片网格；
// 2) 顶部保留「新建行业」按钮（不再放在末尾虚线卡片）；
// 3) 表头含「关联模型 · SOP · 模板集」列。
// ============================================================================

import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { IndustryPacksPage } from '../pages/IndustryPacksPage';

// 用内存版 storage 兜底（jsdom 无 IndexedDB）。
vi.mock('../services/storage', () => ({
  storage: new Proxy({}, { get: () => vi.fn(async () => undefined) }),
}));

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
    // 关联列表头
    expect(screen.queryByText('关联模型 · SOP · 模板集')).not.toBeNull();
    // 操作列：表头无此文案，但每一行数据都有「查看资料 / 管理关联」按钮，
    // 多行即多匹配，用 getAllByText 表达「表格确实渲染了这些操作入口」。
    expect(screen.getAllByText('查看资料').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('管理关联').length).toBeGreaterThanOrEqual(1);
  });
});
