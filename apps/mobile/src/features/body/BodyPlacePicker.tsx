import type { BodyPoint } from '@zdravka/contracts';
import type { BodyView } from '@zdravka/domain';
import { theme } from '@zdravka/tokens/native';
import { useState } from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';
import { AppText } from '../../ui/AppText';
import { ChoiceGroup } from '../../ui/ChoiceGroup';
import { BodyMap } from './BodyMap';
import { pointForRegion } from './body-map';
import { RegionList } from './RegionList';

/** The figure never grows past this on a phone; tablets get the same size (A5). */
const MAX_MAP_WIDTH = 240;

/**
 * A5 hierarchy 1–2: front/back, the figure with the pin, and *Vybrat ze
 * seznamu*. A pin on the other view shows as *Zezadu · 1* on the segment.
 */
export function BodyPlacePicker({
  point,
  onChange,
  error,
}: {
  point: BodyPoint | null;
  onChange: (point: BodyPoint) => void;
  error?: string | null | undefined;
}) {
  const { width } = useWindowDimensions();
  const [view, setView] = useState<BodyView>(point?.view ?? 'front');
  const [listOpen, setListOpen] = useState(false);
  const mapWidth = Math.min(width - theme.screenMargin * 2, MAX_MAP_WIDTH);
  const marker = (side: BodyView) => (point?.view === side && side !== view ? ' · 1' : '');
  return (
    <View style={{ gap: theme.space[3] }}>
      <ChoiceGroup
        label="Pohled"
        labelHidden
        layout="segmented"
        value={view}
        onChange={setView}
        options={[
          { value: 'front', label: `Zepředu${marker('front')}` },
          { value: 'back', label: `Zezadu${marker('back')}` },
        ]}
      />
      <BodyMap view={view} width={mapWidth} point={point} onChange={onChange} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: theme.space[1] }}>
        <AppText variant="footnote" tone="secondary">
          Podržte prst na místě ·
        </AppText>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: listOpen }}
          onPress={() => setListOpen((open) => !open)}
          style={{ minHeight: theme.size.targetMin, justifyContent: 'center' }}
        >
          <AppText variant="footnote" tone="accent" weight="semibold">
            Vybrat ze seznamu
          </AppText>
        </Pressable>
      </View>
      {error ? (
        <AppText variant="footnote" tone="danger" weight="semibold" accessibilityLiveRegion="polite">
          {error}
        </AppText>
      ) : null}
      {listOpen ? (
        <RegionList
          view={view}
          selected={point?.view === view ? point.region : null}
          onSelect={(region) => {
            const next = pointForRegion(view, region.code);
            if (next) onChange(next);
            setListOpen(false);
          }}
        />
      ) : null}
    </View>
  );
}
