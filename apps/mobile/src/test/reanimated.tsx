import { useState } from 'react';
import { View } from 'react-native';

/**
 * The slice of Reanimated the app uses, for Jest: shared values are plain
 * objects and animations land at once. Reanimated 4's own mock pulls in
 * react-native-web, which this app does not ship.
 */
type Shared<T> = { value: T; get: () => T; set: (next: T) => void };

export function useSharedValue<T>(initial: T): Shared<T> {
  const [shared] = useState(() => {
    const value: Shared<T> = {
      value: initial,
      get: () => value.value,
      set: (next) => {
        value.value = next;
      },
    };
    return value;
  });
  return shared;
}

export function cancelAnimation(): void {}

/** Layout animation builders: every modifier returns the builder. */
type Layout = { duration: () => Layout; reduceMotion: () => Layout };
const layout: Layout = { duration: () => layout, reduceMotion: () => layout };
export const FadeIn = layout;
export const FadeOut = layout;
export const SlideInDown = layout;
export const ReduceMotion = { Never: 'never', Always: 'always', System: 'system' } as const;
export const Easing = { linear: (t: number) => t };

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
