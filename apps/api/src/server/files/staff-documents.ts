import type { ParentDocumentResponse, StaffDocumentRequest } from '@zdravka/contracts';
import { ApiError } from '../../http/errors.ts';
import type { AuthContext } from '../auth/session.ts';
import { authorize } from '../auth/policies.ts';
import { isUniqueViolation } from '../db/errors.ts';
import type { Tx } from '../db/request-context.ts';
import { objectKey } from '../parents/parent.ts';

/**
 * `POST /camps/{campId}/documents` (M6.2): a medic's photo of a document,
 * announced before the bytes are PUT. The device's id makes a retry return
 * the same document; a foreign id is a 409.
 */
export async function announceStaffDocument(
  tx: Tx,
  ctx: AuthContext,
  campId: string,
  input: StaffDocumentRequest,
): Promise<ParentDocumentResponse> {
  await authorize(tx, ctx, campId, 'documents.write');
  const uploadPath = `/api/v1/files/${input.id}`;
  const existing = await tx.childDocument.findUnique({
    where: { id: input.id },
    select: { campId: true, childId: true, sha256: true },
  });
  if (existing) {
    const same =
      existing.campId === campId &&
      existing.childId === input.childId &&
      Buffer.from(existing.sha256).toString('hex') === input.sha256;
    if (!same) throw new ApiError(409, 'conflict', 'Document id already used');
    return { documentId: input.id, uploadPath };
  }
  const child = await tx.child.findFirst({ where: { id: input.childId, campId }, select: { id: true } });
  if (!child) throw new ApiError(404, 'not_found', 'Child not found');
  await tx.childDocument
    .create({
      data: {
        id: input.id,
        campId,
        childId: child.id,
        kind: input.kind,
        objectKey: objectKey(campId, child.id, input.id),
        contentType: input.contentType,
        byteSize: input.byteSize,
        sha256: new Uint8Array(Buffer.from(input.sha256, 'hex')),
        uploadedByUserId: ctx.userId,
      },
      select: { id: true },
    })
    .catch((error: unknown) => {
      if (isUniqueViolation(error)) throw new ApiError(409, 'conflict', 'Document id already used');
      throw error;
    });
  return { documentId: input.id, uploadPath };
}
