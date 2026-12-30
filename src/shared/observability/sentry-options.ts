import type { Breadcrumb, ErrorEvent, ExhaustiveDataCollection, NodeOptions } from "@sentry/nextjs";

/** The span a `beforeSendSpan` hook receives; `@sentry/nextjs` does not re-export the type. */
type StreamedSpanJSON = Parameters<NonNullable<NodeOptions["beforeSendSpan"]>>[0];

/**
 * Sentry's settings, the same in the browser, on the server and at the edge.
 *
 * Sentry is off unless `NEXT_PUBLIC_SENTRY_DSN` is set, and off whenever
 * `NEXT_PUBLIC_SENTRY_ENABLED=false`: then this returns null and no
 * `Sentry.init` runs, so a self-hosted install sends nothing.
 * The DSN is public by design (the browser needs it); the auth token used to
 * upload source maps is not, and is only read at build time.
 *
 * Two layers keep personal data out: `dataCollection` stops the SDK collecting
 * it, and the `scrub*` hooks remove whatever still gets through.
 *
 * Guide: docs/technical/operations/error-tracking.md
 */
export interface SentryOptions {
  dsn: string;
  environment: string;
  tracesSampleRate: number;
  dataCollection: ExhaustiveDataCollection;
  beforeSend: typeof scrubEvent;
  beforeBreadcrumb: typeof scrubBreadcrumb;
  beforeSendSpan: typeof scrubSpan;
}

/**
 * The only request headers a report may carry: enough to tell browsers and
 * pages apart, nothing that identifies or authenticates anyone. An allow-list,
 * so a credential header nobody thought of (a provider's token header, an IP
 * header a host adds) is left out by default. `referer` is kept without its
 * query string.
 */
export const SAFE_HEADERS = ["user-agent", "accept", "accept-language", "content-type", "content-length", "referer"] as const;

const SAFE_HEADER_SET = new Set<string>(SAFE_HEADERS);

/**
 * What the SDK may collect. SDK 11 collects everything by default — request
 * and response bodies, IP addresses, cookies, every header, query strings, AI
 * prompts — so every category is set here. `ExhaustiveDataCollection` makes a
 * category added by a future SDK version a type error until it is decided.
 */
const DATA_COLLECTION: ExhaustiveDataCollection = {
  userInfo: false,
  cookies: false,
  httpHeaders: { request: { allow: [...SAFE_HEADERS] }, response: false },
  httpBodies: [],
  urlQueryParams: false,
  graphQL: { document: false, variables: false },
  genAI: { inputs: false, outputs: false },
  mcp: { inputs: false, outputs: false },
  databaseQueryData: false,
  queues: false,
  hostName: false,
  stackFrameVariables: false,
  frameContextLines: 5,
};

const TRUE_VALUES = new Set(["true", "1", "yes", "on"]);
const FALSE_VALUES = new Set(["false", "0", "no", "off"]);

/**
 * The switch: `NEXT_PUBLIC_SENTRY_ENABLED=false` turns Sentry off on an
 * install that has a DSN (a self-hosted copy built from the same settings).
 * Unset means on, so the hosted site needs only its DSN. A typo throws, like
 * `AUTH_ENABLED`: the server fails at startup rather than quietly picking.
 */
function sentrySwitch(raw: string | undefined): boolean {
  const value = raw?.trim().toLowerCase();
  if (!value || TRUE_VALUES.has(value)) return true;
  if (FALSE_VALUES.has(value)) return false;
  throw new Error(`NEXT_PUBLIC_SENTRY_ENABLED must be "true" or "false" (got "${raw}").`);
}

export function sentryOptions(env: Record<string, string | undefined>): SentryOptions | null {
  const dsn = env.NEXT_PUBLIC_SENTRY_DSN?.trim();
  if (!sentrySwitch(env.NEXT_PUBLIC_SENTRY_ENABLED) || !dsn) return null;

  return {
    dsn,
    // The same switch the rest of the app uses to tell deployments apart (see site.ts).
    environment: env.NEXT_PUBLIC_APP_ENV?.trim() || "development",
    tracesSampleRate: 0.1,
    dataCollection: DATA_COLLECTION,
    beforeSend: scrubEvent,
    beforeBreadcrumb: scrubBreadcrumb,
    beforeSendSpan: scrubSpan,
  };
}

