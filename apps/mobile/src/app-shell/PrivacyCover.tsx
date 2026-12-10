import { BlurView } from 'expo-blur';
import { useEffect, useState } from 'react';
import { AppState, Platform, StyleSheet, View } from 'react-native';
import { useColors } from '../ui/theme';
import { Wordmark } from './LockScreen';

/**
 * T-03: when the app leaves the foreground, a cover with the wordmark (blur
 * behind it on iOS) replaces the screen, so the app switcher's snapshot shows
 * no health data. Android screens with documents also set FLAG_SECURE (M6).
 */
export function PrivacyCover() {
  const colors = useColors();
  const [covered, setCovered] = useState(AppState.currentState !== 'active');
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (next) => setCovered(next !== 'active'));
    return () => subscription.remove();
  }, []);
  if (!covered) return null;
  return (
    <View
      style={StyleSheet.absoluteFill}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {/* Full blur on iOS, the opaque canvas elsewhere: nothing behind it stays legible. */}
      {Platform.OS === 'ios' ? <BlurView intensity={100} style={StyleSheet.absoluteFill} /> : null}
      <View
        style={[
          StyleSheet.absoluteFill,
          {
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: Platform.OS === 'ios' ? 'transparent' : colors.bgCanvas,
          },
        ]}
      >
        <Wordmark />
      </View>
    </View>
  );
}
