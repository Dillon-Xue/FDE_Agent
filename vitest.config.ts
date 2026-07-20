// Vitest 配置（独立于 vite.config.ts，避免影响生产构建）
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    globals: false,
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx', 'src/__tests__/**/*.{test,spec}.{ts,tsx}'],
    setupFiles: ['./src/__tests__/setup.ts'],
    css: false,
    clearMocks: true,
    // Windows 下默认 threads 池偶发 tinypool worker 崩溃；改用单 fork 池提升稳定性。
    pool: 'forks',
    poolOptions: { forks: { singleFork: true } },
  },
});
