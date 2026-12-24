import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: [
      'node_modules/**',
      'dist/**',
      'build/**',
      '.expo/**',
      'video-template/**',
      'src/test/mocks/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['src/engine/**/*.ts', 'src/ai/**/*.ts', 'src/economy/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                'react',
                'react/*',
                'react-native',
                'react-native/*',
                'expo',
                'expo-*',
                'expo/*',
                'zustand',
                'zustand/*',
                'expo-sqlite',
                'react-native-mmkv',
              ],
              message:
                'src/engine, src/ai, and src/economy must remain pure TypeScript with zero UI, React Native, Expo, or storage dependencies.',
            },
          ],
        },
      ],
    },
  },
  {
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
    },
  },
);
