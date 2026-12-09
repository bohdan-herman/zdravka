import { app } from './app.ts';
import { createPrismaClient } from './server/db/client.ts';
import { runRetention } from './server/retention/purge.ts';

export default {
  fetch: app.fetch,
  /** Daily retention job (M6.5): Cron Trigger in `wrangler.jsonc`. */
  async scheduled(_controller, env, ctx) {
    const prisma = createPrismaClient(env.HYPERDRIVE.connectionString);
    try {
      await runRetention(prisma, env.FILES);
    } finally {
      ctx.waitUntil(prisma.$disconnect());
    }
  },
} satisfies ExportedHandler<Env>;
