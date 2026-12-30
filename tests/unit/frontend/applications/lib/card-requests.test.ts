import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { createCardRequests } from "@/frontend/modules/applications/lib/card-requests";
import type { Application, ApplicationStage } from "@/shared/contracts/applications";

function card(jobId: string, stage: ApplicationStage = "saved"): Application {
    return { jobId, title: jobId, company: "Acme", location: "", link: "https://example.com", stage, stageChangedAt: null, appliedAt: null };
}

/** A request the test settles by hand. */
function deferred<T>() {
    let resolve!: (value: T) => void;
    let reject!: (reason: unknown) => void;
    const promise = new Promise<T>((res, rej) => ((resolve = res), (reject = rej)));
    return { promise, resolve, reject };
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("createCardRequests", () => {
    test("a card's second request starts only after its first has settled", async () => {
        const requests = createCardRequests([card("a")]);
        const first = deferred<Application>();
        const started: string[] = [];

        const one = requests.send("a", () => (started.push("first"), first.promise));
        const two = requests.send("a", async () => (started.push("second"), card("a", "interviewing")));
        await tick();
        assert.deepEqual(started, ["first"], "the server never sees them out of order");

        first.resolve(card("a", "applied"));
        assert.deepEqual(await one, { kind: "stale" });
        assert.deepEqual(await two, { kind: "ok", card: card("a", "interviewing") });
        assert.deepEqual(started, ["first", "second"]);
    });

    test("different cards don't wait for each other", async () => {
        const requests = createCardRequests([card("a"), card("b")]);
        const slow = deferred<Application>();
        void requests.send("a", () => slow.promise);
        const other = await requests.send("b", async () => card("b", "applied"));
        assert.equal(other.kind, "ok");
        slow.resolve(card("a", "applied"));
    });

    test("when both of a card's requests fail, it goes back to what the server last had", async () => {
        const requests = createCardRequests([card("a", "saved")]);
        const one = requests.send("a", async () => Promise.reject(new Error("offline")));
        const two = requests.send("a", async () => Promise.reject(new Error("offline")));

        assert.deepEqual(await one, { kind: "stale" });
        const outcome = await two;
        assert.equal(outcome.kind, "failed");
        assert.deepEqual(outcome.kind === "failed" && outcome.restore, card("a", "saved"));
    });

    test("a failure after a success goes back to the successful card", async () => {
        const requests = createCardRequests([card("a", "saved")]);
        void requests.send("a", async () => card("a", "applied"));
        const outcome = await requests.send("a", async () => Promise.reject(new Error("no")));
        assert.deepEqual(outcome.kind === "failed" && outcome.restore, card("a", "applied"));
    });

    test("a failed removal brings the card back; after a removal there is nothing to restore", async () => {
        const requests = createCardRequests([card("a", "offer")]);
        const failed = await requests.send("a", async () => Promise.reject(new Error("no")));
        assert.deepEqual(failed.kind === "failed" && failed.restore, card("a", "offer"));

        await requests.send("a", async () => null);
        const after = await requests.send("a", async () => Promise.reject(new Error("no")));
        assert.equal(after.kind === "failed" && after.restore, undefined);
    });
});
