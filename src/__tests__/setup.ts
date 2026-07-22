// 测试环境初始化（jsdom 兜底 polyfill，避免 MUI / React 渲染时报错）
import { afterEach } from 'vitest';
import { cleanup } from '@testing-library/react';

// jsdom 默认未实现 matchMedia（MUI 部分组件依赖）
if (!window.matchMedia) {
  window.matchMedia = (query: string) =>
    ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }) as unknown as MediaQueryList;
}

// jsdom 默认未实现 ResizeObserver（部分 MUI 组件依赖）
if (!('ResizeObserver' in globalThis)) {
  (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}

// 每个测试后清理 DOM，避免组件间互相污染
afterEach(() => {
  cleanup();
});
