// ============================================================================
// TemplateManagerPage 组件测试（UI 改造：卡片网格 → 表格列表）
// 断言：
//   1) 页面以 MUI Table 渲染模板列表（不再使用 Card 网格）；
//   2) 表头含「模板名称 / 编号 / 格式 / 阶段 / 状态 / 操作」列；
//   3) 内置 17 个模板名称全部出现在文档中。
// 仅校验结构，不过度 mock；用内存版 storage 兜底 jsdom 无 IndexedDB。
// ============================================================================

import { describe, it, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { TemplateManagerPage } from '../pages/Settings/TemplateManagerPage';
import { TEMPLATES } from '../data/templates';

// 内存版 storage 兜底（jsdom 无 IndexedDB）。listTemplateSets / listUserTemplates
// 必须返回数组，否则 TemplateSetTree / memberSet 计算会在渲染时崩溃。
vi.mock('../services/storage', () => {
  const noop = (): Promise<undefined> => Promise.resolve(undefined);
  const storage = new Proxy(
    {
      listUserTemplates: (): Promise<unknown[]> => Promise.resolve([]),
      listTemplateSets: (): Promise<unknown[]> => Promise.resolve([]),
      getTemplateSet: (): Promise<undefined> => Promise.resolve(undefined),
      ensureSeedTemplateSet: noop,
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

describe('TemplateManagerPage（卡片网格 → 表格列表）', () => {
  it('以表格形式渲染模板列表，不再使用卡片，且 17 个模板全部出现', () => {
    const { container } = render(
      <MemoryRouter>
        <TemplateManagerPage />
      </MemoryRouter>,
    );

    // 1) 表格存在
    expect(screen.queryByRole('table')).not.toBeNull();

    // 2) 不再渲染任何 MUI Card
    expect(container.querySelectorAll('.MuiCard-root').length).toBe(0);

    // 3) 17 个内置模板名称全部出现
    expect(TEMPLATES.length).toBe(17);
    TEMPLATES.forEach((t) => {
      expect(screen.queryByText(t.name)).not.toBeNull();
    });
  });

  it('表头包含「模板名称 / 编号 / 格式 / 阶段 / 状态 / 操作」列', () => {
    render(
      <MemoryRouter>
        <TemplateManagerPage />
      </MemoryRouter>,
    );
    const table = screen.getByRole('table');
    const headerTexts = within(table)
      .getAllByRole('columnheader')
      .map((cell) => cell.textContent);
    expect(headerTexts).toContain('模板名称');
    expect(headerTexts).toContain('编号');
    expect(headerTexts).toContain('格式');
    expect(headerTexts).toContain('阶段');
    expect(headerTexts).toContain('状态');
    expect(headerTexts).toContain('操作');
  });
});
