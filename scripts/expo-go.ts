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
  '@react-native-community/datetimepicker',
  '@shopify/flash-list',
  'expo',
  'expo-blur',
  'expo-camera',
  'expo-constants',
  'expo-crypto',
  'expo-dev-client', // dev-build launcher; Expo Go ignores it
  'expo-device',
  'expo-file-system', // checked 2026-12-09 (expoGo: true); also a dependency of the expo package
  'expo-font',
  'expo-haptics',
  'expo-image',
  'expo-image-manipulator',
  'expo-linking',
  'expo-local-authentication',
  'expo-network',
  'expo-notifications', // local notifications only in Expo Go; remote push needs the Android build
  'expo-router',
  'expo-screen-capture',
  'expo-secure-store',
  'expo-splash-screen',
  'expo-sqlite',
  'expo-status-bar',
  'expo-symbols', // native tab icons: SF Symbols on iOS, Material Symbols on Android
  'expo-task-manager',
  'react-native',
  'react-native-gesture-handler',
  'react-native-reanimated',
  'react-native-safe-area-context',
  'react-native-screens',
  'react-native-svg',
  'react-native-worklets',
]);

/**
 * Native modules that only the Android build contains (ADR-0001, ADR-0009:
 * the background reminder window is "Android build only"). The app reaches
 * them through one module that checks `isRunningInExpoGo()` before a lazy
 * `require`, so Expo Go never loads them.
 */
export const BUILD_ONLY_MODULES = new Set(['expo-background-task']);

export type Dependency = { name: string; native: boolean; versionedBySdk: boolean };

/** Problems that would break the app in Expo Go, one message per dependency. */
export function expoGoViolations(dependencies: readonly Dependency[]): string[] {
  return dependencies.flatMap(({ name, native, versionedBySdk }) => {
    if (!native) return [];
    if (!EXPO_GO_MODULES.has(name) && !BUILD_ONLY_MODULES.has(name)) {
      return [`${name}: native module that is not part of Expo Go`];
    }
    if (!versionedBySdk && name !== 'react-native') return [`${name}: not versioned by the Expo SDK`];
    return [];
  });
}
