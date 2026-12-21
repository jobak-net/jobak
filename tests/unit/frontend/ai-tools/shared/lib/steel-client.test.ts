import assert from "node:assert/strict";
import { test } from "node:test";

import { retrySteel, scrapePage, SteelError, STEEL_SCRAPE_URL } from "@/frontend/modules/ai-tools/shared/lib/steel-client";

function fakeFetch(status: number, body: unknown) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fn = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return new Response(JSON.stringify(body), { status });
  }) as unknown as typeof fetch;
  return { fn, calls };
}

test("sends the key and markdown format", async () => {
  const { fn, calls } = fakeFetch(200, {});
  await scrapePage("k", "https://a.com/jobs/1", { fetch: fn });

  assert.equal(calls[0].url, STEEL_SCRAPE_URL);
  assert.equal(calls[0].init.method, "POST");
  assert.equal((calls[0].init.headers as Record<string, string>)["steel-api-key"], "k");
  assert.deepEqual(JSON.parse(calls[0].init.body as string), {
    url: "https://a.com/jobs/1",
    format: ["markdown"],
    delay: 1500,
  });
});

test("maps the response", async () => {
  const { fn } = fakeFetch(200, {
    content: { markdown: "# Hi" },
    metadata: { title: "T", statusCode: 200, jsonLd: [{ "@type": "JobPosting" }] },
    links: [{ url: "https://a.com/about", text: "About" }],
  });
  assert.deepEqual(await scrapePage("k", "https://a.com/jobs/1", { fetch: fn }), {
    url: "https://a.com/jobs/1",
    title: "T",
    markdown: "# Hi",
    statusCode: 200,
    links: [{ url: "https://a.com/about", text: "About" }],
    jsonLd: [{ "@type": "JobPosting" }],
  });

  const empty = fakeFetch(200, {});
  assert.deepEqual(await scrapePage("k", "https://a.com", { fetch: empty.fn }), {
    url: "https://a.com",
    title: "",
    markdown: "",
    statusCode: null,
    links: [],
    jsonLd: [],
  });
});

test("maps errors", async () => {
  for (const [status, kind] of [
    [401, "bad-key"],
    [403, "bad-key"],
    [402, "no-credit"],
    [429, "rate-limited"],
    [500, "failed"],
  ] as const) {
    const { fn } = fakeFetch(status, {});
    await assert.rejects(scrapePage("k", "https://a.com", { fetch: fn }), (error: unknown) => {
      assert.ok(error instanceof SteelError);
      assert.equal(error.kind, kind);
      if (kind === "failed") assert.equal(error.status, 500);
      return true;
    });
  }

  const thrown = (async () => {
    throw new TypeError("offline");
  }) as unknown as typeof fetch;
  await assert.rejects(
    scrapePage("k", "https://a.com", { fetch: thrown }),
    (error: unknown) => error instanceof SteelError && error.kind === "network",
  );
});

test("retries only transient errors", () => {
  assert.equal(retrySteel(0, new SteelError("rate-limited")), true);
  assert.equal(retrySteel(1, new SteelError("network")), true);
  assert.equal(retrySteel(2, new SteelError("rate-limited")), false);
  assert.equal(retrySteel(0, new SteelError("bad-key")), false);
  assert.equal(retrySteel(0, new Error("x")), false);
});

test("ignores fields of the wrong type instead of crashing", async () => {
  const { fn } = fakeFetch(200, {
    content: { markdown: 5 },
    metadata: { title: { a: 1 }, statusCode: "200", jsonLd: { "@type": "JobPosting" } },
    links: "https://a.com/about",
  });
  assert.deepEqual(await scrapePage("k", "https://a.com", { fetch: fn }), {
    url: "https://a.com",
    title: "",
    markdown: "",
    statusCode: null,
    links: [],
    jsonLd: [],
  });
  const nul = fakeFetch(200, null);
  assert.equal((await scrapePage("k", "https://a.com", { fetch: nul.fn })).title, "");
});
