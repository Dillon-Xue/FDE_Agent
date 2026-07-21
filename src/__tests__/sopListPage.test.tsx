// ============================================================================
// SopListPage 组件测试（v1.2.0，修改点 1b / 1c）
// 1) 渲染为表格（一行一个完整 SOP 文档），不再是卡片网格；
// 2) 默认种子 2 条完整文档（sop-med / sop-gen）均出现；
// 3) 不渲染任何「来源」标签（种子 / import / seed 字样均不出现）。
// ============================================================================

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { SopListPage } from '../pages/Sop/SopListPage';
import { useSopStore } from '../store/useSopStore';
import { buildSeedSops } from '../data/seedSop';

// 用内存版 storage 兜底（jsdom 无 IndexedDB），避免真实 Dexie 调用。
vi.mock('../services/storage', () => ({
  storage: new Proxy({}, { get: () => vi.fn(async () => undefined) }),
}));

beforeEach(() => {
  // 直接灌入 2 条完整文档种子，跳过 hydrate（loaded=true 时列表页不触发存储读取）。
  useSopStore.setState({ sops: buildSeedSops(), categories: [], loaded: true });
});

describe('SopListPage（v1.2.0 列表化 + 隐藏来源）', () => {
  it('以表格形式渲染 2 条完整文档（非卡片网格）', () => {
    render(
      <MemoryRouter>
        <SopListPage />
      </MemoryRouter>,
    );
    // 表格存在
    expect(screen.queryByRole('table')).not.toBeNull();
    // 两条种子文档标题均出现
    expect(screen.queryByText('FDE工程师工作SOP（医疗行业示例版）')).not.toBeNull();
    expect(screen.queryByText('FDE工程师工作SOP（通用版）')).not.toBeNull();
    // 表头列
    expect(screen.queryByText('关联行业')).not.toBeNull();
    expect(screen.queryByText('操作')).not.toBeNull();
  });

  it('不渲染任何来源标签（种子 / import / seed 字样均不出现）', () => {
    render(
      <MemoryRouter>
        <SopListPage />
      </MemoryRouter>,
    );
    expect(screen.queryByText('种子')).toBeNull();
    expect(screen.queryByText('import')).toBeNull();
    // 列表不渲染 tags（种子 docs 含 'seed' 标签，列表行不应出现）
    expect(screen.queryByText('seed')).toBeNull();
  });

  it('空列表时显示引导文案而非报错', () => {
    useSopStore.setState({ sops: [], categories: [], loaded: true });
    render(
      <MemoryRouter>
        <SopListPage />
      </MemoryRouter>,
    );
    expect(screen.queryByText('暂无 SOP，点击「新建 SOP」或「导入」开始。')).not.toBeNull();
  });
});
