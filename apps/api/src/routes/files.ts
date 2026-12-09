import { MAX_UPLOAD_BYTES, Uuid } from '@zdravka/contracts';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { z } from 'zod';
import { asMember, requireSession } from '../http/authenticate.ts';
import { errorJson } from '../http/errors.ts';
import { asParent, parentToken, requireParentLink } from '../http/parent-auth.ts';
import { parseValue } from '../http/parse.ts';
import type { AppEnv } from '../http/types.ts';
import { withPrisma } from '../server/db/client.ts';
import { readDocument, storeUpload } from '../server/files/files.ts';

const FileParams = z.object({ documentId: Uuid });

/**
 * `PUT /api/v1/files/{id}` (ADR-0007): a parent link or a staff session.
 * The body limit is the upload limit, not the JSON one.
 */
export const filesRoutes = new Hono<AppEnv>()
  .use(withPrisma)
  .get('/:documentId', requireSession, async (c) => {
    const { documentId } = parseValue(FileParams, c.req.param());
    const file = await asMember(c, (tx) => readDocument(tx, c.get('auth'), c.env.FILES, documentId));
    return new Response(file.body, { status: 200, headers: file.headers });
  })
  .put(
    '/:documentId',
    bodyLimit({
      maxSize: MAX_UPLOAD_BYTES,
      onError: (c) => errorJson(c, 413, 'payload_too_large', 'File too large'),
    }),
    async (c, next) => {
      // Parent uploads carry the link; anything else needs a staff session.
      if (parentToken(c.req.header('authorization')) !== null) return requireParentLink(c, next);
      return requireSession(c, next);
    },
    async (c) => {
      const { documentId } = parseValue(FileParams, c.req.param());
      // The body is read inside storeUpload, after the caller and the document were resolved (L-4).
      const input = {
        contentType: c.req.header('content-type'),
        sha256Header: c.req.header('x-content-sha256'),
        contentLength: c.req.header('content-length'),
        readBody: () => c.req.arrayBuffer(),
      };
      const asParentLink = parentToken(c.req.header('authorization')) !== null;
      const result = asParentLink
        ? await asParent(c, (tx, scope) =>
            storeUpload(tx, c.env.FILES, documentId, input, { kind: 'parent', linkId: scope.linkId }),
          )
        : await asMember(c, (tx) =>
            storeUpload(tx, c.env.FILES, documentId, input, { kind: 'staff', ctx: c.get('auth') }),
          );
      return c.json(result);
    },
  );
