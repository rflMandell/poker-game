import path from 'node:path';
import { defineConfig } from 'vitest/config';

const rootDir = __dirname;

const vitestNativeMocks: Record<string, string> = process.env.VITEST
  ? {
      'react-native': path.resolve(rootDir, 'src/test/mocks/react-native.ts'),
      'react-native-reanimated': path.resolve(rootDir, 'src/test/mocks/react-native-reanimated.ts'),
      'react-native-gesture-handler': path.resolve(
        rootDir,
        'src/test/mocks/react-native-gesture-handler.ts',
      ),
      'react-native-safe-area-context': path.resolve(
        rootDir,
        'src/test/mocks/react-native-safe-area-context.ts',
      ),
      'react-native-svg': path.resolve(rootDir, 'src/test/mocks/react-native-svg.ts'),
      'expo-haptics': path.resolve(rootDir, 'src/test/mocks/expo-haptics.ts'),
      'expo-av': path.resolve(rootDir, 'src/test/mocks/expo-av.ts'),
      'expo-sqlite': path.resolve(rootDir, 'src/test/mocks/expo-sqlite.ts'),
      'expo-crypto': path.resolve(rootDir, 'src/test/mocks/expo-crypto.ts'),
      'react-native-mmkv': path.resolve(rootDir, 'src/test/mocks/react-native-mmkv.ts'),
    }
  : {};

export default defineConfig({
  resolve: {
    alias: {
      '@engine': path.resolve(rootDir, 'src/engine'),
      '@theme': path.resolve(rootDir, 'src/theme'),
      '@ai': path.resolve(rootDir, 'src/ai'),
      '@storage': path.resolve(rootDir, 'src/storage'),
      '@services': path.resolve(rootDir, 'src/services'),
      '@stores': path.resolve(rootDir, 'src/stores'),
      '@economy': path.resolve(rootDir, 'src/economy'),
      '@components': path.resolve(rootDir, 'src/components'),
      '@screens': path.resolve(rootDir, 'src/screens'),
      '@app': path.resolve(rootDir, 'src/app'),
      ...vitestNativeMocks,
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
  },
});
