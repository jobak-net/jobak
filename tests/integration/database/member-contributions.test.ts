import assert from "node:assert/strict";
import { afterEach, describe, test } from "node:test";

import { getPool } from "@/backend/shared/database";

import { useTestDatabase } from "../../support/database";
import { seedJob } from "../../support/jobs";
import { createUser } from "../../support/users";

/**
 * 035: jobs carry where they came from (`origin`), who contributed a member
 * job (`contributed_by`), and a duplicate key the database computes, so the
 * same job listed on several sites goes in once.
 */
describe("member job contributions (035)", () => {
    useTestDatabase();

    afterEach(async () => {
        await getPool().query("DELETE FROM jobs");
    });

    async function key(title: string, company: string): Promise<string> {
        const result = await getPool().query<{ key: string }>("SELECT job_dedupe_key($1, $2) AS key", [title, company]);
        return result.rows[0]!.key;
    }

    /** Points the LinkedIn rotation at `title`, so the next call is sure to look for it. */
    async function aimAt(title: string): Promise<void> {
        await getPool().query(
            `UPDATE linkedin_post_cursor SET position = (
               SELECT n - 1 FROM (
                 SELECT title, row_number() OVER (ORDER BY field_value, sort_order) AS n FROM job_titles
               ) t WHERE title = $1)
             WHERE id = 1`,
            [title],
        );
    }

    test("a job is collected unless it says otherwise", async () => {
        const job = await seedJob();
        const { rows } = await getPool().query<{ origin: string }>("SELECT origin FROM jobs WHERE id = $1", [job.id]);
        assert.equal(rows[0]!.origin, "collector");
    });

    test("origin is collector or member, nothing else", async () => {
        const job = await seedJob();
        await assert.rejects(getPool().query("UPDATE jobs SET origin = 'other' WHERE id = $1", [job.id]), /check constraint/);
    });

    test("the duplicate key ignores case, punctuation, spacing and company suffixes", async () => {
        assert.equal(await key("Full-Stack Developer", "Rawaj Inc."), await key("full stack developer", "RAWAJ"));
        assert.equal(await key("Backend Engineer", "Acme Co"), await key("Backend  Engineer", "Acme"));
        assert.notEqual(await key("Backend Engineer", "Acme"), await key("Frontend Engineer", "Acme"));
    });

    test("the duplicate key keeps Arabic letters", async () => {
        assert.notEqual(await key("مطور ويب", "شركة النور"), await key("مطور تطبيقات", "شركة النور"));
    });

    test("every job gets its key, collected ones included", async () => {
        const job = await seedJob({ title: "QA Engineer", company: "Test Co" });
        const { rows } = await getPool().query<{ dedupe_key: string }>("SELECT dedupe_key FROM jobs WHERE id = $1", [job.id]);
        assert.equal(rows[0]!.dedupe_key, await key("QA Engineer", "Test Co"));
    });

    test("deleting the contributor keeps the job and drops the link", async () => {
        const userId = await createUser(`contributor-${Date.now()}`);
        const job = await seedJob();
        await getPool().query("UPDATE jobs SET origin = 'member', contributed_by = $2 WHERE id = $1", [job.id, userId]);
        await getPool().query("DELETE FROM users WHERE id = $1", [userId]);
        const { rows } = await getPool().query<{ origin: string; contributed_by: string | null }>(
            "SELECT origin, contributed_by FROM jobs WHERE id = $1",
            [job.id],
        );
        assert.equal(rows[0]!.origin, "member");
        assert.equal(rows[0]!.contributed_by, null);
    });

    test("LinkedIn posts only ever pick collected jobs", async () => {
        await aimAt("Software Engineer");
        const member = await seedJob({ title: "Software Engineer", company: "Member Co" });
        await getPool().query("UPDATE jobs SET origin = 'member' WHERE id = $1", [member.id]);
        const memberOnly = await getPool().query<{ id: string }>("SELECT id FROM next_linkedin_posts(1)");
        assert.equal(memberOnly.rows.length, 0, "the member job is not picked");

        await aimAt("Software Engineer");
        const collected = await seedJob({ title: "Software Engineer", company: "Collected Co" });
        const picked = await getPool().query<{ id: string }>("SELECT id FROM next_linkedin_posts(1)");
        assert.deepEqual(picked.rows.map((row) => row.id), [collected.id], "a collected job with that title is");
    });
});