/**
 * Removes what a report must never carry: the request body (CV text, cover
 * letters, AI keys being saved), cookies, query strings (search terms),
 * headers outside the allow-list, and everything about the user but their id.
 * The path, the stack and the browser — what makes an error fixable — stay.
 */
export function scrubEvent<E extends ErrorEvent>(event: E): E {
  for (const exception of event.exception?.values ?? []) {
    if (exception.value) exception.value = stripQuery(exception.value);
  }

  if (event.user) event.user = event.user.id === undefined ? {} : { id: event.user.id };

  const nextjs = event.contexts?.nextjs as Record<string, unknown> | undefined;
  if (nextjs && typeof nextjs.request_path === "string") nextjs.request_path = stripQuery(nextjs.request_path);

  const request = event.request;
  if (!request) return event;

  delete request.data;
  delete request.cookies;
  delete request.query_string;

  if (request.url) request.url = request.url.split(/[?#]/)[0];

  if (request.headers) {
    request.headers = Object.fromEntries(
      Object.entries(request.headers)
        .filter(([name]) => SAFE_HEADER_SET.has(name.toLowerCase()))
        .map(([name, value]) => [name, stripQuery(value)]),
    );
  }

  return event;
}

/**
 * A query string inside any text: "?q=cv&page=2" in "/jobs?q=cv&page=2". Only
 * the `key=value` form, so an ordinary question mark in a message survives.
 */
const QUERY_STRING = /\?[^\s#"'=?&]+=[^\s#"']*/g;

/**
 * A Telegram bot token, which its API takes in the path: "/bot123:AAH…/sendMessage"
 * (the colon may arrive encoded). The feedback notifier calls it from the server.
 */
const BOT_TOKEN = /\/bot\d+(?::|%3A)[\w-]+/gi;

/** Drops query strings and masks secrets carried in URL paths. */
function stripQuery(text: string): string {
  return text.replace(QUERY_STRING, "").replace(BOT_TOKEN, "/bot[redacted]");
}

/**
 * Breadcrumbs, the trail of what happened before an error. Navigation and
 * fetch breadcrumbs carry full URLs, so search terms; console breadcrumbs carry
 * whatever was logged, so they are dropped.
 */
export function scrubBreadcrumb(breadcrumb: Breadcrumb): Breadcrumb | null {
  if (breadcrumb.category === "console") return null;

  if (breadcrumb.data) {
    breadcrumb.data = Object.fromEntries(
      Object.entries(breadcrumb.data).map(([key, value]) => [key, typeof value === "string" ? stripQuery(value) : value]),
    );
  }
  if (breadcrumb.message) breadcrumb.message = stripQuery(breadcrumb.message);

  return breadcrumb;
}

/**
 * Span attributes that carry content rather than shape: bodies (their size
 * stays), the client's address, AI prompts and replies, database parameters.
 */
const CONTENT_ATTRIBUTE = /^(?:http\.(?:request|response)\.body\.(?!size$)|user\.|client\.address|gen_ai\.|db\.query\.parameter\.|mcp\.(?:request|response)\.)/;

/**
 * Performance spans: names and URL attributes carry query strings, server
 * spans record request headers (`http.request.header.referer` is the previous
 * page's full URL) as lists of strings, and the SDK can attach bodies and the
 * client's IP address.
 */
export function scrubSpan(span: StreamedSpanJSON): StreamedSpanJSON {
  span.name = stripQuery(span.name);
  span.attributes = Object.fromEntries(
    Object.entries(span.attributes)
      .filter(([key]) => !key.endsWith(".query") && !CONTENT_ATTRIBUTE.test(key) && isAllowedHeaderAttribute(key))
      .map(([key, value]) => [key, stripQueryIn(value)]),
  );
  return span;
}

/** Header attributes (`http.request.header.<name>`) only for allowed request headers; never response headers. */
function isAllowedHeaderAttribute(key: string): boolean {
  const match = key.match(/^http\.(request|response)\.header\.(.+)$/);
  if (!match) return true;
  return match[1] === "request" && SAFE_HEADER_SET.has(match[2].toLowerCase());
}

function stripQueryIn(value: unknown): unknown {
  if (typeof value === "string") return stripQuery(value);
  if (Array.isArray(value)) return value.map((item) => (typeof item === "string" ? stripQuery(item) : item));
  return value;
}
