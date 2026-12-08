import type { PrismaClient } from '../generated/prisma/client.ts';
import type { RuntimeConfig } from '../config.ts';

export type AppEnv = {
  Bindings: Env;
  Variables: {
    requestId: string;
    config: RuntimeConfig;
    prisma: PrismaClient;
  };
};
