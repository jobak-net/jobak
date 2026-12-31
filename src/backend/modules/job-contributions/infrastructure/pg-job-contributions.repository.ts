import "server-only";

import { transaction } from "@/backend/shared/database";

import type { JobContributionsRepository, NewMemberJob } from "../domain/job-contributions.repository";

/*
 * One job per statement, in one transaction, so a job is also checked against
 * the ones inserted just before it: the same job twice in a request goes in once.
 *
 *  - NOT EXISTS: an open job with the same title and company (`job_dedupe_key`,
 *    035) in the same country (null = null) under another link is already in
 *    the pool, collected or contributed. A member job that was removed
 *    (`origin = 'member' AND NOT is_relevant`, indexed in 036) also counts,
 *    in any country, but only for the member who sent it: they can't bring it
 *    back under another link or place, and it never blocks another member who
 *    finds the real listing (only its exact link stays blocked, by ON
 *    CONFLICT). A job that only expired can come back. The same link is left
 *    to ON CONFLICT.
 *  - ON CONFLICT: the link is already in the pool. A collected job is never
 *    touched, nor a member job that was removed (`is_relevant = false`, see
 *    docs/technical/operations/member-contributions.md); any other member job
 *    is kept alive.
 *  - `xmax = 0` is true only on a newly inserted row.
 */
const INSERT = `
  INSERT INTO jobs (title, company, location, apply_url, posted_at_source, salary_text, country_code, region_id,
                    job_type, source_id, origin, contributed_by, is_relevant, is_active, scraped_at)
  SELECT $1, $2, $3, $4, $5, $6, $7,
         (SELECT r.id FROM regions r WHERE r.country_code = $7),
         $8, (SELECT s.id FROM sources s WHERE s.name = $9),
         'member', $10, true, true, now()
   WHERE NOT EXISTS (
     SELECT 1 FROM jobs e
      WHERE e.dedupe_key = job_dedupe_key($1, $2)
        AND e.apply_url <> $4
        AND (   (e.is_active AND e.country_code IS NOT DISTINCT FROM $7)
             OR (e.origin = 'member' AND NOT e.is_relevant AND e.contributed_by = $10))
   )
  ON CONFLICT (apply_url) DO UPDATE
     SET scraped_at = now(), is_active = true
   WHERE jobs.origin = 'member' AND jobs.is_relevant
  RETURNING (xmax = 0) AS inserted`;

export class PgJobContributionsRepository implements JobContributionsRepository {
    async add(jobs: NewMemberJob[]): Promise<number> {
        return transaction(async (client) => {
            let added = 0;
            for (const job of jobs) {
                const result = await client.query<{ inserted: boolean }>(INSERT, [
                    job.title,
                    job.company,
                    job.location,
                    job.url,
                    job.postedAt,
                    job.salary,
                    job.countryCode,
                    job.jobType,
                    job.site,
                    job.contributedBy,
                ]);
                if (result.rows[0]?.inserted) added += 1;
            }
            return added;
        });
    }
}
