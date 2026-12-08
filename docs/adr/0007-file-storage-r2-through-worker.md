# ADR-0007: Files in R2, uploaded and downloaded through the Worker; offline copies inside the encrypted DB

- Status: **accepted** (2026-12-08) — confirmed by the author at the architecture gate
- Deciders: author (at the architecture gate), idea-architect

## Context

Files are scans and photos of paper health documents (health certificate,
insurance card), the parent's signature image, and parent uploads. Volume is
small: about 2–3 files per child, ≤ 600 KB each after compression, so roughly
100 MB for a full season. Supabase Storage is not available (ADR-0003); the
author chose R2.

Facts (checked 2026-12-08): R2 Free gives 10 GB-month, 1 M class A and 10 M
class B operations, free egress; single PUT up to 5 GiB; presigned URLs work
only on `<account>.r2.cloudflarestorage.com`, need S3 API credentials (the
binding cannot sign), and browsers need a CORS policy
([pricing](https://developers.cloudflare.com/r2/pricing/),
[limits](https://developers.cloudflare.com/r2/platform/limits/),
[presigned URLs](https://developers.cloudflare.com/r2/api/s3/presigned-urls/),
[CORS](https://developers.cloudflare.com/r2/buckets/cors/)).

## Considered options

1. **Proxy through the Worker** using the R2 binding (`put` with the request
   stream, `get` streamed back).
2. Presigned PUT / GET URLs to R2 directly.

## Decision

**Option 1.**

- Upload: `PUT /api/v1/files/{documentId}`. The metadata row already exists
  (from the `document.register` sync mutation or `POST /parent/documents`) with
  the expected `byteSize` and `sha256`. The Worker checks the actor's right to
  that document, `Content-Length` ≤ 8 MiB and equal to `byteSize`, the
  content type in the allowlist (JPEG, PNG, PDF), and the **magic bytes** of the
  first chunk; it streams the body to R2 while hashing it, compares the hash,
  and marks the row `stored`. On mismatch the object is deleted and the row is
  marked `rejected`.
- Object key: `camps/{campId}/children/{childId}/{documentId}` — random UUIDs,
  no names. The camp prefix makes the retention purge one prefix delete.
- Download: `GET /api/v1/files/{documentId}` checks the policy (medic of the
  camp, or the parent link that uploaded it), writes an `audit_events` row, and
  streams the object with `Cache-Control: private, no-store`,
  `Content-Disposition: attachment` for PDFs, `X-Content-Type-Options: nosniff`.
- Bucket: private, created with **EU jurisdiction**; no public access, no
  `r2.dev` URL, no custom domain.
- Idempotency: a repeated PUT with the same bytes returns 200; different bytes
  for a `stored` document return 409.
- **On the device:** a photo taken in the app is stored as a BLOB inside the
  SQLCipher database (typically < 600 KB) until it is uploaded, so health
  documents are never written as plain files. After sync, medic devices also
  download the camp's documents into the same BLOB store (Wi-Fi or on request,
  150 MB cap per camp) for offline viewing (roadmap M6.3). Leaders never
  receive documents. The viewer renders from memory.
- Images are compressed on the device / in the browser before upload
  (≤ 1600 px long side, JPEG quality ≈ 0.7). Photos are re-encoded, which also
  strips EXIF location data.

## Consequences

- Positive: no S3 credentials exist at all (nothing to leak or rotate), no
  CORS, one origin, one authorisation path with an audit record per read.
- Positive: the parent form uploads to the same origin as the page.
- Negative: every byte passes through the Worker. At these sizes streaming
  costs little CPU, but each upload is a Worker request (fine at < 1,000 a day).
- Negative: no resumable uploads; a failed upload is retried whole from the
  outbox. Acceptable at ≤ 600 KB.

## Fallback

For large files or the AWS mapping: presigned PUT/GET with `aws4fetch` and a
scoped R2 API token (S3 on AWS), with a CORS policy for the web origin.

## Links

- [R2 pricing](https://developers.cloudflare.com/r2/pricing/)
- [Workers limits (request body, subrequests)](https://developers.cloudflare.com/workers/platform/limits/)
