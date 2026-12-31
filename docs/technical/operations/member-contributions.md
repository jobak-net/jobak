# Member job contributions: operations

Jobs members find on Find jobs elsewhere go into `jobs` as `origin = 'member'`, with `contributed_by` set to the member's `users.id` ([spec](../design-records/specs/2026-12-31-member-job-contributions.md), [flow 14](../../business/14-find-jobs-elsewhere.md)). There is no review screen; these are the operations.

## Removing a member's contributions

Close them and mark them removed, don't delete them:

```sql
UPDATE jobs SET is_active = false, is_relevant = false
 WHERE contributed_by = '<users.id>' AND origin = 'member';
```

Every reader already hides inactive jobs. `is_relevant = false` is what keeps them removed: sending the same link again refreshes a member job only while it is still relevant, so an expired job comes back and a removed one doesn't. Nor can the member who sent a removed job bring it back under another link or place: for them, the same title and company counts as a duplicate of it in any country (index from migration 036). Another member who finds the real listing isn't blocked; only the removed job's exact link is, for everyone. Links are stored without tracking parameters or a `#part`, so dressing one up differently doesn't help. A single job: the same, `WHERE apply_url = '<link>' AND origin = 'member'`. Deleting would fail on any job someone bookmarked or was scored on: `user_job_matches.job_id` has no `ON DELETE CASCADE`. A job a collector also found has become `origin = 'collector'` and is left alone.

The member's id is in `users` (by email or Clerk id). Deleting the account keeps their jobs and sets `contributed_by` to null, so remove them first if that's the reason.

## Seeing what came in

```sql
SELECT date_trunc('day', created_at) AS day, count(*) AS jobs, count(DISTINCT contributed_by) AS members
  FROM jobs WHERE origin = 'member'
 GROUP BY 1 ORDER BY 1 DESC LIMIT 14;
```

## Importing a search's CSV export

`scripts/db/contribute-csv.ts` sends a Find jobs elsewhere CSV export through the same use case as the page (same rules, same duplicate checks), as a given member:

```bash
pnpm tsx scripts/db/contribute-csv.ts <file.csv> <users.id> "<catalogue title>" <country code> --yes
```

It reads `DATABASE_URL` like the app. Staging and production share one database, so this writes to production. Without `--yes` it only counts what it would send.
