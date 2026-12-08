import type { ExpoConfig } from 'expo/config';

/**
 * iOS runs only in Expo Go (ADR-0001), where config plugins have no effect;
 * they apply to the Android builds from EAS. The code detects at runtime what
 * the binary provides (ADR-0012).
 */
const config: ExpoConfig = {
  name: 'Zdravka',
  slug: 'zdravka',
  owner: 'hermanbohdan50',
  scheme: 'zdravka',
  version: '0.1.0',
  orientation: 'portrait',
  userInterfaceStyle: 'automatic',
  ios: {
    bundleIdentifier: 'io.github.bohdanherman.zdravka',
    supportsTablet: true,
  },
  android: {
    package: 'io.github.bohdanherman.zdravka',
    // Health data must not leave the device through Android backups (T-05).
    allowBackup: false,
  },
  plugins: ['expo-router', ['expo-sqlite', { useSQLCipher: true }]],
  extra: {
    // EAS project (Android builds); not a secret.
    eas: { projectId: '1f342a2b-5dcd-48a2-a7d9-379f9a1b782b' },
  },
};

export default config;
