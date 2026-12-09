import { router } from 'expo-router';
import { useState } from 'react';
import { ensureSignedIn } from '../../account/session';
import { staffApi } from '../../api/staff';
import { saveCamp, setCurrentCamp } from '../../local-db/camps-repo';
import { useDatabase } from '../../local-db/database-context';
import { describeError } from '../../ui/errors';

/** US-23 *Vyzkoušet demo*: sign in if needed, provision on the server, then the first sync fills *Dnes*. */
export function useStartDemo() {
  const { database } = useDatabase();
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  async function start() {
    setBusy(true);
    setFailure(null);
    try {
      await ensureSignedIn();
      const camp = await staffApi.createDemoCamp();
      await saveCamp(database.db, camp);
      await setCurrentCamp(database.db, camp.id);
      router.replace('/today');
    } catch (error) {
      setFailure(describeError(error, 'demo'));
    } finally {
      setBusy(false);
    }
  }

  return { start, busy, failure };
}
