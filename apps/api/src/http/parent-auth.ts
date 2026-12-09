import { PARENT_LINK_SCHEME, ParentLinkToken } from '@zdravka/contracts';
import type { Context } from 'hono';
import { createMiddleware } from 'hono/factory';
import { withParentLink, type ParentScope, type Tx } from '../server/db/request-context.ts';
import { sha256 } from '../server/security/tokens.ts';
import { ApiError } from './errors.ts';
import { clientNetwork } from './network.ts';
import { enforceLimit } from './rate-limit.ts';
import type { AppEnv } from './types.ts';

/** The token from `Authorization: ParentLink <token>`, or null. */
export function parentToken(header: string | undefined): string | null {
  const match = /^(\S+) (\S+)$/.exec(header ?? '');
  if (!match || match[1] !== PARENT_LINK_SCHEME) return null;
  const token = ParentLinkToken.safeParse(match[2]);
  return token.success ? token.data : null;
}

const invalidLink = () => new ApiError(401, 'unauthorized', 'This link is no longer valid');

/**
 * Parent routes (M5.4, T-20): limited per IP before any lookup and per link
 * hash after; every failure is the same 401.
 */
export const requireParentLink = createMiddleware<AppEnv>(async (c, next) => {
  await enforceLimit(c.env.RL_PARENT, `net:${clientNetwork(c)}`);
  const token = parentToken(c.req.header('authorization'));
  if (!token) throw invalidLink();
  const hash = await sha256(token);
  await enforceLimit(c.env.RL_PARENT, `link:${[...hash.slice(0, 8)].join('.')}`);
  c.set('parentTokenHash', hash);
  await next();
});

/** Runs data-layer work for the parent link of this request. */
export function asParent<T>(c: Context<AppEnv>, fn: (tx: Tx, scope: ParentScope) => Promise<T>): Promise<T> {
  return withParentLink(c.get('prisma'), c.get('parentTokenHash'), fn, invalidLink);
}
