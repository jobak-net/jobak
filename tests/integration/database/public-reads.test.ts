import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { Client } from "pg";

import { GET as list } from "@/app/api/v1/(public)/job-board/route";
import type { JobBoardPage } from "@/shared/contracts/job-board";

import { useTestDatabase } from "../../support/database";
import { call } from "../../support/http";
import { seedJob } from "../../support/jobs";

/**
 * Job listings are public through Jobak's endpoints only (026). Supabase's REST
 * API reads as `anon` or `authenticated`; neither may see these tables.
 */
const TABLES = ["jobs", "companies", "sources", "regions"] as const;

describe("public reads are closed", () => {
    const db = useTestDatabase();

    /** How many rows `role` sees in `table`, or "refused" when it may not read it at all. */
    async function visibleRows(role: string, table: string): Promise<number | "refused"> {
        const client = new Client({ connectionString: db.url() });
        await client.connect();
        try {
            await client.query("BEGIN");
            // Supabase grants every new table to anon/authenticated by default
            // (plain Postgres doesn't), so grant it here as Supabase would:
            // what must then stop the read is RLS with no policy for the role.
            await client.query(`GRANT SELECT ON ${table} TO ${role}`);
            await client.query(`SET LOCAL ROLE ${role}`);
            const result = await client.query<{ n: string }>(`SELECT count(*) AS n FROM ${table}`);
            return Number(result.rows[0]!.n);
        } catch (error) {
            if ((error as { code?: string }).code === "42501") return "refused";
            throw error;
        } finally {
            await client.query("ROLLBACK").catch(() => undefined);
            await client.end();
        }
    }

    for (const role of ["anon", "authenticated"]) {
        test(`${role} cannot read jobs, companies, sources or regions`, async () => {
            await seedJob();
            for (const table of TABLES) {
                const seen = await visibleRows(role, table);
                assert.ok(seen === "refused" || seen === 0, `${role} sees ${seen} row(s) in ${table}`);
            }
        });
    }

    test("the public board still lists active jobs", async () => {
        const job = await seedJob({ title: "Data Analyst", company: "Board Co" });
        const response = await call<JobBoardPage>(list, { path: "/api/v1/job-board" });
        assert.equal(response.status, 200);
        assert.ok(JSON.stringify(response.body).includes(job.publicSlug), "the active job is listed");
    });
});
