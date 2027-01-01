import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, test } from "node:test";

import { getPool } from "@/backend/shared/database";

import { useTestDatabase } from "../../support/database";

const MIGRATION = readFileSync(join(process.cwd(), "db/supabase/038_member_jobs_remote_workplace.sql"), "utf8");

/**
 * 038: member jobs saved before the workplace rule knew remote-only boards,
 * "Worldwide" and Wellfound's remote search had no workplace, so remote-only
 * members never saw them. The migration marks those remote.
 */
describe("marking member jobs from remote boards remote", () => {
    useTestDatabase();

    async function memberJob(url: string, location: string | null, origin = "member"): Promise<string> {
        const { rows } = await getPool().query<{ id: string }>(
            `INSERT INTO jobs (title, company, apply_url, location, job_type, is_active, is_relevant, origin)
             VALUES ('Frontend Developer', $1, $2, $3, NULL, true, true, $4)
             RETURNING id`,
            [`Company ${Math.random().toString(36).slice(2)}`, url, location, origin],
        );
        return rows[0]!.id;
    }

    async function workplace(id: string): Promise<string | null> {
        const { rows } = await getPool().query<{ job_type: string | null }>("SELECT job_type FROM jobs WHERE id = $1", [id]);
        return rows[0]!.job_type;
    }

    test("remote boards, worldwide places and Wellfound's placeless jobs become remote; the rest stay unknown", async () => {
        const himalayas = await memberJob("https://himalayas.app/companies/acme/jobs/frontend", "Germany");
        const remoteOk = await memberJob("https://remoteok.com/remote-jobs/123", null);
        const wwr = await memberJob("https://weworkremotely.com/remote-jobs/acme-frontend", "USA");
        const worldwide = await memberJob("https://www.workatastartup.com/jobs/1", "Worldwide");
        const wellfoundRemote = await memberJob("https://wellfound.com/jobs/1-frontend", null);
        const wellfoundCity = await memberJob("https://wellfound.com/jobs/2-frontend", "San Francisco");
        const cairo = await memberJob("https://www.linkedin.com/jobs/view/1", "Cairo, Egypt");
        const lookalike = await memberJob("https://nothimalayas.app.example.com/jobs/1", "Cairo, Egypt");
        const collected = await memberJob("https://himalayas.app/companies/acme/jobs/collected", "Germany", "collector");

        await getPool().query(MIGRATION);

        for (const id of [himalayas, remoteOk, wwr, worldwide, wellfoundRemote]) {
            assert.equal(await workplace(id), "remote");
        }
        for (const id of [wellfoundCity, cairo, lookalike, collected]) {
            assert.equal(await workplace(id), null);
        }
    });

    test("running it again changes nothing", async () => {
        await getPool().query(MIGRATION);
        await getPool().query(MIGRATION);
    });
});
