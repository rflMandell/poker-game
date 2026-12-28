import type { ExpoConfig } from 'expo/config';

const config: ExpoConfig = {
  name: 'Suited Poker',
  slug: 'suited-poker',
  version: '1.0.0',
  orientation: 'default',
  userInterfaceStyle: 'dark',
  newArchEnabled: true,
  ios: {
    supportsTablet: true,
    bundleIdentifier: 'com.suitedpoker.app',
    infoPlist: {
      CADisableMinimumFrameDurationOnPhone: true,
    },
    entitlements: {
      'com.apple.developer.game-center': true,
      'com.apple.developer.ubiquity-kvstore-identifier': '$(TeamIdentifierPrefix)com.suitedpoker.app',
    },
    privacyManifests: {
      NSPrivacyTracking: false,
      NSPrivacyTrackingDomains: [],
      NSPrivacyCollectedDataTypes: [],
      NSPrivacyAccessedAPITypes: [
        {
          NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryUserDefaults',
          NSPrivacyAccessedAPITypeReasons: ['CA92.1'],
        },
        {
          NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryFileTimestamp',
          NSPrivacyAccessedAPITypeReasons: ['C617.1'],
        },
      ],
    },
  },
  android: {
    package: 'com.suitedpoker.app',
  },
  plugins: ['expo-sqlite'],
};

export default config;
