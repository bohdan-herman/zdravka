import { NativeTabs } from 'expo-router/native-tabs';
import { useColors } from '../../src/ui/theme';

/**
 * Native tabs (05 § 2): Dnes · Děti · Došlé (medic) · Tábor. M1 ships
 * *Tábor*; the other tabs arrive with their milestones.
 */
export default function TabsLayout() {
  const colors = useColors();
  return (
    <NativeTabs
      minimizeBehavior="never"
      labelVisibilityMode="labeled"
      tintColor={colors.accentText}
      indicatorColor={colors.accentSubtle}
    >
      <NativeTabs.Trigger name="camp">
        <NativeTabs.Trigger.Label>Tábor</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="tent" md="camping" />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
