# ADR-0006: Better Auth in the Worker with anonymous device accounts, QR invites and parent capability links

- Status: **accepted** (2026-12-08) — confirmed by the author at the architecture gate
- Deciders: author (at the architecture gate), idea-architect

## Context

Without Supabase the project needs its own authentication. The constraints:

- Staff (medic, leaders) use the mobile app, often offline for days. They need
  a long-lived session and must not be locked out at camp.
- Parents use the web pages a few times per season; accounts would be friction.
- A portfolio reviewer must get in with zero setup.
- **E-mail delivery needs a sending domain.** Cloudflare Email Service sends
  to arbitrary recipients only on Workers Paid (which the account now has) and
  from a domain onboarded to Cloudflare, which this project does not have; Resend Free needs a verified own
  domain ([Email Service pricing](https://developers.cloudflare.com/email-service/platform/pricing/),
  [Resend](https://resend.com/docs/knowledge-base/403-error-resend-dev-domain)).
- **Password hashing does not fit Workers Free CPU (10 ms)** — no longer a
  blocker since the account moved to Workers Paid, but passwords would still
  need reset e-mails and add a credential to leak. Better Auth's
  maintainers say Cloudflare's CPU time "isn't sufficient to hash and verify
  passwords" on Free; community measurements of native scrypt are 36–90 ms
  ([issue #969](https://github.com/better-auth/better-auth/issues/969),
  [issue #8860](https://github.com/better-auth/better-auth/issues/8860)).
- Data minimisation (GDPR): the medic's e-mail is not needed for the product.

## Considered options

| Option | Notes |
|---|---|
| **Better Auth, self-hosted, anonymous plugin + bearer plugin** | Library, not a service; Prisma adapter; anonymous sign-in with later account linking; bearer tokens for non-cookie clients; session listing and revocation; rate limiting with database storage. Latest 1.7.30 ([Prisma adapter](https://www.better-auth.com/docs/adapters/prisma), [anonymous](https://www.better-auth.com/docs/plugins/anonymous), [bearer](https://www.better-auth.com/docs/plugins/bearer), [sessions](https://www.better-auth.com/docs/concepts/session-management), [rate limit](https://www.better-auth.com/docs/concepts/rate-limit), [Workers guide](https://better-auth.com/docs/guides/cloudflare)) |
| Neon Auth (managed Better Auth) | GA, but Expo / React Native and anonymous sign-in are not listed; separate frontend + backend setups are "coming soon" ([roadmap](https://neon.com/docs/auth/roadmap)) |
| Better Auth with e-mail + password | Fits on Workers Paid; still needs reset e-mails (a sending domain) and stores a credential |
| Better Auth with e-mail OTP | Needs a sending domain (Cloudflare Email Service is available on Paid) |
| Own opaque-token sessions | Small, but "rolled our own auth" is a review smell without a strong reason |

## Decision

### Staff: anonymous device accounts

- `POST /api/auth/sign-in/anonymous` creates a user with `isAnonymous = true`;
  the app sends the display name to `/api/v1/me/profile`. No e-mail, phone or
  password is stored.
- Sessions use the **bearer plugin**: the token arrives in the `set-auth-token`
  header and is stored in `expo-secure-store` (`WHEN_UNLOCKED_THIS_DEVICE_ONLY`).
  Session lifetime **60 days, sliding** (`updateAge` 1 day). The cookie cache is
  off so a revoked session stops working on the next request.
- `advanced.database.generateId = "uuid"` so `auth.users.id` is a UUID equal to
  `public.profiles.id`; a trigger creates the profile.
- Rate limiting: Better Auth's limiter with `storage: "database"` and the client
  IP from `cf-connecting-ip`, plus the Cloudflare `RL_AUTH` binding
  (5 sign-ins per 60 s per IP).
- The app works offline with an expired session; only sync needs a valid one.
  If a session is expired or revoked, the outbox is kept and the user is told
  to re-join with an invite from the medic (anonymous accounts cannot sign in
  again). This is the main trade-off of the MVP.

### Joining a camp: QR invites

- A medic creates an invite (`POST /camps/{id}/invites`, online): a 256-bit
  token, stored as SHA-256, valid 24 h, one use by default, role `leader` or
  `medic`.
- The other phone scans the QR **inside the app** (expo-camera) and calls
  `/invites/redeem`. No custom URL scheme is used, because on Android another
  app can register the same scheme and intercept it, and iOS universal links
  need Associated Domains, which a free Apple account cannot use.
- A camp can have more than one medic; that is the MVP's recovery path.

### Parents: capability links

- One link per child: `https://<host>/f#t=<43-char base64url token>`; only
  `sha256(token)` is stored. The fragment is never sent to the server, so it
  does not appear in logs, `Referer` or analytics.
- The page sends `Authorization: ParentLink <token>`; the Worker resolves it
  with `app.parent_scope(hash)` and sets `app.parent_link_id` for RLS.
- Scope: that child's questionnaire, declaration, updates, own uploads, and
  the report after publication. The report additionally requires the child's
  birth date (protects against a forwarded link), rate-limited per link and IP.
- Links expire at the camp's purge date and can be revoked and reissued.
- High-entropy tokens are hashed with SHA-256, not a slow hash: brute force is
  infeasible at 256 bits, and SHA-256 fits the CPU budget.

### Account deletion

`POST /api/auth/delete-user` (guideline 5.1.1(v)) with a `before` hook that
refuses when the user is the last medic of an unclosed camp.

### Later (not MVP)

Link an anonymous account to e-mail OTP (`onLinkAccount`) once a sending
domain exists (Workers Paid is already on the account); passkeys.

## Consequences

- Positive: zero personal data for staff accounts, no e-mail vendor, no
  passwords to leak, CPU-cheap; the reviewer is in with one tap.
- Positive: Better Auth is a maintained library: sessions, revocation and rate
  limiting are not hand-written.
- Negative: losing the phone loses the account; another medic must re-invite.
  Acceptable for a two-week camp tool with at least two medics recommended;
  documented in the app.
- To verify in M1: whether Better Auth stores session tokens in plain form. If
  it does, a database leak would expose live sessions until they are revoked.
  Mitigations either way: 60-day expiry, revocation, and only `zdravka_app` can
  read `auth.*`. The threat model tracks it (T-11).
- Risk: `@better-auth/expo` targets Expo SDK 55. The app uses only the bearer
  token with its own SecureStore wrapper, so the Expo plugin is optional.

## Fallback

If Better Auth does not run within limits on Workers: own opaque-token
sessions (random 256-bit token, SHA-256 in `auth.sessions`, same API shape),
about one engineer-day.


## M0 outcome — spike C (2026-12-08)

**Worker side: works** (better-auth 1.7.30, Prisma adapter, Prisma 7.10.1).
Anonymous sign-in returns the session in `set-auth-token`; `get-session`
resolves it from `Authorization: Bearer …`; sign-out deletes the session row.
Integration tests run in workerd against Postgres 18.

Decisions and facts from the spike:

- `generateId: "uuid"` makes Better Auth omit ids on insert, so every `auth`
  table id has a database default (`gen_random_uuid()`).
- Better Auth 1.7 validates the Prisma schema at runtime; the `auth` models
  match the core tables, the anonymous plugin's `isAnonymous` and the
  database rate-limit table.
- **T-11 verified:** session tokens are stored raw in `auth.sessions`, and
  the bearer plugin by default also accepts the raw token. The Worker now uses
  `bearer({ requireSignature: true })`: only the HMAC-signed value works, so a
  copy of the table cannot be replayed without `BETTER_AUTH_SECRET`.
- `advanced.ipAddress.disableIpTracking: true` keeps IP addresses out of the
  database (Better Auth writes an empty string) but also disables Better
  Auth's own limiter. Sign-in is limited by the `RL_AUTH` binding instead
  (5 per minute per IP, tested); `rateLimit.enabled` is false.
- The app does not need `@better-auth/expo`: it stores the signed token with
  its own SecureStore wrapper.

**Devices: pending** — sign-in from the Android dev build (EAS) and from Expo
Go on the iPhone (roadmap M0.7).

## M1 outcome (2026-12-09, code phase)

- Sessions: 60 days, sliding (`updateAge` 1 day), cookie cache off, so a
  revoked session fails on the next request (T-19). `freshAge: 0`: a device
  account has no password to re-enter, so "fresh session" checks would only
  lock users out of account deletion.
- **Account deletion (US-22)** goes through Better Auth's `delete-user` with a
  `beforeDelete` hook that runs inside `withRequestContext` and refuses with
  `409 LAST_MEDIC` while the caller is the only active medic of an open,
  non-demo camp. The anonymous plugin's own deletion endpoint has no such
  guard and is disabled (`disableDeleteAnonymousUser`). Records the user wrote
  stay with the camp (`created_by_id SET NULL`, append-only medical records);
  the profile name is replaced by the membership snapshot.
- The app signs in during onboarding (create camp / join), not from a button;
  the token lives only in SecureStore and is deleted with the database on
  sign-out and account deletion.
- Rate limits are Cloudflare bindings (M1.6): `RL_AUTH` 5/min per IP on
  `/api/auth/*`, `RL_API` 300/min per IP and per user on every staff route,
  `RL_INVITE` 10/min per IP and per user on invite redemption.
  *Update M8 (security review N-2, N-4):* "per IP" means per network: the
  IPv4 address or the IPv6 /64. A network also opens at most 30 anonymous
  accounts in 24 h (`app.claim_network_quota`, 429 `quota_exceeded`).

## Links

- [Better Auth Expo integration](https://www.better-auth.com/docs/integrations/expo)
- [Better Auth e-mail OTP (later)](https://www.better-auth.com/docs/plugins/email-otp)
- [App Review Guidelines 5.1.1](https://developer.apple.com/app-store/review/guidelines/#data-collection-and-storage)
