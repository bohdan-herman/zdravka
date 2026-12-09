import { isRunningInExpoGo } from 'expo';
import { useEffect, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { sweepCaptureCache } from '../features/documents/capture-cache';
import { DatabaseProvider, useOpenDatabase } from '../local-db/database-context';
import { useColors } from '../ui/theme';
import { LockScreen, NoPasscodeScreen } from './LockScreen';
import { PrivacyCover } from './PrivacyCover';
import { BlockingScreen, StorageGate } from './StorageGate';
import { useAppLock } from './useAppLock';

/**
 * Everything that must hold before any screen shows health data (ADR-0012):
 * the database opened in a supported mode (A17), the device lock (A16) and
 * the privacy cover. The lock is drawn over the navigator, so unlocking after
 * five minutes in the background returns to the same screen.
 */
export function AppShell({ children }: { children: ReactNode }) {
  const colors = useColors();
  const { state: db, reopen } = useOpenDatabase();
  const lock = useAppLock();
  // Camera and manipulator JPEGs left by a capture the app never finished (L-7).
  useEffect(() => {
    sweepCaptureCache();
  }, []);

  if (db.status === 'blocked') return <StorageGate />;
  if (db.status === 'failed') {
    return (
      <BlockingScreen
        title="Databázi v telefonu nejde otevřít"
        text="Nejde otevřít. Zavřete aplikaci a otevřete ji znovu."
      />
    );
  }
  if (lock.state.status === 'no-passcode') return <NoPasscodeScreen onRecheck={lock.recheck} />;
  if (db.status === 'opening' || lock.state.status === 'checking') {
    return <View style={{ flex: 1, backgroundColor: colors.bgCanvas }} />;
  }

  const locked = lock.state.status === 'locked';
  return (
    <DatabaseProvider
      value={{
        database: db.database,
        reopen,
        lockUnavailable: lock.state.status === 'unlocked' && lock.state.policy === 'unavailable-expo-go',
        isExpoGo: isRunningInExpoGo(),
      }}
    >
      <View
        style={{ flex: 1 }}
        accessibilityElementsHidden={locked}
        importantForAccessibility={locked ? 'no-hide-descendants' : 'auto'}
      >
        {children}
      </View>
      {locked ? (
        <View style={StyleSheet.absoluteFill}>
          <LockScreen
            failed={lock.state.status === 'locked' && lock.state.failed}
            onUnlock={() => void lock.unlock()}
          />
        </View>
      ) : null}
      <PrivacyCover />
    </DatabaseProvider>
  );
}
