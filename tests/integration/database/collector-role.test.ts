import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { Client } from "pg";

import { getPool } from "@/backend/shared/database";

import { useTestDatabase } from "../../support/database";
import { seedJob } from "../../support/jobs";

/**
 * `jobak_collector` (027): the role n8n writes the pool with. It may add and
 * refresh job listings and log runs, and nothing else.
 */
describe("the collector role", () => {
    const db = useTestDatabase();

    /** Runs `sql` as jobak_collector in its own transaction, committing on success. */
    async function asCollector<T extends Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
        const client = new Client({ connectionString: db.url() });
        await client.connect();
        try {
            await client.query("BEGIN");
            await client.query("SET LOCAL ROLE jobak_collector");
            const result = await client.query<T>(sql, params);
            await client.query("COMMIT");
            return result.rows;
        } catch (error) {
            await client.query("ROLLBACK").catch(() => undefined);
            throw error;
        } finally {
            await client.end();
        }
    }

    const refused = (error: unknown) => (error as { code?: string }).code === "42501";

    const UPSERT = `INSERT INTO jobs (title, company, apply_url, job_type, scraped_at)
                    VALUES ($1, 'Acme', $2, 'remote', now())
                    ON CONFLICT (apply_url) DO UPDATE
                      SET title = EXCLUDED.title, scraped_at = now(), is_active = true`;

    test("the collector upserts a job on apply_url", async () => {
        const url = "https://example.com/apply/collector-upsert";
        await asCollector(UPSERT, ["Data Analyst", url]);
        await asCollector(UPSERT, ["Senior Data Analyst", url]);
        const rows = await getPool().query<{ title: string }>("SELECT title FROM jobs WHERE apply_url = $1", [url]);
        assert.deepEqual(rows.rows.map((r) => r.title), ["Senior Data Analyst"]);
    });

    test("the collector logs a run", async () => {
        await asCollector(
            "INSERT INTO collection_runs (collector, term, found, inserted, ok) VALUES ('public', 'Data Analyst', 3, 2, true)",
        );
        const rows = await getPool().query("SELECT 1 FROM collection_runs WHERE term = 'Data Analyst'");
        assert.equal(rows.rowCount, 1);
    });

    test("the collector reads sources and regions, and calls the target functions", async () => {
        const sources = await asCollector<{ n: string }>("SELECT count(*) AS n FROM sources");
        assert.ok(Number(sources[0]!.n) > 0);
        await asCollector("SELECT count(*) FROM regions");
        await asCollector("SELECT collect_targets_public(1)");
        await asCollector("SELECT collect_targets_private(60)");
        const cursor = await asCollector("SELECT * FROM get_feed_cursor()");
        assert.equal(cursor.length, 1);
    });

    test("the collector cannot read members' data or delete jobs", async () => {
        await seedJob();
        await assert.rejects(asCollector("SELECT 1 FROM user_job_matches"), refused);
        await assert.rejects(asCollector("SELECT 1 FROM user_preferences"), refused);
        await assert.rejects(asCollector("DELETE FROM jobs"), refused);
    });

    test("every scraper source key has a sources row", async () => {
        const keys = [
            "wuzzuf", "bayt", "talent", "forasna", "remoteok", "remotive", "weworkremotely",
            "himalayas", "jobicy", "arbeitnow", "greenhouse", "ashby", "workable", "workable_jobs",
        ];
        const rows = await getPool().query<{ name: string }>("SELECT name FROM sources WHERE name = ANY($1)", [keys]);
        assert.deepEqual(rows.rows.map((r) => r.name).sort(), [...keys].sort());
    });

    test("updated_at moves on update", async () => {
        const job = await seedJob();
        const read = async () =>
            (await getPool().query<{ updated_at: Date }>("SELECT updated_at FROM jobs WHERE id = $1", [job.id])).rows[0]!.updated_at;
        const before = await read();
        await new Promise((resolve) => setTimeout(resolve, 20));
        await getPool().query("UPDATE jobs SET title = 'Renamed' WHERE id = $1", [job.id]);
        assert.ok((await read()).getTime() > before.getTime());
    });

    test("expire_stale_jobs deactivates only stale active jobs", async () => {
        const stale = await seedJob({ title: "Stale" });
        const fresh = await seedJob({ title: "Fresh" });
        await getPool().query("UPDATE jobs SET scraped_at = now() - interval '31 days' WHERE id = $1", [stale.id]);
        const expired = await asCollector<{ n: number }>("SELECT expire_stale_jobs(30) AS n");
        assert.equal(Number(expired[0]!.n), 1);
        const rows = await getPool().query<{ id: string; is_active: boolean }>(
            "SELECT id, is_active FROM jobs WHERE id = ANY($1)",
            [[stale.id, fresh.id]],
        );
        const active = Object.fromEntries(rows.rows.map((r) => [r.id, r.is_active]));
        assert.equal(active[stale.id], false);
        assert.equal(active[fresh.id], true);
    });

    test("expire_stale_jobs refuses a window under one day, which would close every job", async () => {
        const job = await seedJob({ title: "Just collected" });
        for (const days of [0, -1, null]) {
            await assert.rejects(asCollector("SELECT expire_stale_jobs($1)", [days]), /p_days/);
        }
        const rows = await getPool().query<{ is_active: boolean }>("SELECT is_active FROM jobs WHERE id = $1", [job.id]);
        assert.equal(rows.rows[0]!.is_active, true);
    });

    test("an expired job upserted again is active with a newer updated_at", async () => {
        const url = "https://example.com/apply/collector-revive";
        await asCollector(UPSERT, ["Revived", url]);
        await getPool().query("UPDATE jobs SET scraped_at = now() - interval '40 days' WHERE apply_url = $1", [url]);
        await asCollector("SELECT expire_stale_jobs(30)");
        const before = await getPool().query<{ updated_at: Date; is_active: boolean }>(
            "SELECT updated_at, is_active FROM jobs WHERE apply_url = $1",
            [url],
        );
        assert.equal(before.rows[0]!.is_active, false);
        await new Promise((resolve) => setTimeout(resolve, 20));
        await asCollector(UPSERT, ["Revived", url]);
        const after = await getPool().query<{ updated_at: Date; is_active: boolean }>(
            "SELECT updated_at, is_active FROM jobs WHERE apply_url = $1",
            [url],
        );
        assert.equal(after.rows[0]!.is_active, true);
        assert.ok(after.rows[0]!.updated_at.getTime() > before.rows[0]!.updated_at.getTime());
    });

    test("set_feed_cursor stores what get_feed_cursor returns", async () => {
        const id = "11111111-1111-4111-8111-111111111111";
        const at = "2026-12-25T10:00:00.000Z";
        await asCollector("SELECT set_feed_cursor($1, $2)", [at, id]);
        const rows = await asCollector<{ updated_at: Date; job_id: string }>("SELECT * FROM get_feed_cursor()");
        assert.equal(rows[0]!.updated_at.toISOString(), at);
        assert.equal(rows[0]!.job_id, id);
    });
});
