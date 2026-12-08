# Zdravka — threat model

> Stage: ARCHITECT · Date: 2026-12-08 · Method: assets → trust boundaries →
> STRIDE per boundary → abuse cases. Every mitigation points to a roadmap task
> (`M<n>.<k>` in [`../03-roadmap.md`](../03-roadmap.md)). The engineer keeps
> `docs/security/checklist.md` (OWASP ASVS 5.0 L2) mapping each item to code
> and tests.

## 1. Scope and assumptions

- The product is designed **as if real data were in it**: health data of minors
  (GDPR art. 8 and 9). In this portfolio all data is fictional; that fact is a
  control in itself (T-30) but never a reason to skip one.
- In scope: the Expo app, the Worker (API, static pages, cron), Neon, R2, Expo
  Push / FCM, the build pipeline (GitHub Actions, EAS) and the developer machine.
- Out of scope: rooted or jailbroken devices, a compromised Cloudflare / Neon /
  Expo platform, physical coercion.
- No AI in the MVP ([ADR-0011](../adr/0011-ai-integration.md)); § 7 lists what
  changes if it is added.

## 2. Assets

| # | Asset | Sensitivity | Where |
|---|---|---|---|
| A1 | Children's health records: diary, doses, plans, allergies, conditions | **Special category, minors** | Neon, medic + leader devices |
| A2 | Health documents (certificate scans, insurance cards, signatures) | **Special category** | R2, medic devices (BLOBs) |
| A3 | Children's identity and guardian contacts (names, birth dates, phones) | Personal | Neon, devices |
| A4 | Parent link tokens | Bearer capability for A1–A3 of one child | Parents' browsers, share sheets; SHA-256 only on the server |
| A5 | Staff session tokens | Bearer access to whole camps | SecureStore on devices; `auth.sessions` |
| A6 | Invite tokens | Join a camp as leader or medic | QR on a medic's screen; SHA-256 on the server |
| A7 | SQLCipher key | Decrypts A1–A3 on a device | Keychain / Keystore (`THIS_DEVICE_ONLY`) |
| A8 | Database credentials (`zdravka_app`, owner) | Full data access | Hyperdrive config; GitHub secret (owner, migrations) |
| A9 | Cloudflare API token, `EXPO_TOKEN`, FCM service-account key, Better Auth secret, Turnstile secret | Infrastructure control | GitHub secrets, EAS credentials, Worker secrets |
| A10 | Android signing keystore | App identity | EAS credentials (+ author's backup) |
| A11 | Availability of reminders and of the record | Safety | Devices (local notifications), Neon |
| A12 | Free-tier quotas (requests, queries, storage, builds) | Cost / availability | Cloudflare, Neon, Expo |

## 3. Trust boundaries

```mermaid
flowchart LR
  subgraph TB1["TB1 · Device"]
    app["Expo app + SQLCipher DB"]
    os["OS: notifications, app switcher,<br/>backups, other apps"]
  end
  subgraph TB3["TB3 · Parent browser"]
    page["Static pages /f /r"]
  end
  subgraph CF["Cloudflare"]
    worker["Worker (API, cron)"]
    r2[("R2")]
  end
  neon[("Neon Postgres")]
  push["Expo Push / FCM"]
  subgraph TB7["TB7 · Build and secrets"]
    gh["GitHub Actions"]
    eas["EAS"]
    dev["Developer Mac"]
  end
  public(["Anyone on the internet"])

  app -- "TB2 · HTTPS, Bearer" --> worker
  page -- "TB3 · HTTPS, ParentLink" --> worker
  public -- "TB8 · public endpoints" --> worker
  worker -- "TB4 · Hyperdrive" --> neon
  worker -- "TB5 · R2 binding" --> r2
  worker -- "TB6 · push API" --> push --> app
  app --- os
  gh --> worker
  gh --> neon
  eas --> app
  dev --> gh
```

## 4. STRIDE per boundary

Legend: S spoofing · T tampering · R repudiation · I information disclosure ·
D denial of service · E elevation of privilege.

### TB1 — the device (lost phone, other apps, the OS)

| ID | STRIDE | Threat | Mitigation | Task |
|---|---|---|---|---|
| T-01 | I | Lost or stolen phone exposes the local DB | SQLCipher with a random 256-bit key in Keychain/Keystore `WHEN_UNLOCKED_THIS_DEVICE_ONLY`; startup asserts `PRAGMA cipher_version`; refuse to run without a device passcode. Android builds only: iOS in Expo Go cannot use SQLCipher → T-45 | M0.6, M1.5 |
| T-02 | I | Unlocked phone picked up by someone else | Biometric/passcode gate on start and after 5 min in background (Face ID is unavailable in Expo Go: there the lock relies on the passcode fallback or is skipped with a visible banner, T-45) | M1.5 |
| T-03 | I | App-switcher snapshot, screenshots, screen recording show health data | Blur cover on background; `FLAG_SECURE` on document screens (Android) | M1.5, M6.2 |
| T-04 | I | Lock-screen notifications reveal names or conditions | Notification text has counts and times only; test asserts no names in payloads | M3.3, M5.6 |
| T-05 | I | Backups copy the DB to cloud storage | Android `allowBackup: false`; in iOS builds a backup holds ciphertext only (key is device-only); in Expo Go the demo DB is plaintext and may be backed up (demo-only, T-45) | M0.6, M7.3 |
| T-06 | I | Documents written as plain files in the app sandbox or cache | Documents stored as BLOBs inside SQLCipher; camera temp files deleted after compression | M6.2 |
| T-07 | S/E | Another Android app intercepts an invite via a custom URL scheme | Invites are scanned in-app (camera), never opened through a URL scheme | M1.3 |
| T-08 | I | Data lingers on devices after the camp | Wipe 14 days after `ends_on` when the outbox is empty; on 403/410; on sign-out / account deletion (DB + key destroyed) | M6.5, M1.5 |
| T-09 | T | User edits the local DB to forge records | Server re-validates every mutation (zod, policies, composite FKs, append-only triggers); `received_at` is server time; `recorded_by` comes from the session, not the payload | M2.3 |
| T-10 | D (safety) | Reminders do not fire (no exact-alarm permission, iOS 64 limit, app not opened) | Rolling 48-request budget; permission flow with visible warning; safety-net "open the app" notification; background extension in the Android build, extension on app open on iOS (Expo Go); 48 h soak test | M3.3, M3.5, M8.5 |
| T-45 | I | iOS runs in Expo Go without encryption at rest; someone uses it with real data | Runtime mode detection; persistent *Nešifrovaný demo režim* banner; only demo camps can be created or joined in unencrypted mode; README and privacy policy say iOS is demo-only until an iOS build exists | M0.6, M1.5 |

### TB2 — app ↔ API

| ID | STRIDE | Threat | Mitigation | Task |
|---|---|---|---|---|
| T-11 | S | Stolen session token reused | TLS only; token in SecureStore; 60-day sliding expiry; session list + revoke; cookie cache off; verify whether Better Auth stores tokens hashed and document it | M1.1 |
| T-12 | E | IDOR: member of camp A reads or writes camp B (`campId` in body/query) | App-layer policy on every route (deny by default) **and** RLS as `zdravka_app` with FORCE RLS; composite FKs; tenant-isolation suite over every endpoint and table | M1.2, M1.4 |
| T-13 | E | Leader performs medic-only actions (edit child, triage inbox, read documents) | Role checks in policies + RLS `medic_camp_ids()`; change-log audience filter keeps inbox/documents off leader devices | M1.2, M2.2, M1.4 |
| T-14 | T | Mass assignment: client sets `recordedById`, `campId` of a referenced row, `status = stored` | zod `.strict()` contracts; server derives actor fields; composite FKs; column-level grants | M2.1, M2.3 |
| T-15 | T | Replayed or duplicated push batches create duplicate records | Client UUIDv7 ids, `ON CONFLICT DO NOTHING`, `applied_mutations` per `mutationId` | M2.3, M2.7 |
| T-16 | T | Client squats or overwrites another camp's UUID | `id_taken` rejection when an existing id belongs to another camp or author; UUIDs are random v7 | M2.3 |
| T-17 | R | "I never recorded that dose" | Append-only records with `recorded_by_id` + name snapshot from the session, device id, device and server timestamps; no update/delete | M2.3 |
| T-18 | D | Oversized or abusive sync payloads, request floods | Body limits (256 KiB JSON, 100 mutations); Rate Limiting bindings per user and IP; Hyperdrive and Worker quotas monitored | M1.6, M2.3 |
| T-19 | I | Revoked member keeps syncing | Revocation bumps state; server returns 403; device wipes the camp | M1.3, M2.4 |

### TB3 — parent browser ↔ API

| ID | STRIDE | Threat | Mitigation | Task |
|---|---|---|---|---|
| T-20 | S | Guessing parent link tokens | 256-bit tokens; SHA-256 lookup; identical response for unknown/revoked/expired; `RL_PARENT` per IP | M5.1, M5.4 |
| T-21 | I | Token leaks via logs, `Referer`, analytics, browser history sync | Token in URL fragment (never sent to servers); `Referrer-Policy: no-referrer`; no third-party scripts or analytics | M5.2, M5.7 |
| T-22 | I | Forwarded link lets a stranger read the report | Report needs the child's birth date (rate-limited); report only after publication; medic can revoke and reissue | M6.4 |
| T-23 | T | Declaration signed outside the legal window or for another child | Server-side date rule (departure day or day before, camp time zone) in `packages/domain`; RLS insert check binds submission to the link's child | M5.3, M5.4 |
| T-24 | T/I | XSS on parent pages steals the token from `location.hash` | Static pages, React escaping, no `dangerouslySetInnerHTML`; CSP with script hashes (no `unsafe-inline`), `frame-ancestors 'none'`; parent free text rendered as text in the app too | M5.7 |
| T-25 | T | Malicious upload (HTML/SVG disguised as image, huge files, zip bombs) | Allowlist JPEG/PNG/PDF checked against magic bytes; size ≤ 8 MiB matched to declared size and SHA-256; downloads with `nosniff`, `attachment` for PDF; images re-encoded on the client | M6.1, M5.2 |
| T-26 | D | Submission spam through a valid link | Rate limit per link and IP; idempotency key per submission; payload size caps | M5.4 |
| T-27 | I | Parent draft left on a shared phone | Draft in `localStorage` expires after 24 h and is cleared on submit; banner "draft saved on this phone" with a clear button | M5.2 |

### TB4 — Worker ↔ Neon

| ID | STRIDE | Threat | Mitigation | Task |
|---|---|---|---|---|
| T-28 | E | SQL injection | Prisma queries only; `$queryRaw` tagged templates only; lint bans `$queryRawUnsafe` / `$executeRawUnsafe` | M0.1 |
| T-29 | E | Runtime role can bypass RLS or run DDL | `zdravka_app` created with SQL (not `neon_superuser`), NOBYPASSRLS, owns nothing, DML grants per table; owner credentials only in migration contexts | M0.3, M1.2 |
| T-30 | I | Compromised Worker reads everything | Accepted residual risk (the Worker chooses the RLS actor). Reduced by: no service key, narrow SECURITY DEFINER functions with eligibility checks, fictional data only, secrets only in Cloudflare | M1.2 |
| T-31 | T | Stale reads from Hyperdrive cache break sync ordering | Hyperdrive caching disabled for this config | M0.5 |
| T-32 | I | Settings leak between requests on pooled connections | Only transaction-local `set_config(…, true)`; one transaction per request; test that a second request on the same connection sees no actor | M0.5, M1.4 |
| T-33 | D | Neon CU-hours or storage exhausted (load tests, demo spam) | Demo daily cap + 7-day purge; load tests only with the author's OK and short; check usage after each | M7.1, M8.2 |

### TB5 — Worker ↔ R2

| ID | STRIDE | Threat | Mitigation | Task |
|---|---|---|---|---|
| T-34 | I | Public object access | Private EU-jurisdiction bucket; no `r2.dev`, no custom domain, no presigned URLs, no S3 credentials exist | M6.1 |
| T-35 | E | Path manipulation into another camp's keys | Keys derived server-side from the `child_documents` row; clients send ids only | M6.1 |
| T-36 | R | Unnoticed document reads | `audit_events` row per download, readable by the medic | M6.1 |

### TB6 — Worker ↔ Expo Push / FCM

| ID | STRIDE | Threat | Mitigation | Task |
|---|---|---|---|---|
| T-37 | I | Health data in push payloads (stored by third parties, shown on lock screens) | Payloads: type + camp id + count only | M5.6 |
| T-38 | S | Someone sends pushes with a leaked push token | Expo "enhanced security" access token required; app treats every push as a hint and re-reads via the API | M5.6 |

### TB7 — build pipeline, secrets, developer machine

| ID | STRIDE | Threat | Mitigation | Task |
|---|---|---|---|---|
| T-39 | I | Secrets committed to the repo | `.dev.vars`/`.env` gitignored; `.example` files with names only; gitleaks in CI | M0.2 |
| T-40 | E | Over-privileged CI token | Cloudflare token scoped to Workers + Hyperdrive of one account; owner DB URL only in the migrate job; `EXPO_TOKEN` optional | M0.2, M7.3 |
| T-41 | T | Malicious dependency or config plugin | Lockfile, pinned versions, Dependabot, `npm audit --audit-level=high`, CodeQL; review native config plugins before adding | M0.2, M8.1 |
| T-42 | S | Lost Android keystore → updates impossible / impersonation | EAS-managed keystore + author's backup in a password manager; APK SHA-256 published in the README | M7.3 |

### TB8 — public endpoints (demo, landing)

| ID | STRIDE | Threat | Mitigation | Task |
|---|---|---|---|---|
| T-43 | D | Demo camp spam fills the database and quotas (cost abuse) | `RL_DEMO` per IP; daily cap in `app.provision_demo_camp`; Turnstile on the web-only demo; 1–7-day expiry purged by cron | M7.1, M7.2 |
| T-44 | I | Offensive or real personal data typed into public demos | Demo camps are private to their creator; web-only demo camps expire in 24 h; banner "fictional data only" | M7.1 |

## 5. Abuse cases

| Case | How it plays out | Where it is stopped |
|---|---|---|
| Ex-leader after a dispute | Keeps the phone, tries to read new records | Revocation → 403 → local wipe (T-19); even before sync, the leader never had documents or inbox (T-13) |
| Curious parent | Edits the link or replays requests to see another child | Token-bound scope, RLS `parent_scope()`, composite checks (T-20, T-23) |
| Forwarded link in a family chat | A relative opens the report | Birth-date check + rate limit (T-22) |
| Two leaders give the same dose offline | Both record *given* | Append-only; double-dose card until a `dose_review` entry (ADR-0008) |
| Bot hits the demo endpoint | Thousands of demo camps | Rate limit, daily cap, Turnstile, expiry (T-43) |
| Phone lost on a hike | Finder opens the app | Device passcode + biometric gate + SQLCipher (T-01, T-02) |
| Malicious "certificate" upload | SVG with script, or a 100 MB file | Magic bytes, allowlist, size, no inline rendering of PDFs (T-25) |

## 6. Privacy (GDPR) notes for a real deployment

- Roles: the camp organiser would be the controller; the app operator a
  processor (DPA needed). Legal basis: legal obligation under Act 258/2000 Sb.
  for the diary and declarations (art. 6(1)(c), art. 9(2)(h)/(i) to be
  confirmed by a lawyer).
- Minimisation: no staff e-mails or phones; no birth or insurance numbers
  (insurer code only); no IP addresses stored (salted hashes in logs only).
- Retention: server purge 6 months after the camp (§ 11(1)(e)); device wipe 14
  days after; demo data 1–7 days.
- Location: Neon Frankfurt, R2 EU jurisdiction. Workers process requests at the
  nearest edge; Expo Push / FCM receive no personal data.
- Transparency: privacy policy at `/privacy` and in the app; the report shows
  parents what was recorded.

## 7. LLM-specific risks (OWASP Top 10 for LLM applications)

Not applicable in the MVP: there is no model call. If the *later* certificate
pre-fill ([ADR-0011](../adr/0011-ai-integration.md)) is built, this section must
be extended before coding: LLM01 prompt injection through text in photographed
documents and parent free text; LLM02 sensitive information disclosure (health
data sent to a model provider); LLM05 improper output handling (suggestions
must be confirmed field by field); LLM10 unbounded consumption (per-camp token
budget, AI Gateway limits).

## 8. Accepted residual risks

| Risk | Why accepted |
|---|---|
| Compromised Worker bypasses RLS (T-30) | Inherent to a server-side RLS actor; mitigated by narrow functions and secrets hygiene |
| Anonymous accounts cannot be recovered | MVP trade-off ([ADR-0006](../adr/0006-auth-better-auth-device-accounts.md)); a second medic re-invites |
| Android exact alarms may be refused by the user | Made visible in the UI; cannot be forced |
| No remote push on iOS | No paid Apple account ([ADR-0009](../adr/0009-notifications-local-and-push.md)) |
| iOS (Expo Go) keeps the demo database unencrypted, without Face ID | Author's decision: no Xcode, no paid Apple account; fictional data and demo camps only; Android builds are fully protected ([ADR-0012](../adr/0012-on-device-data-protection.md)) |
| Rooted devices | Out of scope |
