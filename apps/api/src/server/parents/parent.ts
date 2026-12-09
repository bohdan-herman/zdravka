import {
  DeclarationPayload,
  type ParentContextResponse,
  type ParentDocumentRequest,
  type ParentDocumentResponse,
  type ParentSubmissionRequest,
  type ParentSubmissionResponse,
} from '@zdravka/contracts';
import { declarationDateError, declarationOpen } from '@zdravka/domain';
import { ApiError } from '../../http/errors.ts';
import { isUniqueViolation } from '../db/errors.ts';
import { DOCUMENT_LIMITS, requireRoomFor } from '../files/limits.ts';
import type { ParentScope, Tx } from '../db/request-context.ts';

const isoDate = (date: Date) => date.toISOString().slice(0, 10);
const DAY_MS = 24 * 60 * 60 * 1000;
/** New submissions per link in 24 hours (L-16); a family sends two or three. */
export const SUBMISSIONS_PER_LINK_PER_DAY = 20;
const todayIn = (timeZone: string, now: Date) => new Intl.DateTimeFormat('en-CA', { timeZone }).format(now);

/** R2 key of a child's document (ADR-0007): random id, camp prefix for the purge. */
export function objectKey(campId: string, childId: string, documentId: string): string {
  return `camps/${campId}/children/${childId}/${documentId}`;
}

export type ParentCamp = {
  name: string;
  startsOn: Date;
  endsOn: Date;
  timezone: string;
  isDemo: boolean;
  closedAt: Date | null;
  reportsPublishedAt: Date | null;
};

/**
 * The camp behind the parent link. A link may not read `camps` (RLS, M1.4);
 * `app.parent_camp()` returns these columns for a valid link's camp only.
 */
export async function parentCamp(tx: Tx): Promise<ParentCamp> {
  const rows = await tx.$queryRaw<
    {
      name: string;
      starts_on: Date;
      ends_on: Date;
      timezone: string;
      is_demo: boolean;
      closed_at: Date | null;
      reports_published_at: Date | null;
    }[]
  >`select name, starts_on, ends_on, timezone, is_demo, closed_at, reports_published_at from app.parent_camp()`;
  const camp = rows[0];
  if (!camp) throw new ApiError(410, 'gone', 'This camp no longer exists');
  return {
    name: camp.name,
    startsOn: camp.starts_on,
    endsOn: camp.ends_on,
    timezone: camp.timezone,
    isDemo: camp.is_demo,
    closedAt: camp.closed_at,
    reportsPublishedAt: camp.reports_published_at,
  };
}

/** The parent form is open until the camp's last day, unless the medic closed the camp earlier. */
function campRunning(camp: { closedAt: Date | null; endsOn: Date }, today: string): boolean {
  return camp.closedAt === null && today <= isoDate(camp.endsOn);
}

/** `GET /parent/context` (US-13): a first name and the camp — nothing else about the child (T-23). */
export async function parentContext(
  tx: Tx,
  scope: ParentScope,
  now = new Date(),
): Promise<ParentContextResponse> {
  const camp = await parentCamp(tx);
  const child = await tx.child.findUnique({ where: { id: scope.childId }, select: { firstName: true } });
  if (!child) throw new ApiError(410, 'gone', 'This child is no longer in the camp');
  const latest = await tx.parentSubmission.groupBy({
    by: ['kind'],
    where: { parentLinkId: scope.linkId },
    _max: { submittedAt: true },
  });
  const submitted = (kind: 'questionnaire' | 'declaration') =>
    latest.find((row) => row.kind === kind)?._max.submittedAt?.toISOString() ?? null;
  const lastDeclaration = await tx.parentSubmission.findFirst({
    where: { parentLinkId: scope.linkId, kind: 'declaration' },
    orderBy: { submittedAt: 'desc' },
    select: { payload: true },
  });
  const signed = DeclarationPayload.safeParse(lastDeclaration?.payload);
  const today = todayIn(camp.timezone, now);
  const startsOn = isoDate(camp.startsOn);
  const endsOn = isoDate(camp.endsOn);
  const running = campRunning(camp, today);
  return {
    child: { firstName: child.firstName },
    camp: { name: camp.name, startsOn, endsOn, timezone: camp.timezone, isDemo: camp.isDemo },
    today,
    submitted: {
      questionnaire: submitted('questionnaire'),
      declaration: submitted('declaration'),
      declarationSigner: signed.success ? signed.data.signerName : null,
    },
    open: {
      questionnaire: running,
      declaration: running && declarationOpen(today, startsOn),
      report: camp.reportsPublishedAt !== null,
    },
  };
}

/**
 * `POST /parent/documents`: announces an upload of this link's child. The
 * client's id makes a retry return the same document (T-24); a new one must
 * fit the link's document limits (M-1).
 */
