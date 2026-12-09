import { Redirect } from 'expo-router';
import { NativeTabs } from 'expo-router/native-tabs';
import { useCurrentCamp } from '../../src/features/camp/useCurrentCamp';
import { badgeText } from '../../src/features/inbox/inbox';
import { useInbox } from '../../src/features/inbox/useInbox';
import { usePushRegistration } from '../../src/notifications/usePushRegistration';
import { useSync } from '../../src/sync/SyncProvider';
import { useColors } from '../../src/ui/theme';

/**
 * Native tabs (05 § 2): Dnes · Děti · Došlé (medic) · Tábor; each tab
 * arrives with its milestone. When the camp disappears (sign-out, removal
 * from the team), the app returns to onboarding.
 */
export default function TabsLayout() {
  const colors = useColors();
  const { camp, loaded } = useCurrentCamp();
  const { removed, online } = useSync();
  usePushRegistration({ isMedic: camp?.role === 'medic', online });
  // Hooks run unconditionally; without a camp the queries match nothing.
  const inbox = useInbox({
    id: camp?.id ?? '',
    startsOn: camp?.startsOn ?? '9999-12-31',
    timezone: camp?.timezone ?? 'Europe/Prague',
  });
  if (loaded && !camp) return <Redirect href={removed ? '/removed' : '/welcome'} />;
  return (
    <NativeTabs
      minimizeBehavior="never"
      labelVisibilityMode="labeled"
      tintColor={colors.accentText}
      indicatorColor={colors.accentSubtle}
    >
      <NativeTabs.Trigger name="today">
        <NativeTabs.Trigger.Label>Dnes</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="sun.max" md="today" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="children">
        <NativeTabs.Trigger.Label>Děti</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="person.2" md="group" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger
        name="inbox"
        hidden={camp?.role !== 'medic'}
        accessibilityLabel={inbox.badge.count > 0 ? inbox.badge.label : 'Došlé'}
      >
        <NativeTabs.Trigger.Label>Došlé</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="tray" md="inbox" />
        <NativeTabs.Trigger.Badge hidden={inbox.badge.count === 0}>
          {badgeText(inbox.badge.count)}
        </NativeTabs.Trigger.Badge>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="camp">
        <NativeTabs.Trigger.Label>Tábor</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="tent" md="camping" />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
