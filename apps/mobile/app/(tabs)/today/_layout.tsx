import { Stack } from 'expo-router';

export default function TodayStack() {
  return (
    <Stack screenOptions={{ headerBackButtonDisplayMode: 'minimal' }}>
      <Stack.Screen name="index" options={{ title: 'Dnes', headerLargeTitle: true }} />
      <Stack.Screen
        name="dose"
        options={{
          title: 'Podání',
          presentation: 'formSheet',
          sheetGrabberVisible: true,
          sheetAllowedDetents: [0.6, 1],
        }}
      />
      <Stack.Screen
        name="check"
        options={{
          title: 'Kontrola klíštěte',
          presentation: 'formSheet',
          sheetGrabberVisible: true,
          sheetAllowedDetents: [1],
        }}
      />
      <Stack.Screen
        name="resolve"
        options={{
          title: 'Možná dvojitá dávka',
          presentation: 'formSheet',
          sheetGrabberVisible: true,
          sheetAllowedDetents: [1],
        }}
      />
    </Stack>
  );
}
