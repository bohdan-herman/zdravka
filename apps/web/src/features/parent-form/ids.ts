import { uuidv7 } from '@zdravka/domain';

/** Client-generated ids (submissions, documents) are UUIDv7 from Web Crypto. */
export const newId = (): string => uuidv7(Date.now(), crypto.getRandomValues(new Uint8Array(10)));
