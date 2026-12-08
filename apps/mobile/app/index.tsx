import { Stack } from 'expo-router';
import { DiagnosticsScreen } from '../src/features/diagnostics/DiagnosticsScreen';

export default function Index() {
  return (
    <>
      <Stack.Screen options={{ title: 'Diagnostika' }} />
      <DiagnosticsScreen />
    </>
  );
}
