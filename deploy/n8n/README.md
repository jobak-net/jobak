# n8n workflows for self-hosted Jobak

`import-jobak-feed.json` copies jobak.net's shared job pool into your own Jobak database once an hour. It reads the public feed (`GET /api/v1/jobs/feed`) and writes straight to your Postgres as the `jobak_collector` role. It never calls your Jobak app, and it never holds an AI key: matching runs inside your Jobak, with each member's own key.

How it fits the whole pipeline: [docs/technical/features/job-pipeline.md](../../docs/technical/features/job-pipeline.md).

## What one run does

1. **Every hour**: the schedule trigger, in UTC.
2. **Set Config**: holds `JOBAK_FEED_URL` (`https://jobak.net`). It isn't a secret. Change it only to import from another Jobak instance.
3. **Read cursor**: reads where the last run stopped (`get_feed_cursor()`), microseconds included.
4. **Fetch feed pages**: asks for up to 500 jobs a page from that point, at most 10 pages a run (`MAX_PAGES = 10`). Whatever is left waits for the next run. If a request fails, the jobs from the pages before it are still saved.
5. **Save jobs and cursor**: one SQL statement does three things, so they all land or none do:
   - upserts the jobs, keyed by `apply_url`: a job you already have is updated, never duplicated;
   - moves the cursor;
   - logs the run in `collection_runs` (collector `feed`), the quiet ones and the failed ones too: `ok` is false and `detail` names the HTTP status when a request failed.

Jobs that closed upstream arrive with `isActive: false` and are closed here too. The feed carries no job ids, so your rows keep their own ids. `apply_url` is what ties a row to jobak.net's copy.

## Set it up

1. **Database.** Your database needs migrations up to `027_job_collector.sql`. That migration creates the `jobak_collector` role, which has no login of its own.
2. **A login for n8n.** Run this once as the database owner. Pick your own password and keep it in n8n only:

   ```sql
   CREATE ROLE jobak_n8n LOGIN PASSWORD '<a long random password>' IN ROLE jobak_collector;
   ```

   `jobak_n8n` can do only what `jobak_collector` can:
   - read, add and update jobs;
   - read sources and regions;
   - log runs;
   - call the cursor and expiry functions.

   It can't read members, their CVs or their keys.
3. **The credential in n8n.** Go to Credentials → New → Postgres, name it exactly **Jobak collector (Postgres)**, and fill in your database's host, port, database name, `jobak_n8n` and its password. On Supabase, use the pooler's host and turn SSL on.
4. **Import.** Go to Workflows → Import from file → `import-jobak-feed.json`. It needs a recent n8n 1.x. The Postgres nodes are version 2.5, which passes the job batch as one query parameter. Both Postgres nodes find the credential by its name. If n8n asks, pick it on each node.
5. **Try it once.** Click *Execute workflow*. Then check:

   ```sql
   SELECT collector, found, inserted, detail, ran_at FROM collection_runs WHERE collector = 'feed' ORDER BY ran_at DESC LIMIT 5;
   ```

6. **Turn it on.** Activate the workflow.

The first run starts from the beginning of the pool and takes 10 pages (up to 5,000 jobs). Later runs catch up hourly from there.

## When it fails

Look in `collection_runs` first: a failed run has `ok = false` and the status in `detail`.

| You see | It means |
|---|---|
| `404` from the feed | The instance you point at has the feed switched off (`JOBS_FEED_ENABLED` isn't `true` there). |
| `429` from the feed | More than 30 requests a minute from your IP. One run makes at most 10, so look for a second copy of the workflow. |
| `400` from the feed | The saved cursor no longer decodes. Reset it with `SELECT set_feed_cursor(NULL, NULL);` as the database owner; the next run starts over, and the upsert absorbs the repeats. |
| `permission denied` | The credential isn't logging in as a member of `jobak_collector`, or migration 027 isn't applied. |

## Rules for workflows in this folder

`tests/architecture/n8n-workflows.test.ts` checks every `*.json` here:

- it holds no secrets;
- it has one schedule trigger;
- each Postgres node uses a named credential, with no inline host or user.

For `import-jobak-feed.json`, it also checks the feed URL and the page limit.
