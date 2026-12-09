import { describe, expect, it } from '@jest/globals';
import { render, screen } from '@testing-library/react-native';
import { Inbox } from 'lucide-react-native';
import { EmptyState } from './EmptyState';

describe('EmptyState (03 § Empty state)', () => {
  it('keeps the title a heading for screen readers (design mi-M24)', async () => {
    await render(<EmptyState icon={Inbox} title="Zatím nic nedošlo." text="Pošlete rodičům odkaz." />);
    const title = screen.getByRole('header', { name: 'Zatím nic nedošlo.' });
    // An accessible ancestor would merge the title into one element and drop its role.
    for (let node = title.parent; node; node = node.parent) {
      expect(node.props.accessible).not.toBe(true);
    }
    expect(screen.getByText('Pošlete rodičům odkaz.')).toBeOnTheScreen();
  });
});
