import assert from "node:assert/strict";
import { beforeEach, mock, test } from "node:test";

import * as Sentry from "@sentry/nextjs";
import { z } from "zod";

import type { PublicUser } from "@/backend/modules/auth/domain/entities/user.entity";
import { type RunDeps, runTool } from "@/backend/modules/mcp/lib/run-tool";
import { defineTool } from "@/backend/modules/mcp/tools/tool";
import { NotFoundError } from "@/backend/shared/exceptions";

// The real SDK: beforeSend keeps each event and drops it; the transport sends nothing.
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
    mock.method(console, "error", () => {});
});

const USER: PublicUser = { id: "u-1", email: null, fullName: null, createdAt: new Date(0) };
const deps: RunDeps = {
    caller: { authEnabled: false, currentUser: async () => USER, resolveUser: async () => null },
    enforce: async () => null,
};

const failingTool = (error: unknown) =>
    defineTool({
        name: "demo_tool",
        title: "Demo",
        description: "A tool for tests.",
        input: z.object({}),
        readOnly: true,
        group: "profile",
        run: async () => {
            throw error;
        },
    });

test("an unexpected tool failure is reported with the tool and the caller", async () => {
    await runTool(failingTool(new Error("db down")), {}, undefined, deps);
    await Sentry.flush(2000);

    assert.equal(events.length, 1);
    assert.equal(events[0].tags?.route, "mcp.demo_tool");
    assert.equal(events[0].user?.id, "u-1");
});

test("a Jobak error from a tool is not reported", async () => {
    await runTool(failingTool(new NotFoundError("No saved CV with that id")), {}, undefined, deps);
    await Sentry.flush(2000);

    assert.equal(events.length, 0);
});
