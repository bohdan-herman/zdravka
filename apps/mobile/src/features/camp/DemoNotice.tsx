import { theme } from '@zdravka/tokens/native';
import { View } from 'react-native';
import type { LocalCamp } from '../../local-db/camps-repo';
import { useDatabase } from '../../local-db/database-context';
import { Notice } from '../../ui/Notice';

/**
 * The demo notice at the end of a tab root's list (03 § Demo notice
 * placement, MJ-10): only in a demo camp, and the *Nešifrovaný demo režim*
 * variant when the database is unencrypted (Expo Go).
 */
export function DemoNotice({ camp }: { camp: Pick<LocalCamp, 'isDemo'> }) {
  const { database } = useDatabase();
  if (!camp.isDemo) return null;
  return (
    <View style={{ paddingHorizontal: theme.screenMargin, paddingVertical: theme.space[4] }}>
      <Notice variant={database.mode === 'demo-unencrypted' ? 'unencrypted' : 'demo'} />
    </View>
  );
}
