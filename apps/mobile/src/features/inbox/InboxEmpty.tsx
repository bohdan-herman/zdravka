import { theme } from '@zdravka/tokens/native';
import { isRunningInExpoGo } from 'expo';
import { Platform, View } from 'react-native';
import { AppText } from '../../ui/AppText';
import { EmptyState } from '../../ui/EmptyState';
import { formatInstant } from '../../ui/format';
import { Inbox } from '../../ui/icons';
import type { InboxFilter, InboxItem } from './inbox';

/**
 * What the list shows when the filter leaves nothing: an empty inbox, no
 * flagged items, or everything read. Always inside the screen margin.
 */
export function InboxEmpty({
  items,
  filter,
  timeZone,
}: {
  items: InboxItem[];
  filter: InboxFilter;
  timeZone: string;
}) {
  if (items.length === 0) {
    return (
      <View style={{ paddingHorizontal: theme.screenMargin }}>
        <EmptyState
          icon={Inbox}
          title="Zatím nic nedošlo."
          text={`Pošlete rodičům odkaz z karty dítěte — dotazníky a prohlášení se objeví tady.${
            Platform.OS === 'ios' && isRunningInExpoGo()
              ? ' Na iPhonu se nové položky ukážou po otevření aplikace.'
              : ''
          }`}
        />
      </View>
    );
  }
  if (filter === 'flagged') {
    return (
      <View style={{ padding: theme.screenMargin }}>
        <AppText tone="secondary">Nic označeného.</AppText>
      </View>
    );
  }
  if (filter === 'unread') {
    return (
      <View style={{ padding: theme.screenMargin, gap: theme.space[1] }}>
        <AppText weight="semibold">Všechno vyřízeno.</AppText>
        {items[0] ? (
          <AppText tone="secondary">{`Poslední položka ${formatInstant(items[0].submittedAt, timeZone)}`}</AppText>
        ) : null}
      </View>
    );
  }
  return null;
}
