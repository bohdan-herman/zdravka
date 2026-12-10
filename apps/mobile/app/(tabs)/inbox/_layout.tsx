import { Stack } from 'expo-router';

export default function InboxStack() {
  return (
    <Stack screenOptions={{ headerBackButtonDisplayMode: 'minimal' }}>
      <Stack.Screen name="index" options={{ title: 'Došlé', headerLargeTitle: true }} />
      <Stack.Screen name="[submissionId]" options={{ title: '' }} />
      <Stack.Screen name="departure" options={{ title: 'Tabule odjezdu' }} />
    </Stack>
  );
}
