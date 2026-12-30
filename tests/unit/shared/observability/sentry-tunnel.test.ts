import assert from "node:assert/strict";
import http from "node:http";
import { after, before, test } from "node:test";

import * as Sentry from "@sentry/nextjs";

import { MAX_ENVELOPE_BYTES, relayToSentry } from "@/shared/observability/tunnel";

/*
 * The browser's reports reach Sentry through /monitoring. A local server
 * stands in for Sentry's ingest and records what the relay sends it: the
 * envelope, and none of the visitor's headers (IP address, cookies, the page
 * they were on).
 */
let ingest: http.Server;
let dsn = "";
const received: { headers: http.IncomingHttpHeaders; body: string }[] = [];

before(async () => {
  ingest = http.createServer((request, response) => {
    let body = "";
    request.on("data", (chunk) => (body += chunk));
    request.on("end", () => {
      received.push({ headers: request.headers, body });
      response.end("{}");
    });
  });
  await new Promise<void>((resolve) => ingest.listen(0, "127.0.0.1", resolve));
  const { port } = ingest.address() as { port: number };
  dsn = `http://public@127.0.0.1:${port}/1`;
  process.env.NEXT_PUBLIC_SENTRY_DSN = dsn;
  Sentry.init({ dsn, defaultIntegrations: false, sendClientReports: false });
});

after(() => {
  ingest.close();
  delete process.env.NEXT_PUBLIC_SENTRY_DSN;
});

function envelope(): string {
  return [JSON.stringify({ dsn, sent_at: new Date().toISOString() }), JSON.stringify({ type: "event" }), JSON.stringify({ message: "it broke" })].join("\n");
}

function browserRequest(body: string, headers: Record<string, string> = {}): Request {
  return new Request("https://jobak.net/monitoring", {
    method: "POST",
    headers: {
      "content-type": "text/plain;charset=UTF-8",
      "content-length": String(Buffer.byteLength(body)),
      "x-forwarded-for": "203.0.113.7",
      "x-vercel-forwarded-for": "203.0.113.8",
      "cf-connecting-ip": "203.0.113.9",
      "user-agent": "Secret-Agent/1.0",
      referer: "https://jobak.net/jobs?q=secret-term",
      origin: "https://jobak.net",
      cookie: "__session=abc",
      ...headers,
    },
    body,
  });
}

test("the relay forwards the envelope and none of the visitor's headers", async () => {
  received.length = 0;
  const body = envelope();
  const response = await relayToSentry(browserRequest(body));

  assert.equal(response.status, 200);
  assert.equal(received.length, 1, "one envelope reached Sentry");
  assert.equal(received[0]!.body, body);
  const sent = JSON.stringify(received[0]!.headers);
  for (const secret of ["203.0.113.7", "203.0.113.8", "203.0.113.9", "Secret-Agent", "secret-term", "__session", "x-sentry-forwarded-for"]) {
    assert.equal(sent.includes(secret), false, `${secret} would have been sent: ${sent}`);
  }
});

test("an envelope over the size limit is refused before anything is sent", async () => {
  received.length = 0;
  const body = "x".repeat(MAX_ENVELOPE_BYTES + 1);
  const response = await relayToSentry(browserRequest(body));
  assert.equal(response.status, 413);
  assert.equal(received.length, 0);
});

test("with Sentry off, /monitoring is not there", async () => {
  received.length = 0;
  delete process.env.NEXT_PUBLIC_SENTRY_DSN;
  try {
    const response = await relayToSentry(browserRequest(envelope()));
    assert.equal(response.status, 404);
    assert.equal(received.length, 0);
  } finally {
    process.env.NEXT_PUBLIC_SENTRY_DSN = dsn;
  }
});

test("with NEXT_PUBLIC_SENTRY_ENABLED=false, /monitoring is not there even with a DSN", async () => {
  received.length = 0;
  process.env.NEXT_PUBLIC_SENTRY_ENABLED = "false";
  try {
    const response = await relayToSentry(browserRequest(envelope()));
    assert.equal(response.status, 404);
    assert.equal(received.length, 0);
  } finally {
    delete process.env.NEXT_PUBLIC_SENTRY_ENABLED;
  }
});
