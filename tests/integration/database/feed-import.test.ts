import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";

import { Client } from "pg";

import { getPool } from "@/backend/shared/database";

import { useTestDatabase } from "../../support/database";
import { createUser } from "../../support/users";

/**
 * The self-hosted feed import (`deploy/n8n/import-jobak-feed.json`): its save
 * step, read from the shipped workflow and run as `jobak_collector`, the role
 * the import logs in with.
 */
describe("the feed import's save step", () => {
    const db = useTestDatabase();

    const workflow = JSON.parse(readFileSync("deploy/n8n/import-jobak-feed.json", "utf8")) as {
        nodes: { name: string; parameters?: { query?: string } }[];
    };
    const SAVE = workflow.nodes.find((node) => node.name === "Save jobs and cursor")?.parameters?.query ?? "";

    /** One feed page saved as the import saves it; no cursor, so the cursor stays put. */
    async function savePage(jobs: Record<string, unknown>[]): Promise<void> {
        const client = new Client({ connectionString: db.url() });
        await client.connect();
        try {
            await client.query("BEGIN");
            await client.query("SET LOCAL ROLE jobak_collector");
            await client.query(SAVE, [JSON.stringify(jobs), null, null, true, `page of ${jobs.length}`]);
            await client.query("COMMIT");
        } catch (error) {
            await client.query("ROLLBACK").catch(() => undefined);
            throw error;
        } finally {
            await client.end();
        }
    }

    const feedJob = (applyUrl: string, company: string) => ({
        title: "Full Stack Developer",
        company,
        location: "Cairo, Egypt",
        jobType: "onsite",
        description: "From the jobak.net feed",
        applyUrl,
        salaryText: null,
        postedAtSource: null,
        techStack: [],
        seniority: null,
        isRelevant: true,
        isActive: true,
        externalId: null,
        scrapedAt: new Date().toISOString(),
        source: "wuzzuf",
        countryCode: "EG",
    });

    test("the workflow has its save step", () => {
        assert.match(SAVE, /ON CONFLICT \(apply_url\) DO UPDATE/);
    });

    test("a feed job takes over a link a member contributed first, and new links go in as collected", async () => {
        const member = await createUser(`feed-import-member-${Date.now()}`);
        const contributed = "https://example.com/feed-import/contributed";
        const fresh = "https://example.com/feed-import/fresh";
        await getPool().query(
            `INSERT INTO jobs (title, company, apply_url, country_code, origin, contributed_by, is_active, is_relevant)
             VALUES ('Full Stack Developer', 'Feed Co', $1, 'EG', 'member', $2, true, true)`,
            [contributed, member],
        );

        await savePage([feedJob(contributed, "Feed Co"), feedJob(fresh, "Fresh Co")]);

        const { rows } = await getPool().query<{ apply_url: string; origin: string; contributed_by: string | null }>(
            "SELECT apply_url, origin, contributed_by FROM jobs WHERE apply_url = ANY($1) ORDER BY apply_url",
            [[contributed, fresh]],
        );
        assert.deepEqual(rows, [
            { apply_url: contributed, origin: "collector", contributed_by: null },
            { apply_url: fresh, origin: "collector", contributed_by: null },
        ]);
    });
});
