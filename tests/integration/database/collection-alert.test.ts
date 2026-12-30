import assert from "node:assert/strict";
import { afterEach, describe, test } from "node:test";

import { Client } from "pg";

import { getPool } from "@/backend/shared/database";

import { useTestDatabase } from "../../support/database";

/**
 * `collection_alert(now)` (029): what n8n's alert workflow sends to Telegram
 * every hour, or null when the pipeline is healthy. It runs as the collector.
 */
describe("the collection alert", () => {
    const db = useTestDatabase();

    afterEach(async () => {
        await getPool().query("DELETE FROM collection_runs");
    });

    /** Runs `sql` as jobak_collector, as n8n does. */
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

    // 10:30 UTC: not the daily hour.
    const NOON_ISH = "2026-12-28T10:30:00Z";
    // 08:30 UTC: the daily source check runs.
    const DAILY = "2026-12-28T08:30:00Z";

    interface Run {
        collector?: string;
        term?: string;
        found?: number;
        ok?: boolean;
        detail?: string;
        sources?: { source: string; ok: boolean; count: number }[] | null;
        minutesBefore: number;
        now?: string;
    }

    async function run(r: Run): Promise<void> {
        await getPool().query(
            `INSERT INTO collection_runs (collector, term, found, inserted, ok, detail, sources, ran_at)
             VALUES ($1, $2, $3, 0, $4, $5, $6::jsonb, $7::timestamptz - make_interval(mins => $8))`,
            [
                r.collector ?? "public",
                r.term ?? "Data Analyst",
                r.found ?? 5,
                r.ok ?? true,
                r.detail ?? "kept 5 in 900ms",
                r.sources === undefined ? null : JSON.stringify(r.sources),
                r.now ?? NOON_ISH,
                r.minutesBefore,
            ],
        );
    }

    const alert = async (now: string) =>
        (await asCollector<{ message: string | null }>("SELECT collection_alert($1::timestamptz) AS message", [now]))[0]!.message;

    test("the collector reads run logs and writes each source's outcome", async () => {
        await asCollector(
            `INSERT INTO collection_runs (collector, term, found, inserted, ok, sources)
             VALUES ('public', 'Designer', 2, 1, true, '[{"source":"remotive","ok":true,"count":2}]'::jsonb)`,
        );
        const rows = await asCollector<{ sources: unknown }>("SELECT sources FROM collection_runs WHERE term = 'Designer'");
        assert.deepEqual(rows[0]!.sources, [{ source: "remotive", ok: true, count: 2 }]);
    });

    test("a healthy hour says nothing", async () => {
        await run({ minutesBefore: 20 });
        await run({ collector: "private", term: "Nurse", minutesBefore: 50 });
        assert.equal(await alert(NOON_ISH), null);
    });

    test("a failed run in the last hour is reported with its term and detail", async () => {
        await run({ minutesBefore: 5 });
        await run({ term: "Backend Engineer", ok: false, found: 0, detail: "HTTP 401: Unauthorized", minutesBefore: 10 });
        const message = await alert(NOON_ISH);
        assert.match(message ?? "", /Backend Engineer/);
        assert.match(message ?? "", /HTTP 401: Unauthorized/);
    });

    test("a failure older than an hour was already reported", async () => {
        await run({ minutesBefore: 5 });
        await run({ term: "Backend Engineer", ok: false, found: 0, detail: "HTTP 401: Unauthorized", minutesBefore: 70 });
        assert.equal(await alert(NOON_ISH), null);
    });

    test("no collection run in six hours is reported", async () => {
        await run({ minutesBefore: 7 * 60 });
        assert.match((await alert(NOON_ISH)) ?? "", /No collection run in the last 6 hours/);
    });

    test("six hours of runs that found nothing is reported", async () => {
        await run({ found: 0, minutesBefore: 30 });
        await run({ found: 0, minutesBefore: 200 });
        assert.match((await alert(NOON_ISH)) ?? "", /found no jobs/);
    });

    describe("a source that stops finding jobs", () => {
        async function droppedSource(now: string): Promise<void> {
            // remotive found jobs three days ago, and nothing in the last day.
            await run({ now, minutesBefore: 3 * 24 * 60, sources: [{ source: "remotive", ok: true, count: 9 }, { source: "jobicy", ok: true, count: 4 }] });
            await run({ now, minutesBefore: 60 * 5, sources: [{ source: "remotive", ok: true, count: 0 }, { source: "jobicy", ok: true, count: 3 }] });
            await run({ now, minutesBefore: 20, sources: [{ source: "remotive", ok: false, count: 0 }, { source: "jobicy", ok: true, count: 2 }] });
        }

        test("is listed in the daily check", async () => {
            await droppedSource(DAILY);
            const message = (await alert(DAILY)) ?? "";
            assert.match(message, /remotive/);
            assert.doesNotMatch(message, /jobicy/);
        });

        test("is left out of the other hours", async () => {
            await droppedSource(NOON_ISH);
            assert.equal(await alert(NOON_ISH), null);
        });

        test("a source that never found anything is not news", async () => {
            await run({ now: DAILY, minutesBefore: 3 * 24 * 60, sources: [{ source: "bayt", ok: false, count: 0 }] });
            await run({ now: DAILY, minutesBefore: 20, sources: [{ source: "bayt", ok: false, count: 0 }] });
            assert.equal(await alert(DAILY), null);
        });
    });
});
