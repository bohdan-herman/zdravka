/**
 * iOS runs only in Expo Go (ADR-0001), which contains a fixed set of native
 * modules. Every native dependency of the app must be one of them.
 *
 * The list below was checked on 2026-12-08 against React Native Directory
 * (`https://reactnative.directory/api/library?name=<pkg>` → `expoGo: true`)
 * and Expo SDK 58's bundledNativeModules.json. Add a module here only after
 * the same check.
 */
export const EXPO_GO_MODULES = new Set([
  'expo',
  'expo-constants',
  'expo-crypto',
  'expo-dev-client', // dev-build launcher; Expo Go ignores it
  'expo-linking',
  'expo-router',
  'expo-secure-store',
  'expo-sqlite',
  'expo-status-bar',
  'react-native',
  'react-native-safe-area-context',
  'react-native-screens',
]);

export type Dependency = { name: string; native: boolean; versionedBySdk: boolean };

/** Problems that would break the app in Expo Go, one message per dependency. */
export function expoGoViolations(dependencies: readonly Dependency[]): string[] {
  return dependencies.flatMap(({ name, native, versionedBySdk }) => {
    if (!native) return [];
    if (!EXPO_GO_MODULES.has(name)) return [`${name}: native module that is not part of Expo Go`];
    if (!versionedBySdk && name !== 'react-native') return [`${name}: not versioned by the Expo SDK`];
    return [];
  });
}
