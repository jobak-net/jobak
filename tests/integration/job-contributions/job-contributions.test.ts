import assert from "node:assert/strict";
import { afterEach, describe, test } from "node:test";

import { GET as getMe } from "@/app/api/v1/(account)/me/route";
import { POST as contribute } from "@/app/api/v1/(jobs)/job-contributions/route";
import { getPool } from "@/backend/shared/database";
import type { AccountStatus } from "@/shared/contracts/account";
import type { ContributedJob, JobContributionRequest, JobContributionResult } from "@/shared/contracts/job-contributions";

import { useTestDatabase } from "../../support/database";
import { call } from "../../support/http";
import { createUser } from "../../support/users";

/**
 * POST /api/v1/job-contributions: a member's search results into the shared
 * pool, as `origin = 'member'`, without ever touching a collected job.
 * (Auth is off in tests: every call is the local owner.)
 */
describe("job contributions", () => {
    useTestDatabase();

    afterEach(async () => {
        await getPool().query("DELETE FROM jobs");
    });

    let n = 0;
    const job = (overrides: Partial<ContributedJob> = {}): ContributedJob => ({
        title: "Full Stack Developer",
        company: `Company ${++n}`,
        location: "Cairo, Egypt",
        url: `https://example.com/jobs/${n}-${Math.random().toString(36).slice(2)}`,
        postedAt: null,
        salary: null,
        ...overrides,
    });

    const send = (jobs: ContributedJob[], overrides: Partial<JobContributionRequest> = {}) =>
        call<JobContributionResult & { code?: string }>(contribute, {
            method: "POST",
            path: "/api/v1/job-contributions",
            body: { search: { title: "Full Stack Engineer", country: "EG" }, site: "wuzzuf", jobs, ...overrides },
        });

    async function row(url: string) {
        const { rows } = await getPool().query<{
            origin: string;
            contributed_by: string | null;
            country_code: string | null;
            region_code: string | null;
            source: string | null;
            is_active: boolean;
            scraped_at: Date;
            public_slug: string | null;
        }>(
            `SELECT j.origin, j.contributed_by, j.country_code, r.country_code AS region_code, s.name AS source,
                    j.is_active, j.scraped_at, j.public_slug
               FROM jobs j LEFT JOIN regions r ON r.id = j.region_id LEFT JOIN sources s ON s.id = j.source_id
              WHERE j.apply_url = $1`,
            [url],
        );
        return rows[0] ?? null;
    }

    async function seedCollected(title: string, company: string, url: string, isActive = true, country: string | null = "EG") {
        await getPool().query(
            `INSERT INTO jobs (title, company, apply_url, is_active, is_relevant, country_code) VALUES ($1, $2, $3, $4, true, $5)`,
            [title, company, url, isActive, country],
        );
    }

    test("adds the jobs as the member's, with country, region and source", async () => {
        const me = (await call<AccountStatus>(getMe, { path: "/api/v1/me" })).body.user.id;
        const first = job();
        const response = await send([first, job()]);
        assert.equal(response.status, 200);
        assert.deepEqual(response.body, { received: 2, added: 2 });

        const saved = await row(first.url);
        assert.equal(saved?.origin, "member");
        assert.equal(saved?.contributed_by, me);
        assert.equal(saved?.country_code, "EG");
        assert.equal(saved?.region_code, "EG");
        assert.equal(saved?.source, "wuzzuf");
        assert.ok(saved?.public_slug, "it gets a public slug like any job");
    });

    test("a job elsewhere keeps no country", async () => {
        const abroad = job({ location: "San Francisco, CA" });
        await send([abroad]);
        assert.equal((await row(abroad.url))?.country_code, null);
    });

    test("drops jobs with no company, old ones and off-topic ones", async () => {
        const response = await send([
            job({ company: null }),
            job({ postedAt: "2 months ago" }),
            job({ title: "Data Scientist" }),
            job(),
        ]);
        assert.deepEqual(response.body, { received: 4, added: 1 });
    });

    test("never touches a collected job with the same link, even a closed one", async () => {
        const url = "https://example.com/collected/1";
        await seedCollected("Full Stack Developer", "Collected Co", url, false);
        const response = await send([job({ url, company: "Collected Co" })]);
        assert.equal(response.body.added, 0);
        const saved = await row(url);
        assert.equal(saved?.origin, "collector");
        assert.equal(saved?.is_active, false);
    });

    test("a contributed job sent again is kept alive, not added twice", async () => {
        const again = job();
        await send([again]);
        await getPool().query("UPDATE jobs SET scraped_at = now() - interval '10 days', is_active = false WHERE apply_url = $1", [
            again.url,
        ]);
        const response = await send([again]);
        assert.equal(response.body.added, 0);
        const saved = await row(again.url);
        assert.equal(saved?.is_active, true);
        assert.ok(Date.now() - saved!.scraped_at.getTime() < 60_000, "scraped_at moved to now");
    });

    test("a removed job stays removed when it is sent again", async () => {
        const removed = job();
        await send([removed]);
        // The removal procedure (docs/technical/operations/member-contributions.md).
        await getPool().query(
            "UPDATE jobs SET is_active = false, is_relevant = false WHERE apply_url = $1 AND origin = 'member'",
            [removed.url],
        );
        const response = await send([removed]);
        assert.equal(response.body.added, 0);
        assert.equal((await row(removed.url))?.is_active, false);
    });

    test("a removed job stays removed when it is sent under another link", async () => {
        const removed = job({ company: "Gone Co" });
        await send([removed]);
        await getPool().query(
            "UPDATE jobs SET is_active = false, is_relevant = false WHERE apply_url = $1 AND origin = 'member'",
            [removed.url],
        );
        const response = await send([job({ company: "Gone Co", url: "https://example.com/elsewhere/gone-co" })]);
        assert.equal(response.body.added, 0);
        const { rows } = await getPool().query("SELECT 1 FROM jobs WHERE dedupe_key = job_dedupe_key($1, $2)", [
            removed.title,
            "Gone Co",
        ]);
        assert.equal(rows.length, 1);
    });

    test("a removed job stays removed when its sender also changes the place", async () => {
        const removed = job({ company: "Moved Co" });
        await send([removed]);
        await getPool().query(
            "UPDATE jobs SET is_active = false, is_relevant = false WHERE apply_url = $1 AND origin = 'member'",
            [removed.url],
        );
        const response = await send([
            job({ company: "Moved Co", location: "Riyadh, Saudi Arabia", url: "https://example.com/elsewhere/moved-co" }),
        ]);
        assert.equal(response.body.added, 0);
    });

    test("another member's removed job blocks only its own link", async () => {
        const other = await createUser(`removed-member-${Date.now()}`);
        const removedUrl = "https://example.com/removed/real-co";
        await getPool().query(
            `INSERT INTO jobs (title, company, apply_url, country_code, origin, contributed_by, is_active, is_relevant)
             VALUES ('Full Stack Developer', 'Real Co', $1, 'EG', 'member', $2, false, false)`,
            [removedUrl, other],
        );
        assert.equal((await send([job({ company: "Real Co", url: removedUrl })])).body.added, 0);
        assert.equal((await send([job({ company: "Real Co" })])).body.added, 1);
    });

    test("a job that expired on its own can come back under another link", async () => {
        const expired = job({ company: "Back Co" });
        await send([expired]);
        await getPool().query("UPDATE jobs SET is_active = false WHERE apply_url = $1", [expired.url]);
        const response = await send([job({ company: "Back Co", url: "https://example.com/elsewhere/back-co" })]);
        assert.equal(response.body.added, 1);
    });

    test("links are stored clean, so tracking variations of one link are the same job", async () => {
        const first = await send([job({ company: "Clean Co", url: "https://Example.com/jobs/clean?utm_source=x#apply" })]);
        assert.equal(first.body.added, 1);
        assert.equal((await row("https://example.com/jobs/clean"))?.origin, "member");

        const again = await send([job({ company: "Clean Co", url: "https://example.com/jobs/clean?trk=feed" })]);
        assert.equal(again.body.added, 0);
        const { rows } = await getPool().query("SELECT apply_url FROM jobs WHERE apply_url LIKE '%/jobs/clean%'");
        assert.deepEqual(rows, [{ apply_url: "https://example.com/jobs/clean" }]);
    });

    test("a future posting date is stored as unknown", async () => {
        const future = job({ postedAt: "2099-01-01T00:00:00Z" });
        await send([future]);
        const { rows } = await getPool().query<{ posted_at_source: Date | null }>(
            "SELECT posted_at_source FROM jobs WHERE apply_url = $1",
            [future.url],
        );
        assert.equal(rows[0]?.posted_at_source, null);
    });

    test("a copy of an open collected job under another link is dropped", async () => {
        await seedCollected("Full-Stack Developer", "Rawaj Inc.", "https://example.com/collected/2");
        const response = await send([job({ title: "Full Stack Developer", company: "Rawaj" })]);
        assert.equal(response.body.added, 0);
    });

    test("the same job twice in one request goes in once", async () => {
        const response = await send([job({ company: "Twice Co" }), job({ company: "Twice Co" })]);
        assert.equal(response.body.added, 1);
    });

    test("duplicates with no country are caught too", async () => {
        const response = await send([
            job({ company: "Nowhere Co", location: "Remote" }),
            job({ company: "Nowhere Co", location: "Worldwide" }),
        ]);
        assert.equal(response.body.added, 1);
    });

    test("the same job in another country is a different job", async () => {
        await seedCollected("Full Stack Developer", "Global Co", "https://example.com/collected/3", true, "SA");
        const response = await send([job({ company: "Global Co" })]);
        assert.equal(response.body.added, 1);
    });

    test("a search title outside the catalogue is refused", async () => {
        const response = await send([job()], { search: { title: "Full Stack Developer of Things", country: "EG" } });
        assert.equal(response.status, 400);
        assert.equal(response.body.code, "validation");
    });

    test("a country outside the list is refused", async () => {
        const response = await send([job()], { search: { title: "Full Stack Engineer", country: "ZZ" } });
        assert.equal(response.status, 400);
    });
});
