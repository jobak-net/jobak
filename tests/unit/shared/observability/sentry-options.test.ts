import assert from "node:assert/strict";
import { test } from "node:test";

import { SAFE_HEADERS, scrubBreadcrumb, scrubEvent, scrubSpan, sentryOptions } from "@/shared/observability";

const DSN = "https://public@o0.ingest.de.sentry.io/0";

test("sentryOptions is null without a DSN, so Sentry never starts", () => {
  assert.equal(sentryOptions({}), null);
  assert.equal(sentryOptions({ NEXT_PUBLIC_SENTRY_DSN: "" }), null);
  assert.equal(sentryOptions({ NEXT_PUBLIC_SENTRY_DSN: "   " }), null);
});

test("NEXT_PUBLIC_SENTRY_ENABLED=false keeps Sentry off even with a DSN", () => {
  for (const value of ["false", "0", "no", "off", " FALSE "]) {
    assert.equal(sentryOptions({ NEXT_PUBLIC_SENTRY_DSN: DSN, NEXT_PUBLIC_SENTRY_ENABLED: value }), null, value);
  }
});

test("Sentry is on with a DSN when NEXT_PUBLIC_SENTRY_ENABLED is unset or true", () => {
  for (const value of [undefined, "", "true", "1", "yes", "on", "True"]) {
    assert.ok(sentryOptions({ NEXT_PUBLIC_SENTRY_DSN: DSN, NEXT_PUBLIC_SENTRY_ENABLED: value }), String(value));
  }
});

test("NEXT_PUBLIC_SENTRY_ENABLED=true without a DSN still leaves Sentry off", () => {
  assert.equal(sentryOptions({ NEXT_PUBLIC_SENTRY_ENABLED: "true" }), null);
});

test("a typo in NEXT_PUBLIC_SENTRY_ENABLED is an error, not a guess", () => {
  assert.throws(() => sentryOptions({ NEXT_PUBLIC_SENTRY_DSN: DSN, NEXT_PUBLIC_SENTRY_ENABLED: "flase" }), /NEXT_PUBLIC_SENTRY_ENABLED/);
});

test("sentryOptions sends no personal data and samples a tenth of traces", () => {
  const options = sentryOptions({ NEXT_PUBLIC_SENTRY_DSN: DSN });
  assert.ok(options);
  assert.equal(options.dsn, DSN);
  assert.equal(options.environment, "development");
  assert.equal(options.tracesSampleRate, 0.1);
  assert.equal("sendDefaultPii" in options, false, "SDK 11 has no sendDefaultPii; dataCollection decides");
  assert.equal(options.beforeSend, scrubEvent);
  assert.equal(options.beforeBreadcrumb, scrubBreadcrumb);
  assert.equal(options.beforeSendSpan, scrubSpan);
});

// SDK 11 collects bodies, IPs, cookies and query strings unless dataCollection says otherwise.
test("sentryOptions turns off every kind of data collection that could carry personal data", () => {
  const options = sentryOptions({ NEXT_PUBLIC_SENTRY_DSN: DSN });
  assert.ok(options);
  const collection = options.dataCollection;
  assert.equal(collection.userInfo, false);
  assert.equal(collection.cookies, false);
  assert.equal(collection.urlQueryParams, false);
  assert.deepEqual(collection.httpBodies, []);
  assert.deepEqual(collection.httpHeaders, { request: { allow: [...SAFE_HEADERS] }, response: false });
  assert.deepEqual(collection.genAI, { inputs: false, outputs: false });
  assert.deepEqual(collection.mcp, { inputs: false, outputs: false });
  assert.deepEqual(collection.graphQL, { document: false, variables: false });
  assert.equal(collection.databaseQueryData, false);
  assert.equal(collection.queues, false);
  assert.equal(collection.stackFrameVariables, false);
  assert.equal(collection.hostName, false);
});

test("sentryOptions names the deployment from NEXT_PUBLIC_APP_ENV", () => {
  assert.equal(sentryOptions({ NEXT_PUBLIC_SENTRY_DSN: DSN, NEXT_PUBLIC_APP_ENV: "staging" })?.environment, "staging");
});

test("scrubEvent drops the body, cookies, query string and credentials, keeping the rest", () => {
  const event = scrubEvent({
    type: undefined,
    request: {
      url: "https://jobak.net/api/v1/jobs?q=cv",
      data: "cv text",
      cookies: { session: "1" },
      query_string: "q=cv",
      headers: { authorization: "Bearer x", Cookie: "a=1", "user-agent": "ua", "x-clerk-auth-token": "t", "x-forwarded-for": "203.0.113.7", referer: "https://jobak.net/jobs?q=cv" },
    },
  });

  assert.equal(event.request?.url, "https://jobak.net/api/v1/jobs");
  assert.equal(event.request?.data, undefined);
  assert.equal(event.request?.cookies, undefined);
  assert.equal(event.request?.query_string, undefined);
  // An allow-list: an unknown credential header (x-clerk-auth-token) or an IP header never gets through.
  assert.deepEqual(event.request?.headers, { "user-agent": "ua", referer: "https://jobak.net/jobs" });
});

test("scrubEvent leaves an event with no request alone", () => {
  const event = { type: undefined, message: "boom" } as const;
  assert.deepEqual(scrubEvent({ ...event }), event);
});

