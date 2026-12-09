import Constants from 'expo-constants';
import { isRunningInExpoGo } from 'expo';
import * as Notifications from 'expo-notifications';
import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';
import { staffApi } from '../api/staff';
import { useDatabase } from '../local-db/database-context';
import { getDeviceId } from '../local-db/device-id';
import { ensureInboxChannel } from './expo-api';
import { registerForPush } from './push';

/**
 * Registers the device once per app run when a medic is online (they are
 * the only push recipients). Failures are silent: sync still brings the inbox.
 */
export function usePushRegistration(input: { isMedic: boolean; online: boolean }) {
  const { database } = useDatabase();
  const done = useRef(false);
  const { isMedic, online } = input;

  useEffect(() => {
    if (!isMedic || !online || done.current) return;
    done.current = true;
    const extra = Constants.expoConfig?.extra as { eas?: { projectId?: unknown } } | undefined;
    const projectId = typeof extra?.eas?.projectId === 'string' ? extra.eas.projectId : null;
    void registerForPush({
      platform: Platform.OS === 'ios' ? 'ios' : 'android',
      isExpoGo: isRunningInExpoGo(),
      appVersion: Constants.expoConfig?.version ?? '0.0.0',
      deviceId: getDeviceId(database.db),
      projectId,
      permissionGranted: async () => (await Notifications.getPermissionsAsync()).granted,
      ensureChannel: ensureInboxChannel,
      getToken: async (id) => (await Notifications.getExpoPushTokenAsync({ projectId: id })).data,
      register: staffApi.registerDevice,
    }).catch(() => {
      done.current = false;
    });
  }, [database.db, isMedic, online]);
}
