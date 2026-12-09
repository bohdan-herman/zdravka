import { Stack } from 'expo-router';

export default function ChildrenStack() {
  return (
    <Stack screenOptions={{ headerBackButtonDisplayMode: 'minimal' }}>
      <Stack.Screen name="index" options={{ title: 'Děti', headerLargeTitle: true }} />
      <Stack.Screen name="[childId]" options={{ title: '' }} />
      <Stack.Screen name="edit" options={{ title: 'Dítě' }} />
      <Stack.Screen name="plan" options={{ title: 'Lék' }} />
    </Stack>
  );
}
