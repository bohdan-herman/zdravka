import { describe, expect, it, jest } from '@jest/globals';
import { render, screen } from '@testing-library/react-native';
import { ChoiceGroup } from './ChoiceGroup';

const options = [
  { value: 'a', label: 'Vše' },
  { value: 'b', label: 'Označené' },
] as const;

describe('ChoiceGroup a11y (03 § Radio group / Segmented control, design MJ-12)', () => {
  it('announces radios from checked, not selected', async () => {
    await render(<ChoiceGroup label="Filtr" options={options} value="b" onChange={jest.fn()} />);
    expect(screen.getByLabelText('Filtr').props.accessibilityRole).toBe('radiogroup');
    expect(screen.getByRole('radio', { name: 'Označené' }).props.accessibilityState).toEqual({
      checked: true,
    });
    expect(screen.getByRole('radio', { name: 'Vše' }).props.accessibilityState).toEqual({ checked: false });
  });

  it('makes a segmented control a tab list with selected tabs', async () => {
    await render(
      <ChoiceGroup label="Filtr" layout="segmented" options={options} value="a" onChange={jest.fn()} />,
    );
    expect(screen.getByLabelText('Filtr').props.accessibilityRole).toBe('tablist');
    expect(screen.getByRole('tab', { name: 'Vše' }).props.accessibilityState).toEqual({ selected: true });
    expect(screen.queryByRole('radio')).not.toBeOnTheScreen();
  });

  it('can start with nothing chosen and show an error', async () => {
    await render(
      <ChoiceGroup
        label="Co se stalo"
        options={options}
        value={null}
        onChange={jest.fn()}
        error="Vyberte."
      />,
    );
    expect(screen.getByText('Vyberte.')).toBeOnTheScreen();
    for (const radio of screen.getAllByRole('radio')) {
      expect(radio.props.accessibilityState).toEqual({ checked: false });
    }
  });
});
