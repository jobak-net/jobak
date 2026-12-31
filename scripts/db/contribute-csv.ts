#!/usr/bin/env node
/**
 * Sends a Find jobs elsewhere CSV export to the shared job pool, as a member's
 * contribution, through the same use case as the page: the same rules, the
 * same duplicate checks (docs/technical/operations/member-contributions.md).
 *
 *   node --conditions=react-server --import tsx scripts/db/contribute-csv.ts \
 *     <file.csv> <users.id> "<catalogue title>" <country code> [--yes]
 *
 * Without --yes it only counts what it would send. With it, it writes to the
 * database `DATABASE_URL` (or the app's own setting) points at: staging and
 * production share one, so that is production.
 */
import { readFileSync } from "fs";

import { JOB_CONTRIBUTION_MAX_JOBS, type ContributedJob } from "../../src/shared/contracts/job-contributions";

/** One parsed CSV row, by header. */
export type CsvRow = Record<string, string>;

/** RFC 4180 CSV: quoted fields may hold commas, line breaks and doubled quotes. A leading BOM is dropped. */
export function parseCsv(text: string): CsvRow[] {
    const source = text.replace(/^\uFEFF/, "");
    const records: string[][] = [];
    let record: string[] = [];
    let field = "";
    let quoted = false;

    for (let i = 0; i < source.length; i++) {
        const char = source[i]!;
        if (quoted) {
            if (char === '"' && source[i + 1] === '"') {
                field += '"';
                i++;
            } else if (char === '"') {
                quoted = false;
            } else {
                field += char;
            }
        } else if (char === '"') {
            quoted = true;
        } else if (char === ",") {
            record.push(field);
            field = "";
        } else if (char === "\n" || char === "\r") {
            if (char === "\r" && source[i + 1] === "\n") i++;
            record.push(field);
            records.push(record);
            record = [];
            field = "";
        } else {
            field += char;
        }
    }
    if (field !== "" || record.length > 0) {
        record.push(field);
        records.push(record);
    }

    const [header, ...rows] = records.filter((r) => !(r.length === 1 && r[0] === ""));
    if (!header) return [];
    return rows.map((row) => Object.fromEntries(header.map((name, i) => [name, row[i] ?? ""])));
}

/** A row of the export (Title, Company, Location, Posted, Salary, Site, Link) as a job, with its site. */
export function jobFromRow(row: CsvRow): { site: string; job: ContributedJob } {
    const orNull = (value: string | undefined) => (value?.trim() ? value.trim() : null);
    return {
        site: (row.Site ?? "").trim(),
        job: {
            title: (row.Title ?? "").trim(),
            company: orNull(row.Company),
            location: orNull(row.Location),
            url: (row.Link ?? "").trim(),
            postedAt: orNull(row.Posted),
            salary: orNull(row.Salary),
        },
    };
}

/** The jobs grouped by site, in requests of at most `JOB_CONTRIBUTION_MAX_JOBS`, as the page sends them. */
export function batchesBySite(rows: { site: string; job: ContributedJob }[]): { site: string; jobs: ContributedJob[] }[] {
    const bySite = new Map<string, ContributedJob[]>();
    for (const { site, job } of rows) bySite.set(site, [...(bySite.get(site) ?? []), job]);
    const batches: { site: string; jobs: ContributedJob[] }[] = [];
    for (const [site, jobs] of bySite) {
        for (let i = 0; i < jobs.length; i += JOB_CONTRIBUTION_MAX_JOBS) {
            batches.push({ site, jobs: jobs.slice(i, i + JOB_CONTRIBUTION_MAX_JOBS) });
        }
    }
    return batches;
}

async function main(): Promise<void> {
    const args = process.argv.slice(2);
    const yes = args.includes("--yes");
    const [file, userId, title, country] = args.filter((arg) => arg !== "--yes");
    if (!file || !userId || !title || !country) {
        console.error('Usage: contribute-csv.ts <file.csv> <users.id> "<catalogue title>" <country code> [--yes]');
        process.exit(2);
    }

    const { jobContributionSchema } = await import("../../src/backend/modules/job-contributions/validation/job-contribution-schema");
    const batches = batchesBySite(parseCsv(readFileSync(file, "utf-8")).map(jobFromRow));

    // Checked like the route checks a request; a batch that fails is reported, not sent.
    const requests = batches.flatMap(({ site, jobs }) => {
        const parsed = jobContributionSchema.safeParse({ search: { title, country }, site, jobs });
        if (parsed.success) return [parsed.data];
        console.error(`${site}: ${jobs.length} jobs refused by validation: ${parsed.error.issues[0]?.message}`);
        return [];
    });
    const total = requests.reduce((sum, request) => sum + request.jobs.length, 0);
    console.log(`${total} jobs from ${requests.length} requests (${new Set(requests.map((r) => r.site)).size} sites).`);

    if (!yes) {
        console.log("Dry run: nothing sent. Add --yes to send them.");
        return;
    }

    const { loadDotEnv } = await import("./env");
    loadDotEnv();
    const { getJobContributionsModule } = await import("../../src/backend/modules/job-contributions");
    const { getPool } = await import("../../src/backend/shared/database");

    let added = 0;
    for (const request of requests) {
        const result = await getJobContributionsModule().contribute.execute(userId, request);
        console.log(`${request.site}: ${result.added} of ${result.received} added`);
        added += result.added;
    }
    console.log(`Done: ${added} of ${total} jobs added to the pool.`);
    await getPool().end();
}

// Only as a script, never on import from a test.
const invokedPath = process.argv[1]?.replace(/\\/g, "/") ?? "";
if (/scripts\/db\/contribute-csv(\.ts)?$/.test(invokedPath)) {
    main().catch((error) => {
        console.error("\nImport failed:", error instanceof Error ? error.message : error);
        process.exit(1);
    });
}
