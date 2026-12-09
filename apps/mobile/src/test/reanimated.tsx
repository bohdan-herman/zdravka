import { useState } from 'react';
import { View } from 'react-native';

/**
 * The slice of Reanimated the app uses, for Jest: shared values are plain
 * objects and animations land at once. Reanimated 4's own mock pulls in
 * react-native-web, which this app does not ship.
 */
export function useSharedValue<T>(initial: T): { value: T } {
  const [shared] = useState(() => ({ value: initial }));
  return shared;
}

export function useAnimatedStyle<S extends object>(updater: () => S): S {
  return updater();
}

export function useReducedMotion(): boolean {
  return false;
}

export function withSpring<T>(toValue: T): T {
  return toValue;
}

export function withTiming<T>(toValue: T): T {
  return toValue;
}

export default { View };
