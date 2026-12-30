import { POST as forward } from "@sentry/nextjs/tunnel";

import { sentryOptions } from "./sentry-options";

/**
 * Browser error reports are small (no session replay). Anything bigger is
 * refused, so /monitoring can't be used to push large bodies through us.
 */
export const MAX_ENVELOPE_BYTES = 1024 * 1024;

/**
 * POST /monitoring (and /sentry-tunnel, the path Sentry's build uses on
 * Vercel): forwards a browser report to Sentry.
 *
 * The SDK's own forwarder passes the visitor's IP address (as
 * `X-Sentry-Forwarded-For`), user agent and referring page on to Sentry. This
 * relay hands it a new request holding only the envelope, so Sentry sees our
 * server and nothing about the visitor. It accepts only envelopes for our own
 * DSN (the SDK checks), and answers 404 while Sentry is off.
 *
 * Guide: docs/technical/operations/error-tracking.md
 */
export async function relayToSentry(request: Request): Promise<Response> {
  if (!sentryOptions(process.env)) return new Response(null, { status: 404 });
  if (Number(request.headers.get("content-length")) > MAX_ENVELOPE_BYTES) return tooLarge();

  const body = await readCapped(request);
  if (!body) return tooLarge();

  return forward(
    new Request(request.url, {
      method: "POST",
      headers: { "content-type": "application/x-sentry-envelope", "content-length": String(body.byteLength) },
      body,
    }),
  );
}

function tooLarge(): Response {
  return new Response(null, { status: 413 });
}

/** The body, or null once it passes the limit (a missing or false content-length doesn't get past it). */
async function readCapped(request: Request): Promise<Uint8Array<ArrayBuffer> | null> {
  const reader = request.body?.getReader();
  if (!reader) return new Uint8Array(0);
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_ENVELOPE_BYTES) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const body = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return body;
}
