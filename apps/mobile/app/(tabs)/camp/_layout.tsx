import { Stack } from 'expo-router';
import { SyncPill } from '../../../src/sync/SyncPill';

export default function CampStack() {
  return (
    <Stack screenOptions={{ headerBackButtonDisplayMode: 'minimal' }}>
      <Stack.Screen
        name="index"
        options={{ title: 'Tábor', headerLargeTitle: true, headerRight: () => <SyncPill /> }}
      />
      <Stack.Screen name="team" options={{ title: 'Tým' }} />
      <Stack.Screen
        name="invite"
        options={{
          title: 'Pozvat do týmu',
          presentation: 'formSheet',
          sheetGrabberVisible: true,
          sheetAllowedDetents: [1],
        }}
      />
      <Stack.Screen name="diagnostics" options={{ title: 'Diagnostika' }} />
      <Stack.Screen name="reports" options={{ title: 'Zprávy pro rodiče' }} />
    </Stack>
  );
}
