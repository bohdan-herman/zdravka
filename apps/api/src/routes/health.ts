import type { HealthResponse } from '@zdravka/contracts';
import { Hono } from 'hono';
import pkg from '../../package.json' with { type: 'json' };
import type { AppEnv } from '../http/types.ts';

export const healthRoutes = new Hono<AppEnv>().get('/', (c) => {
  const body: HealthResponse = { ok: true, version: pkg.version };
  return c.json(body);
});
