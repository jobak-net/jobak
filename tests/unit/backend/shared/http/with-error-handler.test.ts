import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";

import * as Sentry from "@sentry/nextjs";

import { ValidationError } from "@/backend/shared/exceptions";
import { withErrorHandler } from "@/backend/shared/http/middlewares/with-error-handler";
import type { RouteContext } from "@/backend/shared/types/middleware";

/*
 * The real SDK: `beforeSend` keeps each event and drops it, and the transport
 * sends nothing, so nothing leaves the machine.
 */
const events: Sentry.ErrorEvent[] = [];
Sentry.init({
  dsn: "https://public@o0.ingest.de.sentry.io/0",
  defaultIntegrations: false,
  // A transport that sends nothing, and no client reports: a dropped event would otherwise be reported to Sentry.
  sendClientReports: false,
  transport: () => ({ send: async () => ({}), flush: async () => true }),
  beforeSend(event) {
    events.push(event);
    return null;
  },
});

beforeEach(() => {
  events.length = 0;
});

function context(userId: string | null): RouteContext {
  return {
    request: new Request("https://jobak.net/api/v1/jobs"),
    params: {},
    user: null,
    body: undefined,
    query: undefined,
    trace: { userId },
  };
}

const failWith = (error: unknown) => async () => {
  throw error;
};

test("an unexpected error is answered 503 and reported with the route and the user", async () => {
  const response = await withErrorHandler("jobs.list")(context("u1"), failWith(new Error("db down")));
  await Sentry.flush(2000);

  assert.equal(response.status, 503);
  assert.equal(events.length, 1);
  assert.equal(events[0].tags?.route, "jobs.list");
  assert.equal(events[0].user?.id, "u1");
});

test("a signed-out request is reported with no user", async () => {
  await withErrorHandler("jobs.list")(context(null), failWith(new Error("db down")));
  await Sentry.flush(2000);

  assert.equal(events.length, 1);
  assert.equal(events[0].user, undefined);
});

test("an expected error is answered with its own status and not reported", async () => {
  const response = await withErrorHandler("jobs.list")(context("u1"), failWith(new ValidationError("bad query")));
  await Sentry.flush(2000);

  assert.equal(response.status, 400);
  assert.equal(events.length, 0);
});
