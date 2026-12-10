import type { RuntimeConfig } from '../config.ts';
import type { AppPrismaClient } from '../server/db/client.ts';
import type { AuthContext } from '../server/auth/session.ts';

export type AppEnv = {
  Bindings: Env;
  Variables: {
    requestId: string;
    config: RuntimeConfig;
    prisma: AppPrismaClient;
    auth: AuthContext;
    /** Set by `requireParentLink`: the SHA-256 of the parent link token. */
    parentTokenHash: Uint8Array<ArrayBuffer>;
  };
};
