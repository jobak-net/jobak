import assert from "node:assert/strict";
import { test } from "node:test";

import { readCachedResearch, writeCachedResearch } from "@/frontend/modules/ai-tools/shared/lib/research-cache";
import type { ResearchResult } from "@/frontend/modules/ai-tools/shared/lib/run-research";

function memoryStorage(): Storage {
    const map = new Map<string, string>();
    return {
        getItem: (k: string) => map.get(k) ?? null,
        setItem: (k: string, v: string) => void map.set(k, v),
    } as unknown as Storage;
}

const base: ResearchResult = {
    job: { url: "https://j.com/1", title: "Dev", company: "Acme", posting: "x" },
    company: undefined,
    failed: [],
    scrapes: 1,
};

test("a clean result is cached", () => {
    const storage = memoryStorage();
    writeCachedResearch("k", base, storage);
    assert.deepEqual(readCachedResearch("k", storage), JSON.parse(JSON.stringify(base)));
});

test("a result with a lasting failure is cached", () => {
    const storage = memoryStorage();
    const result = { ...base, failed: [{ url: "https://a.com/x", message: "blocked", retryable: false }] };
    writeCachedResearch("k", result, storage);
    assert.deepEqual(readCachedResearch("k", storage), JSON.parse(JSON.stringify(result)));
});

test("a result with a transient failure is not cached, so Research again re-runs", () => {
    const storage = memoryStorage();
    writeCachedResearch("k", { ...base, failed: [{ url: "https://a.com/x", message: "busy", retryable: true }] }, storage);
    assert.equal(readCachedResearch("k", storage), null);
});
