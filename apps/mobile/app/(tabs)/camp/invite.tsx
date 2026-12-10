import { InviteSheet } from '../../../src/features/camp/InviteSheet';
import { useCurrentCamp } from '../../../src/features/camp/useCurrentCamp';

export default function InviteRoute() {
  const { camp } = useCurrentCamp();
  return camp ? <InviteSheet camp={camp} /> : null;
}
