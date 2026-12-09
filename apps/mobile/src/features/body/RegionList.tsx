import { searchRegions, type BodyView, type Region } from '@zdravka/domain';
import { theme } from '@zdravka/tokens/native';
import { Check } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '../../ui/AppText';
import { TextField } from '../../ui/TextField';
import { useColors } from '../../ui/theme';

/**
 * *Vybrat ze seznamu* (03 § Body map): the single-pointer and screen-reader
 * path to place a pin. Search ignores diacritics.
 */
export function RegionList({
  view,
  selected,
  onSelect,
}: {
  view: BodyView;
  selected: string | null;
  onSelect: (region: Region) => void;
}) {
  const colors = useColors();
  const [query, setQuery] = useState('');
  const regions = searchRegions(view, query);
  return (
    <View style={{ gap: theme.space[2] }}>
      <TextField label="Hledat místo" value={query} onChangeText={setQuery} autoCorrect={false} />
      {regions.length === 0 ? (
        <AppText tone="secondary">
          {`Oblast „${query.trim()}“ neznáme. Vyberte nejbližší, nebo zapište místo do poznámky.`}
        </AppText>
      ) : null}
      <View accessibilityRole="radiogroup" accessibilityLabel="Místo na těle">
        {regions.map((region) => {
          const isSelected = region.code === selected;
          return (
            <Pressable
              key={`${region.view}:${region.code}`}
              accessibilityRole="radio"
              accessibilityState={{ selected: isSelected }}
              onPress={() => onSelect(region)}
              style={({ pressed }) => ({
                minHeight: theme.size.targetMin,
                flexDirection: 'row',
                alignItems: 'center',
                borderBottomWidth: StyleSheet.hairlineWidth,
                borderBottomColor: colors.borderSubtle,
                backgroundColor: pressed ? colors.bgControl : 'transparent',
              })}
            >
              <View style={{ flex: 1 }}>
                <AppText>{region.label}</AppText>
              </View>
              {isSelected ? (
                <Check size={theme.size.iconMd} color={colors.accentText} strokeWidth={theme.iconStroke} />
              ) : null}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
