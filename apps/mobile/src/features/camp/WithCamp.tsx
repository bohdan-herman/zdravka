import type { ReactNode } from 'react';
import type { LocalCamp } from '../../local-db/camps-repo';
import { useCurrentCamp } from './useCurrentCamp';

/** Renders a camp screen once the current camp is known; the tabs layout handles "no camp". */
export function WithCamp({ render }: { render: (camp: LocalCamp) => ReactNode }) {
  const { camp } = useCurrentCamp();
  return camp ? render(camp) : null;
}
