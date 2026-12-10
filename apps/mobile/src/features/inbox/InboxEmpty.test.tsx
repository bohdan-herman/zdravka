import { describe, expect, it } from '@jest/globals';
import { render, screen } from '@testing-library/react-native';
import { theme } from '@zdravka/tokens/native';
import { StyleSheet } from 'react-native';
import { InboxEmpty } from './InboxEmpty';

/** The nearest ancestor of `node` that sets a horizontal padding. */
function horizontalPadding(node: ReturnType<typeof screen.getByText>): number | undefined {
  for (let current = node.parent; current; current = current.parent) {
    const style = StyleSheet.flatten(current.props.style as Parameters<typeof StyleSheet.flatten>[0]);
    const value = style?.paddingHorizontal ?? style?.padding;
    if (typeof value === 'number') return value;
  }
  return undefined;
}

// Design check: the empty Došlé stuck to the screen's left edge (no screen margin).
describe('InboxEmpty', () => {
  it('keeps the empty inbox inside the screen margin', async () => {
    await render(<InboxEmpty items={[]} filter="unread" timeZone="Europe/Prague" />);
    expect(horizontalPadding(screen.getByText('Zatím nic nedošlo.'))).toBe(theme.screenMargin);
  });

  it('keeps “nothing flagged” inside the screen margin too', async () => {
    const item = { id: 'i', submittedAt: '2026-07-12T08:00:00Z' } as never;
    await render(<InboxEmpty items={[item]} filter="flagged" timeZone="Europe/Prague" />);
    expect(horizontalPadding(screen.getByText('Nic označeného.'))).toBe(theme.screenMargin);
  });
});
