import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { readConfig } from './config.ts';
import { errorJson, notFound, onError } from './http/errors.ts';
import { requestLogger } from './http/logger.ts';
import { requestId } from './http/request-id.ts';
import { securityHeaders } from './http/security-headers.ts';
import type { AppEnv } from './http/types.ts';
import { authRoutes } from './routes/auth.ts';
import { healthRoutes } from './routes/health.ts';
import { spikeRoutes } from './routes/spike.ts';

/** JSON bodies are small (docs/02-architecture.md § 11); file uploads get their own limit in M6. */
export const MAX_JSON_BODY_BYTES = 256 * 1024;

export const app = new Hono<AppEnv>()
  .use(requestId, requestLogger, securityHeaders)
  .use(
    '/api/*',
    bodyLimit({
      maxSize: MAX_JSON_BODY_BYTES,
      onError: (c) => errorJson(c, 413, 'payload_too_large', 'Request body too large'),
    }),
  )
  .use('/api/*', async (c, next) => {
    c.set('config', readConfig(c.env));
    await next();
  })
  .route('/api/v1/health', healthRoutes)
  .route('/api/v1/spike', spikeRoutes)
  .route('/api/auth', authRoutes)
  .notFound(notFound)
  .onError(onError);
