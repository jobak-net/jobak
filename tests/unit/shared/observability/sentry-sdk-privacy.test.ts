import assert from "node:assert/strict";
import { test } from "node:test";

import * as Sentry from "@sentry/nextjs";

import { sentryOptions } from "@/shared/observability";

/*
 * The real server SDK with Jobak's options, on a local HTTP server. The
 * transport records the envelopes the SDK would send — after every hook, in
 * the shape that goes over the wire — and sends nothing. Every trace is
 * sampled here so the request's span is always produced.
 */
const options = sentryOptions({ NEXT_PUBLIC_SENTRY_DSN: "https://public@o0.ingest.de.sentry.io/0" });
assert.ok(options);

const sent: string[] = [];

/*
 * A fake bot token, built from parts: the SDK sends a few source lines around
 * each stack frame, and a literal here would be found there rather than in
 * what the app sent. (In the app that line reads `bot${token}`.)
 */
const BOT_TOKEN = ["AAH", "secret_Token"].join("-");
Sentry.init({
  ...options,
  tracesSampleRate: 1,
  sendClientReports: false,
  transport: () => ({
    send: async (envelope: unknown) => {
      sent.push(JSON.stringify(envelope));
      return {};
    },
    flush: async () => true,
  }),
});

test("a request's body, IP address, query string and outgoing URL secrets never reach Sentry", async () => {
  // Loaded after init, so the SDK's HTTP instrumentation sees the server.
  const http = await import("node:http");
  const server = http.createServer((request, response) => {
    // Stands in for Telegram, whose API takes the bot token in the path.
    if (request.url?.startsWith("/bot")) return void response.end("{}");
    let body = "";
    request.on("data", (chunk) => (body += chunk));
    request.on("end", async () => {
      await fetch(`http://127.0.0.1:${port}/bot123456789:${BOT_TOKEN}/sendMessage`, { method: "POST" });
      Sentry.captureException(new Error("saving the key failed"));
      response.end("ok");
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as { port: number };

  await fetch(`http://127.0.0.1:${port}/api/v1/ai-settings/key?q=secret-term`, {
    method: "PUT",
    headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.7", cookie: "session=abc" },
    body: JSON.stringify({ provider: "openai", apiKey: "sk-SECRET-123", cv: "MY CV TEXT" }),
  });
  await new Promise((resolve) => setTimeout(resolve, 300));
  await Sentry.flush(2000);
  server.close();

  assert.ok(sent.some((envelope) => envelope.includes("saving the key failed")), "the error was sent");
  assert.ok(sent.some((envelope) => envelope.includes("\"type\":\"span\"")), "the request's span was sent");
  const everything = sent.join("\n");
  for (const secret of ["sk-SECRET-123", "MY CV TEXT", "203.0.113.7", "secret-term", "session=abc", BOT_TOKEN]) {
    assert.equal(everything.includes(secret), false, `${secret} would have been sent`);
  }
});
