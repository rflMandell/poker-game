import path from 'node:path';
import { defineConfig } from 'vitest/config';

const rootDir = __dirname;

export default defineConfig({
  resolve: {
    alias: {
      '@engine': path.resolve(rootDir, 'src/engine'),
      '@theme': path.resolve(rootDir, 'src/theme'),
      '@ai': path.resolve(rootDir, 'src/ai'),
      '@storage': path.resolve(rootDir, 'src/storage'),
      '@stores': path.resolve(rootDir, 'src/stores'),
      '@economy': path.resolve(rootDir, 'src/economy'),
      '@components': path.resolve(rootDir, 'src/components'),
      '@screens': path.resolve(rootDir, 'src/screens'),
      '@app': path.resolve(rootDir, 'src/app'),
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
  },
});
