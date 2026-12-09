import { Redirect } from 'expo-router';
import { NativeTabs } from 'expo-router/native-tabs';
import { useCurrentCamp } from '../../src/features/camp/useCurrentCamp';
import { useColors } from '../../src/ui/theme';

/**
 * Native tabs (05 § 2): Dnes · Děti · Došlé (medic) · Tábor; each tab
 * arrives with its milestone. When the camp disappears (sign-out, removal
 * from the team), the app returns to onboarding.
 */
export default function TabsLayout() {
  const colors = useColors();
  const { camp, loaded } = useCurrentCamp();
  if (loaded && !camp) return <Redirect href="/welcome" />;
  return (
    <NativeTabs
      minimizeBehavior="never"
      labelVisibilityMode="labeled"
      tintColor={colors.accentText}
      indicatorColor={colors.accentSubtle}
    >
      <NativeTabs.Trigger name="children">
        <NativeTabs.Trigger.Label>Děti</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="person.2" md="group" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="camp">
        <NativeTabs.Trigger.Label>Tábor</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="tent" md="camping" />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