export async function announceDocument(
  tx: Tx,
  scope: ParentScope,
  input: ParentDocumentRequest,
): Promise<ParentDocumentResponse> {
  const existing = await tx.childDocument.findUnique({
    where: { id: input.clientDocumentId },
    select: { uploadedByParentLinkId: true, sha256: true },
  });
  if (existing) {
    const same =
      existing.uploadedByParentLinkId === scope.linkId &&
      Buffer.from(existing.sha256).toString('hex') === input.sha256;
    if (!same) throw new ApiError(409, 'conflict', 'Document id already used');
  } else {
    await requireRoomFor(
      tx,
      { lockKey: scope.linkId, where: { uploadedByParentLinkId: scope.linkId } },
      DOCUMENT_LIMITS.perLink,
      input.byteSize,
    );
    // Another link's document is invisible under RLS: its id collides on insert instead.
    await tx.childDocument
      .create({
        data: {
          id: input.clientDocumentId,
          campId: scope.campId,
          childId: scope.childId,
          kind: input.kind,
          objectKey: objectKey(scope.campId, scope.childId, input.clientDocumentId),
          contentType: input.contentType,
          byteSize: input.byteSize,
          sha256: new Uint8Array(Buffer.from(input.sha256, 'hex')),
          uploadedByParentLinkId: scope.linkId,
        },
        select: { id: true },
      })
      .catch((error: unknown) => {
        if (isUniqueViolation(error)) throw new ApiError(409, 'conflict', 'Document id already used');
        throw error;
      });
  }
  return { documentId: input.clientDocumentId, uploadPath: `/api/v1/files/${input.clientDocumentId}` };
}

/** Documents a submission refers to must be this link's own, already stored uploads. */
async function requireStoredUploads(tx: Tx, scope: ParentScope, ids: readonly string[]) {
  if (ids.length === 0) return;
  const found = await tx.childDocument.count({
    where: { id: { in: [...ids] }, uploadedByParentLinkId: scope.linkId, status: 'stored', deletedAt: null },
  });
  if (found !== new Set(ids).size)
    throw new ApiError(400, 'bad_request', 'A document is missing or not uploaded');
}

/**
 * `POST /parent/submissions` (US-14, US-16): idempotent per link and
 * `clientSubmissionId`. A declaration is dated by the server: today in the
 * camp's time zone, allowed on the departure day or the day before
 * (`packages/domain`). The client's date is overwritten, so a parent cannot
 * sign days early and present it as signed on time (H-1).
 */
export async function createSubmission(
  tx: Tx,
  scope: ParentScope,
  input: ParentSubmissionRequest,
  now = new Date(),
): Promise<{ submission: ParentSubmissionResponse; created: boolean }> {
  const previous = await tx.parentSubmission.findUnique({
    where: {
      parentLinkId_clientSubmissionId: {
        parentLinkId: scope.linkId,
        clientSubmissionId: input.clientSubmissionId,
      },
    },
    select: { id: true, submittedAt: true },
  });
  if (previous) {
    return {
      submission: { id: previous.id, submittedAt: previous.submittedAt.toISOString() },
      created: false,
    };
  }
  const camp = await parentCamp(tx);
  const today = todayIn(camp.timezone, now);
  // The same rule as the context's `open` flags (QA-API-4): nothing new once the camp is over.
  if (!campRunning(camp, today)) throw new ApiError(409, 'camp_closed', 'The camp is closed');
  // L-16: every submission pushes to the camp's medics; one link cannot flood them.
  const recent = await tx.parentSubmission.count({
    where: { parentLinkId: scope.linkId, submittedAt: { gt: new Date(now.getTime() - DAY_MS) } },
  });
  if (recent >= SUBMISSIONS_PER_LINK_PER_DAY) {
    throw new ApiError(429, 'quota_exceeded', 'Too many submissions from this link today');
  }

  let declarationDate: Date | null = null;
  let payload: ParentSubmissionRequest['payload'] = input.payload;
  if (input.kind === 'declaration') {
    const error = declarationDateError(today, isoDate(camp.startsOn));
    if (error === 'too_early')
      throw new ApiError(400, 'too_early', 'Sign on the day of departure or the day before');
    if (error === 'too_late') throw new ApiError(400, 'bad_request', 'The camp has already started');
    declarationDate = new Date(`${today}T00:00:00Z`);
    payload = { ...input.payload, declarationDate: today };
    const { signature } = input.payload;
    await requireStoredUploads(tx, scope, signature.method === 'drawn' ? [signature.documentId] : []);
  } else {
    await requireStoredUploads(tx, scope, input.payload.documentIds);
  }

  const row = await tx.parentSubmission.create({
    data: {
      campId: scope.campId,
      childId: scope.childId,
      parentLinkId: scope.linkId,
      kind: input.kind,
      schemaVersion: payload.schemaVersion,
      payload,
      declarationDate,
      clientSubmissionId: input.clientSubmissionId,
    },
    select: { id: true, submittedAt: true },
  });
  return { submission: { id: row.id, submittedAt: row.submittedAt.toISOString() }, created: true };
}
