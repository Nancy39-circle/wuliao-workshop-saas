import { defineConfig } from 'vitest/config';

// M7：vitest 只负责应用单测（src/**/*.test.ts）。
// tests/ 下的 *.spec.ts 是 Playwright 用例（视觉回归 + e2e），由 playwright.config.ts 收集，
// 二者互不越界——修复此前裸跑 `npx vitest run` 会误收集 Playwright spec 导致
// 文件级失败的问题（Playwright 的 test.describe() 在 vitest 环境不可用）。
export default defineConfig({
  test: {
    include: ['src/**/*.test.{ts,tsx}'],
  },
});
