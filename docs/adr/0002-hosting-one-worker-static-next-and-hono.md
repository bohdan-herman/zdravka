# ADR-0002: One Cloudflare Worker — Hono API + Next.js 16 static export

- Status: **accepted** (2026-12-08) — confirmed by the author at the architecture gate
- Deciders: author (at the architecture gate), idea-architect

## Context

The server side has two jobs:

1. A JSON API for the mobile app (sync push/pull, files, invites, demo) and for
   the parent pages.
2. A few public web pages: the landing page with the video and APK link, the
   parent questionnaire / declaration form (`/f`), the parent report (`/r`),
   the privacy policy and a demo entry.

Hosting is Cloudflare (author's decision). The usual way to run Next.js
on Workers is `@opennextjs/cloudflare`. Workers Free gives **10 ms CPU per
request**; Paid ($5/month per account, which this account has) gives 30 s by default
([limits](https://developers.cloudflare.com/workers/platform/limits/)). None of
the web pages needs server rendering: every page's data is behind a capability
token that the page reads from the URL fragment and sends to the API from the
browser.

## Decision drivers

1. Low CPU per request (the account is on Workers Paid, but cheap requests keep
   latency and cost down).
2. A mainstream React stack for the web part (Next.js App Router, React,
   TypeScript, Tailwind 4) with an upgrade path to server rendering.
3. Same origin for pages and API (no CORS, simpler CSP).
4. A lean, fast API for the mobile hot path.
5. Portability to AWS.

## Considered options

| Option | Notes |
|---|---|
| **A. One Worker: Hono API on `/api/*` + Next.js static export as Workers Static Assets** | Static asset requests are free and do not invoke the Worker; `run_worker_first: ["/api/*"]` routes the API ([static assets billing](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/), [assets config](https://developers.cloudflare.com/workers/static-assets/binding/)). Next.js `output: 'export'` supports App Router, Server Components at build time and Client Components; it does not support request-time features (proxy, server actions, cookies, headers config, ISR) ([static exports](https://nextjs.org/docs/app/guides/static-exports)) |
| B. Next.js on Workers via OpenNext, API as route handlers | Supported: `@opennextjs/cloudflare` 1.20.20 (2026-12-04) supports all Next 16 minors; `proxy.ts` only experimental since 1.20.3; ISR needs R2 + D1/DO caches ([OpenNext](https://opennext.js.org/cloudflare), [releases](https://github.com/opennextjs/opennextjs-cloudflare/releases), [caching](https://opennext.js.org/cloudflare/caching)). Every mobile API call would go through Next's router; SSR CPU is likely to exceed 10 ms on Free |
| C. Two Workers (OpenNext web + Hono API) with a service binding | Clean split, but two deploys and still SSR CPU for pages that need no SSR |
| D. Hono API + a Vite SPA | Leanest, but gives up Next.js conventions and the later path to SSR through OpenNext |

## Decision

**Option A.** One Worker named `zdravka`:

- `apps/web` is a Next.js 16 (16.5.x at M0) app with `output: 'export'`; its
  `out/` directory is the Worker's static assets.
- `apps/api` is the Worker entry: a Hono router for `/api/v1/*`, Better Auth at
  `/api/auth/*`, and a `scheduled()` handler for the single Cron Trigger.
- `assets.run_worker_first = ["/api/*"]`; everything else is served as a static
  file without invoking the Worker.
- Security headers for static pages come from a `_headers` file generated at
  build time. Because Next.js inlines bootstrap scripts, a post-build step
  computes SHA-256 hashes of inline scripts for the CSP (no `unsafe-inline` for
  scripts); API responses get headers from Hono middleware.
- Next.js `cacheComponents` and `partialPrefetching` are off (not supported with
  static export). `next/image` uses `unoptimized` (no Cloudflare Images cost).

## Consequences

- Positive: page views cost no Worker requests or CPU; the API is a small
  bundle with a fast cold start; same origin for everything.
- Positive: the API is plain Hono and moves to AWS Lambda / ECS unchanged; the
  pages move to S3 + CloudFront.
- Negative: no SSR, so no server-rendered personalised pages and no Next.js
  server actions in this project. That is fine here: no page needs them,
  because every page's data sits behind a capability token.
- Negative: the CSP-hash build step is custom code that needs a test.
- Next.js security release scheduled for 2026-12-15 applies to the build
  toolchain only (no Next server at runtime), but the project still pins
  patched versions ([announcement](https://nextjs.org/blog/upcoming-nextjs-security-release-december-2026)).

## Fallback

If a page later needs request-time rendering (for example an organiser web
app with server components), move `apps/web` to OpenNext (option C) behind a
service binding; the API Worker is unaffected. The facts for that path are
verified above.


## M0 notes (2026-12-08)

- **Hono 4.13.23, not 5.0.0.** Hono 5 was published on the day of M0, inside
  pnpm's 24-hour `minimumReleaseAge` guard. The API uses only APIs that are
  unchanged in 5 (checked against its migration guide); the upgrade is a
  routine dependency update.
- **CSP for the static export** (`apps/web/scripts/headers.ts`): every page
  gets its own `script-src` with the SHA-256 hashes of its inline scripts. The
  404 page can appear at any path, so the catch-all `/*` rule carries the union
  of all pages' hashes and each page detaches it and sets its own. Local
  `wrangler dev` keeps both headers, and so does the deployed preview
  (checked 2026-12-08); the browser enforces the intersection, which equals
  the page's own policy (checked: no violations).
- The theme attribute is set by `/theme.js`, a same-origin render-blocking
  script, instead of an inline script, so our own code needs no hash.
- Next.js is pinned to 16.5.1; the security release announced for 2026-12-15
  is applied when it ships.

## Links

- [Workers limits](https://developers.cloudflare.com/workers/platform/limits/) ·
  [Worker size limit change, 2026-09-04](https://developers.cloudflare.com/changelog/post/2026-09-04-increased-worker-size-limit/)
- [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/)
- [Next.js 16.5](https://nextjs.org/blog/next-16-5) ·
  [proxy.ts](https://nextjs.org/docs/app/api-reference/file-conventions/proxy)
- [OpenNext troubleshooting (per-request clients, size)](https://opennext.js.org/cloudflare/troubleshooting)
