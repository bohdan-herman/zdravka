import { Redirect } from 'expo-router';
import { useCurrentCamp } from '../src/features/camp/useCurrentCamp';

/** Onboarding until the device holds a camp, then the tabs. */
export default function Index() {
  const { camp, loaded } = useCurrentCamp();
  if (!loaded) return null;
  return <Redirect href={camp ? '/children' : '/welcome'} />;
}
