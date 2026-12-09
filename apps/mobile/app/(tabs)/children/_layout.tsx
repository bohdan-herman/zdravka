import { Stack } from 'expo-router';

export default function ChildrenStack() {
  return (
    <Stack screenOptions={{ headerBackButtonDisplayMode: 'minimal' }}>
      <Stack.Screen name="index" options={{ title: 'Děti', headerLargeTitle: true }} />
      <Stack.Screen name="[childId]" options={{ title: '' }} />
      <Stack.Screen name="edit" options={{ title: 'Dítě' }} />
      <Stack.Screen name="plan" options={{ title: 'Lék' }} />
      <Stack.Screen name="capture" options={{ title: 'Vyfotit dokument', presentation: 'fullScreenModal' }} />
      <Stack.Screen name="document" options={{ title: 'Dokument' }} />
      <Stack.Screen
        name="link"
        options={{
          title: 'Odkaz pro rodiče',
          presentation: 'formSheet',
          sheetGrabberVisible: true,
          sheetAllowedDetents: [0.6, 1],
        }}
      />
    </Stack>
  );
}
