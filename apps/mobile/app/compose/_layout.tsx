import { Stack } from 'expo-router';

/** *Zapsat* (A4): kind → child → form, presented over the tabs as one modal stack. */
export default function ComposeStack() {
  return (
    <Stack screenOptions={{ headerBackButtonDisplayMode: 'minimal' }}>
      <Stack.Screen name="index" options={{ title: 'Zapsat' }} />
      <Stack.Screen name="child" options={{ title: 'Dítě' }} />
      <Stack.Screen name="entry" />
      <Stack.Screen name="tick" options={{ title: 'Klíště' }} />
    </Stack>
  );
}
