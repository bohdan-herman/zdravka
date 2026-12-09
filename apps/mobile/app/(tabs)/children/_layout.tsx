import { Stack } from 'expo-router';

export default function ChildrenStack() {
  return (
    <Stack screenOptions={{ headerBackButtonDisplayMode: 'minimal' }}>
      <Stack.Screen name="index" options={{ title: 'Děti', headerLargeTitle: true }} />
      <Stack.Screen name="[childId]" options={{ title: '' }} />
      {/* Long forms (05 § 2): a sheet on iOS with Zrušit leading, full-screen on Android. */}
      <Stack.Screen name="edit" options={{ title: 'Dítě', presentation: 'modal' }} />
      <Stack.Screen name="plan" options={{ title: 'Lék', presentation: 'modal' }} />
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
