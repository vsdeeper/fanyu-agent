import { defineConfig } from 'vitest/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      '@': path.resolve(root, 'src'),
    },
  },
  test: {
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      exclude: [
        '**/*.test.*',
        '**/types.ts',
        '**/index.ts',
        '**/page.tsx',
        '**/layout.tsx',
        '**/route.ts',
        'src/lib/db/schema.ts',
      ],
      reporter: ['text', 'html', 'json-summary'],
      // 门槛略低于当前实测，避免 CI 因单行波动失败。
      // _shared 已达到计划目标（lines/functions 80、branches 70）。
      // lib / _server / 组件 / 全局离计划目标（80 / 80 / 60 / 70）还有距离，先卡住现有水位。
      thresholds: {
        lines: 44,
        'src/lib/**': {
          lines: 67,
          functions: 68,
          branches: 60,
        },
        'src/app/api/**/_server/**': {
          lines: 55,
          functions: 61,
          branches: 54,
        },
        'src/app/api/**/_shared/**': {
          lines: 80,
          functions: 80,
          branches: 70,
        },
        'src/app/**/_components/**': {
          lines: 29,
        },
        'src/components/**': {
          lines: 55,
        },
      },
    },
    projects: [
      {
        extends: true,
        test: {
          name: 'node',
          environment: 'node',
          include: ['src/**/*.test.ts', 'scripts/**/*.test.mjs'],
        },
      },
      {
        extends: true,
        test: {
          name: 'dom',
          environment: 'jsdom',
          include: ['src/**/*.test.tsx'],
          setupFiles: [path.resolve(root, 'test/setup-dom.ts')],
        },
      },
    ],
  },
});
