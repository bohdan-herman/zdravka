import { Redirect } from 'expo-router';
import { NativeTabs } from 'expo-router/native-tabs';
import { View } from 'react-native';
import { useCurrentCamp } from '../../src/features/camp/useCurrentCamp';
import { tabBadgeText } from '../../src/features/inbox/inbox';
import { useInbox } from '../../src/features/inbox/useInbox';
import { usePushRegistration } from '../../src/notifications/usePushRegistration';
import { useSync } from '../../src/sync/SyncProvider';
import { useColors } from '../../src/ui/theme';

/**
 * Native tabs (05 § 2): Dnes · Děti · Došlé (medic) · Tábor; each tab
 * arrives with its milestone. When the camp disappears (sign-out, removal
 * from the team), the app returns to onboarding.
 *
 * The tabs render only once the camp is read, so the set of visible tabs
 * (Došlé depends on the role) is final on the first render: NativeTabs
 * remounts and resets every tab's state when that set changes.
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
  const badge = tabBadgeText(inbox.badge.count);
  if (!loaded) return <View style={{ flex: 1, backgroundColor: colors.bgCanvas }} />;
  if (!camp) return <Redirect href={removed ? '/removed' : '/welcome'} />;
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
        hidden={camp.role !== 'medic'}
        accessibilityLabel={badge === null ? 'Došlé' : inbox.badge.label}
      >
        <NativeTabs.Trigger.Label>Došlé</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="tray" md="inbox" />
        {/* expo-router ignores Badge `hidden` when it has text, so no Badge at all at zero. */}
        {badge !== null && <NativeTabs.Trigger.Badge>{badge}</NativeTabs.Trigger.Badge>}
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="camp">
        <NativeTabs.Trigger.Label>Tábor</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="tent" md="camping" />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
