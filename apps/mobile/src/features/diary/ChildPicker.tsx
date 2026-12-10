import { FlashList } from '@shopify/flash-list';
import { theme } from '@zdravka/tokens/native';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import type { LocalCamp } from '../../local-db/camps-repo';
import { AppText } from '../../ui/AppText';
import { ListRow } from '../../ui/ListRow';
import { TextField } from '../../ui/TextField';
import { formatInstant, todayIn } from '../../ui/format';
import { useColors } from '../../ui/theme';
import { childListItems } from '../children/child-list';
import { useCampChildren } from '../children/queries';
import { composerPath } from './KindChooser';
import type { ComposerKind } from './entry-form';

/** A4 step 2 from *Dnes*: which child, searched without diacritics; departed children last. */
export function ChildPicker({ camp, kind }: { camp: LocalCamp; kind: ComposerKind }) {
  const colors = useColors();
  const { children, plans, loaded } = useCampChildren(camp.id);
  const [query, setQuery] = useState('');
  const items = childListItems(children, plans, {
    sort: 'name',
    query,
    today: todayIn(camp.timezone),
  }).flatMap((item) => (item.type === 'child' ? [item] : []));
  const ordered = [...items.filter((i) => !i.departed), ...items.filter((i) => i.departed)];
  if (!loaded) return null;
  return (
    <View style={{ flex: 1, backgroundColor: colors.bgCanvas }}>
      <View style={{ padding: theme.screenMargin }}>
        <TextField label="Hledat dítě" value={query} onChangeText={setQuery} autoCorrect={false} autoFocus />
      </View>
      <FlashList
        data={ordered}
        keyExtractor={(item) => item.id}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingHorizontal: theme.screenMargin }}
        ListEmptyComponent={
          <AppText tone="secondary">
            {children.length === 0
              ? 'V táboře zatím nejsou žádné děti.'
              : `Nikoho jako „${query.trim()}“ nenacházím.`}
          </AppText>
        }
        renderItem={({ item }) => (
          <ListRow
            title={item.name}
            meta={[
              item.allergies ? `alergie: ${item.allergies}` : null,
              item.departedAt ? `Odjezd ${formatInstant(item.departedAt, camp.timezone)}` : null,
            ]
              .filter(Boolean)
              .join(' · ')}
            tone={item.departed ? 'secondary' : 'primary'}
            onPress={() =>
              router.replace({ pathname: composerPath(kind), params: { kind, childId: item.id } })
            }
          />
        )}
      />
    </View>
  );
}
