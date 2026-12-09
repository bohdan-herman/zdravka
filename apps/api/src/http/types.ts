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
  };
};
