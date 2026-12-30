# Error tracking (Sentry)

Unexpected errors, on the server and in the browser, are sent to Sentry so they're seen and fixed rather than lost in a log. Sentry is off unless `NEXT_PUBLIC_SENTRY_DSN` is set, and off whenever `NEXT_PUBLIC_SENTRY_ENABLED=false`: a self-hosted install, or a build without a DSN, sends nothing. Setup steps for the hosted site: [pre-production checklist](pre-production.md#error-tracking-sentry-guide). Design: [the spec](../design-records/specs/2026-12-30-sentry.md).

## What is reported

| Where it fails | Who reports it | What the report carries |
|---|---|---|
| A route handler under `/api` (anything not a `BaseError`) | `withErrorHandler`, through `reportError` (`src/backend/shared/observability/`) | the route's label as the `route` tag, the user id when signed in |
| An MCP tool | `runTool` (`src/backend/modules/mcp/lib/run-tool.ts`), the same way | `mcp.<tool name>` as the `route` tag, the caller's id |
| A page, layout or server action on the server | Next's `onRequestError` (`src/instrumentation.ts`) | the route path |
| A page in the browser | the browser SDK (`src/instrumentation-client.ts`), and `error.tsx` / `global-error.tsx` for what their boundaries catch | the page path, the browser |

Expected errors (`BaseError`: validation, 401, 403, 404, rate limits) are answered and never reported. An error `withErrorHandler` turns into a 503 isn't rethrown, so it's reported once.

A tenth of requests also send performance traces (`tracesSampleRate: 0.1`). There is no session replay: it records screens, and screens show CVs.

## What is never collected

Sentry's SDK 11 collects everything by default: request and response bodies, IP addresses, cookies, every header, query strings, AI prompts and replies, database parameters. (Its old `sendDefaultPii` switch no longer exists.) `sentryOptions` sets `dataCollection` for every category, typed `ExhaustiveDataCollection` so an SDK update that adds one fails the type check until it's decided:

- no bodies (`httpBodies: []`), no user details or IP addresses (`userInfo: false`; the browser then asks Sentry not to infer the IP), no cookies, no query strings, no host name, no local variables in stack frames;
- request headers only from an allow-list (`SAFE_HEADERS`: user agent, accept, language, content type and length, referer), no response headers;
- no AI, MCP, GraphQL, database or queue payloads.

## What is removed first

Everything also goes through the scrubbing hooks in `src/shared/observability/sentry-options.ts` before it leaves, so a gap in the SDK's settings doesn't become a leak:

- **events** (`scrubEvent`): request body, cookies, query string, every header outside `SAFE_HEADERS` (and the query string of `referer`), everything about the user but the id, and query strings in error messages and in Next's `request_path`;
- **breadcrumbs** (`scrubBreadcrumb`): console breadcrumbs dropped (they carry whatever was logged); query strings removed from navigation and fetch URLs;
- **spans** (`scrubSpan`): query strings removed from names and attributes (`http.target`, `url.full`, the `referer` header); body content, the client address, `user.*`, `gen_ai.*`, database parameters, `*.query` attributes and every header outside `SAFE_HEADERS` dropped.

Wherever a URL is kept, a Telegram bot token in its path (`/bot123:…`, which the feedback notifier calls) becomes `/bot[redacted]`. The server also leaves calls to `api.telegram.org` untraced (`nativeNodeFetchIntegration`'s `ignoreOutgoingRequests`).

`tests/unit/shared/observability/sentry-sdk-privacy.test.ts` runs the real SDK against a local server and reads the envelopes it would send: a request carrying an API key and CV text in its body, an IP header, a cookie and a query string, and an outgoing call with a bot token in its path, leaves none of them. With both layers off, the same test fails on the key. A dev run with a local fake DSN, searching `/jobs?q=…` and throwing in the browser, confirmed the same for the browser side.

## How it's wired

- `src/instrumentation.ts` loads `src/sentry.server.config.ts` or `src/sentry.edge.config.ts` for the runtime. Each reads `NEXT_PUBLIC_SENTRY_DSN` and `NEXT_PUBLIC_APP_ENV` by name: Next only fills in `process.env.NEXT_PUBLIC_…` written out in full in browser code.
- Browser reports go to `/monitoring` on our own domain (`tunnel` in the browser setup), so ad blockers don't drop them. `src/app/monitoring/route.ts` forwards them with `relayToSentry` (`src/shared/observability/tunnel.ts`): a new request holding only the envelope, at most 1 MiB, for our own DSN, and 404 while Sentry is off. The SDK's own forwarder (`serveTunnelIntegration`) is not used, because it passes the visitor's IP address, user agent and referring page on to Sentry. On Vercel, Sentry's build step rewrites report requests to `/sentry-tunnel` and writes a route there when there is none; `src/app/sentry-tunnel/route.ts` is ours, with the same relay. `src/proxy.ts`'s matcher skips `/monitoring` and `/sentry-tunnel`, so sign-in never answers a report with a redirect.
- `next.config.ts` is wrapped in `withSentryConfig`. It uploads source maps only when `SENTRY_AUTH_TOKEN` is set at build time (with `SENTRY_ORG`, `SENTRY_PROJECT`) and deletes them from the output afterwards, so they're never served.
- `environment` is `NEXT_PUBLIC_APP_ENV` (`production`, `staging`…), or `development` when unset.

## Variables

| Variable | When | Secret |
|---|---|---|
| `NEXT_PUBLIC_SENTRY_DSN` | build time and runtime; unset means off | no: the browser needs it |
| `NEXT_PUBLIC_SENTRY_ENABLED` | build time and runtime; `false` turns Sentry off even with a DSN, unset or `true` leaves it to the DSN, anything else stops the server at startup | no |
| `SENTRY_ORG`, `SENTRY_PROJECT` | build time, for source maps | no |
| `SENTRY_AUTH_TOKEN` | build time only, for source maps | yes |

## Tests

- [`tests/unit/shared/observability/sentry-options.test.ts`](../../../tests/unit/shared/observability/sentry-options.test.ts): off without a DSN or with the switch off, the options, `dataCollection`, and every scrubbing rule.
- [`tests/unit/shared/observability/sentry-sdk-privacy.test.ts`](../../../tests/unit/shared/observability/sentry-sdk-privacy.test.ts): the real SDK end to end, as above.
- [`tests/unit/backend/shared/http/with-error-handler.test.ts`](../../../tests/unit/backend/shared/http/with-error-handler.test.ts) and [`tests/unit/backend/mcp/lib/run-tool-reporting.test.ts`](../../../tests/unit/backend/mcp/lib/run-tool-reporting.test.ts): the real SDK, its events caught and a transport that sends nothing; one report per unexpected error with the route and user, none for a `BaseError`.
- [`tests/unit/shared/observability/sentry-tunnel.test.ts`](../../../tests/unit/shared/observability/sentry-tunnel.test.ts): the relay against a local stand-in for Sentry: the envelope arrives, and no IP header, user agent, referer or cookie with it; too large is 413; off is 404.
- [`tests/unit/shared/routing/proxy-matcher.test.ts`](../../../tests/unit/shared/routing/proxy-matcher.test.ts): the tunnel paths skip the proxy, pages and API routes don't.
