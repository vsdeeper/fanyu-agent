import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';
import eslintConfigPrettier from 'eslint-config-prettier';

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  eslintConfigPrettier,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    '.next/**',
    'out/**',
    'build/**',
    'next-env.d.ts',
    'knowledge-engine/**',
    'coverage/**',
  ]),
  // 动态外链 / blob 图：next/image 不适用，关闭 no-img-element
  {
    files: [
      '**/SourceFavicon/SourceFavicon.tsx',
      '**/PhoneConcatPreview/PhoneConcatPreview.tsx',
      '**/PreviewPanel/PreviewPanel.tsx',
    ],
    rules: {
      '@next/next/no-img-element': 'off',
    },
  },
]);

export default eslintConfig;
