import type { ExpoConfig } from 'expo/config';

const config: ExpoConfig = {
  name: 'Suited Poker',
  slug: 'suited-poker',
  version: '0.1.0',
  orientation: 'default',
  userInterfaceStyle: 'dark',
  newArchEnabled: true,
  ios: {
    supportsTablet: true,
    bundleIdentifier: 'com.suitedpoker.app',
    infoPlist: {
      CADisableMinimumFrameDurationOnPhone: true,
    },
  },
  android: {
    package: 'com.suitedpoker.app',
  },
  plugins: ['expo-sqlite'],
};

export default config;
