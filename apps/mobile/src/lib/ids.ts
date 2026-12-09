import { uuidv7 } from '@zdravka/domain';
import { getRandomBytes } from 'expo-crypto';

/** A time-ordered id for anything this device creates (UUIDv7 from the OS CSPRNG). */
export function newId(): string {
  return uuidv7(Date.now(), getRandomBytes(10));
}