// Found in a dev run: a navigation breadcrumb carried "/jobs?q=…" in `from` and `to`.
test("scrubBreadcrumb drops the query string from navigation and fetch breadcrumbs", () => {
  const navigation = scrubBreadcrumb({ category: "navigation", data: { from: "/jobs?q=cv", to: "/jobs?q=cv&page=2" } });
  assert.deepEqual(navigation?.data, { from: "/jobs", to: "/jobs" });

  const fetch = scrubBreadcrumb({ category: "fetch", data: { method: "GET", url: "/api/v1/jobs?q=cv", status_code: 200 } });
  assert.deepEqual(fetch?.data, { method: "GET", url: "/api/v1/jobs", status_code: 200 });
});

test("scrubBreadcrumb drops console breadcrumbs, which carry whatever was logged", () => {
  assert.equal(scrubBreadcrumb({ category: "console", message: "saving CV: …", data: { arguments: ["CV text"] } }), null);
});

test("scrubSpan drops query strings from the span name and its attributes", () => {
  const span = scrubSpan({
    trace_id: "t",
    span_id: "s",
    name: "GET /api/v1/jobs?q=cv",
    start_timestamp: 0,
    status: "ok",
    is_segment: false,
    attributes: { "url.full": "https://jobak.net/api/v1/jobs?q=cv", "url.query": "q=cv", "http.query": "?q=cv", "http.method": "GET" },
  });
  assert.equal(span.name, "GET /api/v1/jobs");
  assert.deepEqual(span.attributes, { "url.full": "https://jobak.net/api/v1/jobs", "http.method": "GET" });
});

test("scrubEvent drops query strings from error messages too", () => {
  const event = scrubEvent({ type: undefined, exception: { values: [{ type: "TypeError", value: "Failed to fetch https://jobak.net/api/v1/jobs?q=cv" }] } });
  assert.equal(event.exception?.values?.[0].value, "Failed to fetch https://jobak.net/api/v1/jobs");
});

// Found in a dev run: server spans record request headers, as arrays, and the referer carried "/jobs?q=…".
test("scrubSpan keeps only allowed header attributes, without query strings", () => {
  const span = scrubSpan({
    trace_id: "t",
    span_id: "s",
    name: "GET /manifest.webmanifest",
    start_timestamp: 0,
    status: "ok",
    is_segment: true,
    attributes: {
      "http.request.header.referer": ["https://jobak.net/jobs?q=cv"],
      "http.request.header.cookie": ["session=1"],
      "http.request.header.authorization": ["Bearer x"],
      "http.request.header.accept": ["*/*"],
      "http.request.header.x-forwarded-for": ["203.0.113.7"],
      "http.request.header.x-vercel-ip-city": ["Cairo"],
      "http.response.header.set-cookie": ["s=1"],
    },
  });
  assert.deepEqual(span.attributes, {
    "http.request.header.referer": ["https://jobak.net/jobs"],
    "http.request.header.accept": ["*/*"],
  });
});

// Found in review: the SDK puts request bodies and the client IP on spans.
test("scrubSpan drops bodies, IP addresses, AI and database payloads", () => {
  const span = scrubSpan({
    trace_id: "t",
    span_id: "s",
    name: "PUT /api/v1/ai-settings/key",
    start_timestamp: 0,
    status: "ok",
    is_segment: true,
    attributes: {
      "http.request.body.data": '{"apiKey":"sk-SECRET"}',
      "http.request.body.size": 40,
      "http.response.body.data": "{}",
      "user.ip_address": "203.0.113.7",
      "client.address": "203.0.113.7",
      "gen_ai.prompt": "CV text",
      "gen_ai.request.model": "x",
      "db.query.parameter.0": "secret",
      "http.method": "PUT",
    },
  });
  assert.deepEqual(span.attributes, { "http.request.body.size": 40, "http.method": "PUT" });
});

test("scrubEvent keeps only the user's id", () => {
  const event = scrubEvent({ type: undefined, user: { id: "u1", ip_address: "203.0.113.7", email: "a@b.c" } });
  assert.deepEqual(event.user, { id: "u1" });
});

// Found in review: Next's onRequestError hands Sentry the path with its query.
test("scrubEvent drops the query string from the Next.js request path", () => {
  const event = scrubEvent({ type: undefined, contexts: { nextjs: { request_path: "/jobs?q=cv", router_kind: "App Router" } } });
  assert.deepEqual(event.contexts?.nextjs, { request_path: "/jobs", router_kind: "App Router" });
});

test("a Telegram bot token in a URL is masked in spans, breadcrumbs and error messages", () => {
  const url = "https://api.telegram.org/bot123456789:AAH-secret_Token/sendMessage";
  const encoded = "https://api.telegram.org/bot123456789%3AAAH-secret_Token/sendMessage";

  const span = scrubSpan({
    name: `POST ${url}`,
    attributes: { "url.full": url, "http.url": encoded, "url.path": "/bot123456789:AAH-secret_Token/sendMessage" },
  } as unknown as Parameters<typeof scrubSpan>[0]);
  const breadcrumb = scrubBreadcrumb({ category: "fetch", data: { method: "POST", url } });
  const event = scrubEvent({ exception: { values: [{ type: "Error", value: `request to ${url} failed` }] } } as Parameters<typeof scrubEvent>[0]);

  const everything = JSON.stringify([span, breadcrumb, event]);
  assert.equal(everything.includes("AAH-secret_Token"), false, everything);
  assert.ok(everything.includes("/bot[redacted]/sendMessage"), "the rest of the URL stays readable");
});
