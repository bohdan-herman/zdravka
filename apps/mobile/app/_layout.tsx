import { useFonts } from 'expo-font';
import { Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { AppShell } from '../src/app-shell/AppShell';
import { VibrationSettingSync } from '../src/features/camp/vibration-setting';
import { registerBackgroundRefresh } from '../src/notifications/background';
import { ReminderProvider } from '../src/notifications/ReminderProvider';
import { SyncProvider } from '../src/sync/SyncProvider';
import { ToastProvider } from '../src/ui/Toast';
import { FONT_ASSETS } from '../src/ui/fonts';
import { navigationTheme } from '../src/ui/navigation-theme';
import { UiThemeProvider, useUiTheme } from '../src/ui/theme';

// The splash stays until the fonts have loaded or failed (then the system font is used).
void SplashScreen.preventAutoHideAsync();
// Android build only: extends reminders and syncs in the background (ADR-0009).
registerBackgroundRefresh();

function Navigator() {
  const { scheme, colors, fontsLoaded } = useUiTheme();
  return (
    <ThemeProvider value={navigationTheme(scheme, colors, fontsLoaded)}>
      {/* Dark icons on the light canvas, light icons on the dark canvas. */}
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <AppShell>
        <SyncProvider>
          <ReminderProvider>
            <ToastProvider>
              <VibrationSettingSync />
              <Stack screenOptions={{ headerBackButtonDisplayMode: 'minimal' }}>
                <Stack.Screen name="index" options={{ headerShown: false }} />
                <Stack.Screen name="welcome" options={{ headerShown: false }} />
                <Stack.Screen name="create-camp" options={{ title: 'Založit tábor' }} />
                <Stack.Screen name="join" options={{ title: 'Připojit se k táboru' }} />
                <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
                <Stack.Screen name="removed" options={{ headerShown: false }} />
                <Stack.Screen name="reminders-primer" options={{ title: '', presentation: 'modal' }} />
                <Stack.Screen name="compose" options={{ headerShown: false, presentation: 'modal' }} />
                <Stack.Screen
                  name="sync"
                  options={{
                    title: 'Synchronizace',
                    presentation: 'formSheet',
                    sheetGrabberVisible: true,
                    sheetAllowedDetents: [0.6, 1],
                  }}
                />
              </Stack>
            </ToastProvider>
          </ReminderProvider>
        </SyncProvider>
      </AppShell>
    </ThemeProvider>
  );
}

export default function RootLayout() {
  const [loaded, error] = useFonts(FONT_ASSETS);
  const settled = loaded || error !== null;
  useEffect(() => {
    if (settled) void SplashScreen.hideAsync();
  }, [settled]);
  if (!settled) return null;
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <UiThemeProvider fontsLoaded={loaded}>
        <Navigator />
      </UiThemeProvider>
    </GestureHandlerRootView>
  );
}
