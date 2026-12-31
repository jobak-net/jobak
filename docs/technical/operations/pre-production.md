# Jobak — pre-production checklist

What is still open before `staging` is merged into `main` and jobak.net goes live, plus what can wait. Rewritten 2026-12-27 with only open items, each checked against the code that day. The previous list, with its history and the reasoning behind finished items, is [archived](../archive/pre-production-until-2026-12.md).

Each item says who can close it:

- **config**: an account, a dashboard or a secret only the owner can reach;
- **decide**: a product or legal call;
- **code**: a change in this repository.

## 1. Before merging `staging` into `main`

### Database

- [ ] **config: back up the production database** before migrating anything.
- [ ] **config: bring production up to date.** Run `pnpm db:migrate supabase --dry-run` against it, read the list, then apply it.
      - **`017_clerk_auth.sql` is destructive**: it deletes every existing `users` row and everything that cascades from it. Check whether production has already run it before applying it.
      - **`026`–`030`**: `026` closes database-level public reads on `jobs`, `companies`, `sources` and `regions`. `027` adds the `jobak_collector` role. `028` stops `anon` and `authenticated` calling the older `SECURITY DEFINER` functions ([database](../backend/database.md)). `029` logs each source's count per run and adds the collection alert. `030` moves any Groq key still only in `groq_api_key_encrypted` into `ai_keys_encrypted` and drops the old column; deploy the app from this branch with it, since older code still reads that column.
      - **`032`** adds `user_job_matches.application_stage` and `stage_changed_at` for the [applications tracker](../features/applications-tracker.md). Run it before deploying the app that reads them: without it, the tracker and the overview's applications summary show an empty board.
- [ ] **config: after `028`**, check that the company enrichment and LinkedIn posting workflows, if you still run them outside this repo, work as `service_role`.
- [ ] **config: turn off the Supabase Data API** on staging, then production, after checking that nothing reads through `/rest/v1/`.

### Job pipeline ([guide](../features/job-pipeline.md))

- [ ] **config: the login user** `jobak_n8n` (`IN ROLE jobak_collector`) in Jobak's database. It is the only n8n login there: n8n's own data lives in a separate Supabase project.
- [ ] **config: clean up, if they exist**: an `n8n_app` role or `n8n` schema created earlier in Jobak's staging database are unused leftovers from before n8n got its own project. Drop them.
- [ ] **config: the scraper on Vercel** (private repo `jobak-net/jobak-scraper`), with `SCRAPER_SECRET`, `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID` (a bot from @BotFather and your chat id; the scraper sends the collection alert, because Hugging Face blocks `api.telegram.org`).
- [ ] **config: n8n on the Hugging Face Space**:
      - n8n's own database: a Supabase project of its own, with the login `n8n_app` confined to its `n8n` schema, and the Space's `DB_POSTGRESDB_*` secrets pointing at it (steps in the scraper repo's `n8n/README.md`);
      - `N8N_ENCRYPTION_KEY` on the Space;
      - the credentials "Jobak collector (Postgres)" and "Jobak scraper (secret header)", the second with `SCRAPER_SECRET`;
      - the scraper repo's four workflows (`n8n/`), with the scraper's URL in the Set Config of both collect workflows and the alert;
      - **the alert** (`n8n/alert.json`): no Telegram credential in n8n; it posts to the scraper's `/api/alert` with the scraper credential. Delete any old "Jobak alerts (Telegram)" credential. Run it once by hand to check it ends at "Anything to report?" (healthy) or that a message arrives;
      - an uptime ping every 5 minutes, so the Space doesn't sleep.
- [ ] **config: `JOBS_FEED_ENABLED=true` on jobak.net only.** Unset, the feed answers 404, the right default for self-hosted installs.
- [ ] **config: first run on staging.** One collection run puts jobs on the board, the dashboard's Refresh scores them with your own key, and the `refresh_job_matches` MCP tool works.

### Feedback alerts

- [ ] **config: `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID` on the production deployment**: the same bot and chat as the collection alert. Each feedback submission is then sent to that chat as plain text (category, page, message, the reply address if one was given). Unset, feedback is only stored, which is right for self-hosted installs. Send one from `/feedback` to check it arrives. A failed alert is logged as `[feedback] stored, but the team alert failed` and the submission still succeeds.

### Error tracking (Sentry) ([guide](error-tracking.md))

- [ ] **config: the Sentry project, in the EU region.** At sentry.io, create an organization with its data stored in the EU (Frankfurt; it can't be moved later), then a Next.js project. Leave Session Replay off.
- [ ] **config: on Vercel, for production and staging**: `NEXT_PUBLIC_SENTRY_DSN` (the project's DSN; set at build time, like every `NEXT_PUBLIC_*` value), `SENTRY_ORG`, `SENTRY_PROJECT`, and `SENTRY_AUTH_TOKEN` (an organization auth token; it only uploads source maps during the build and is never sent to the browser). Unset DSN, or `NEXT_PUBLIC_SENTRY_ENABLED=false`, means Sentry is off; leave the switch unset on Vercel.
- [ ] **config: no IP addresses**: Sentry → Project Settings → Security & Privacy → turn on *Prevent Storing of IP Addresses*. The app already sends none; this keeps it so if that ever changes.
- [ ] **config: an alert rule**: Sentry → Alerts → "a new issue is created", by email.
- [ ] **check after deploy**: break something on purpose on staging (for example a page that throws) and see the issue arrive with a readable stack trace and no query string in its URL.

### Sign-in (Clerk)

- [ ] **config: the production instance**: `npx -y clerk@latest deploy --mode agent --domain jobak.net`.
- [ ] **config: keys per environment**: `CLERK_SECRET_KEY` plus `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` (or `CLERK_PUBLISHABLE_KEY`). With sign-in on and either missing, the app refuses to start rather than opening up.
- [ ] **config: the webhook**: Clerk Dashboard → Webhooks → `https://jobak.net/api/v1/webhooks/clerk`, events `user.created`, `user.updated` and `user.deleted`, and set `CLERK_WEBHOOK_SIGNING_SECRET`. Without `user.deleted`, a deleted account's preferences, matches and saved keys outlive it.
- [ ] **config: Paths**: sign-in `/login`, sign-up `/register`, so links in Clerk's emails land on our pages.
- [ ] **config: MCP**: `MCP_RESOURCE_URL=https://jobak.net/api/mcp`. Register it in the Clerk Dashboard (Agents → MCP servers) with *Include Audience* and *Allow public clients to connect* on. Without the variable every MCP request fails; the web app is unaffected ([MCP server](../features/mcp-server.md#deploy-on-vercel)).

### Build settings

- [ ] **config: `NEXT_PUBLIC_APP_ENV=production` on the production build**, set at build time: `NEXT_PUBLIC_*` values are fixed during `next build`. Nothing else lets search engines in, and unset means "don't index" (`src/frontend/shared/config/site.ts`).
- [ ] **config: check after the first production deploy.** `curl https://jobak.net/robots.txt` should show `Allow: /` and `Sitemap: https://jobak.net/sitemap.xml`, `/sitemap.xml` should list the public pages, and the page should carry `<meta name="robots" content="index, follow">`. Staging should show the opposite, with an empty sitemap.

### Member job contributions ([spec](../design-records/specs/2026-12-31-member-job-contributions.md))

- [ ] **config: apply migration `035_member_job_contributions.sql`** to the shared database before the code that reads `jobs.origin` deploys. Additive; it rewrites `jobs` once, a few seconds.
- [ ] **config: the collectors claim a job they also find.** In the n8n save step of "Jobak: collect private" and "collect public" (and the scraper repo's `n8n/` copies), add `origin = 'collector', contributed_by = NULL` to the `ON CONFLICT … DO UPDATE`, after 035 is applied.

### Legal

- [ ] **decide: legal review of `/privacy` and `/terms`.** A draft dated 27 December 2026 added to `/privacy` (`privacy-view.tsx`):
      - saved CVs (`025_applicant_cvs.sql`), and what goes to the member's AI provider under their key;
      - "Tools that run in your browser": Apify (finding jobs elsewhere), Steel (company research) and LiveKit (interview practice), with keys kept in the browser;
      - Telegram as a fourth processor, for feedback;
      - AI assistants connected over MCP;
      - Sentry (EU) as a fifth processor, for error reports (30 December 2026);
      - "Cookies and browser storage": Clerk's sign-in cookies, `jobak_ref`, and what stays in the browser's own storage (31 December 2026).
      - "Tools that run in your browser": the jobs Find jobs elsewhere finds now go into the shared job pool for other members, with the search title and country, never the member's name; Jobak keeps which account added them, to remove abuse (31 December 2026, [member job contributions](../design-records/specs/2026-12-31-member-job-contributions.md)).

      Review the whole page, not only the additions. It promises that material changes are emailed to account holders before they take effect: decide whether this draft is one. `/terms` is unchanged.
- [x] **decide: a cookie banner.** Decided 31 December 2026: a one-line notice, not a consent prompt, because only essential cookies are set (Clerk's sign-in cookies and `jobak_ref`). It links to the policy's Cookies section and is remembered per browser (`src/frontend/modules/cookie-notice/`). Adding any analytics or tracking cookie means a consent prompt first, and raising `NOTICE_VERSION`.

## 2. Product decisions

- [ ] **decide: when to promote the talent directory.** It works, but it is `robots: index: false` (`src/app/(public)/talent/page.tsx`) and nothing links to it prominently, because an empty directory is a poor first impression. Once enough members have turned on a public profile, allow indexing and link it.

Decided on 2026-12-27:

- **A member with no matching jobs yet** sees sample jobs with a link to "Find jobs elsewhere" (`/dashboard/job-collection`), to collect jobs for their titles on their own Apify account (`NoMatchesNotice`).
- **The dashboard doesn't name job sources** (`tests/unit/frontend/job-search/no-source-names.test.ts`).
- **Nor does the public job board** (decided 2026-12-29): `PublicJob` has no `source`, so neither `/jobs` nor `/api/v1/job-board` carries it. The self-hosted jobs feed keeps it, because imports need it.
- **One AI provider at a time.** The member's preferred provider is the only one used; switching is their choice in settings.
- **AI provider marks** stay the abstract stand-ins in `ai-provider-marks.tsx`.
- **Feedback notifications** go to the collection alert's Telegram bot and chat (see Feedback alerts above).

**Standing rule:** never name a third-party job platform in public copy. Describe sources generically ("job platforms").

## 3. Code gaps

- [ ] **code: drop the `waitlist` table** (`016`) after exporting or inviting the people on it.

## 4. Config that can follow launch

- [ ] **config: the LinkedIn company page** the footer links to (`linkedin.com/company/jobak-net`) is live.
- [ ] **config: mailboxes on jobak.net** if mail is ever sent from our own domain: `support@`, `security@` (with a `/.well-known/security.txt`), `abuse@`, `postmaster@`, with SPF, DKIM and DMARC. Clerk sends all sign-in mail today, so nothing depends on these yet.
- [ ] **config: support wallets.** `supportWallets` in `src/frontend/modules/marketing/components/footer/data.ts` is empty on purpose, and `/support` shows nothing while it is. Before adding an address:
      - copy it out of the wallet app, never retype it;
      - `network` names the chain, not the coin (USDT on TRC-20, ERC-20 and BEP-20 are different chains, and the wrong one loses the funds);
      - send the smallest test transfer from another wallet, and confirm it arrives before the address is public;
      - use a receive-only address you're content to have public for good.
- [ ] **decide: a fiat option** (Buy Me a Coffee, Ko-fi) beside crypto. `/support` takes a fourth card without a redesign.

## 5. Later, not for launch

- Blog, careers, a status page (needs uptime monitoring), public API docs.
- **Collect the contract type.** `Job.type` is `null` on every match, so the card shows no contract chip and onboarding's "Contract type" filters nothing. Several sources already publish it (Ashby, Workable, Arbeitnow, JSON-LD boards); the scraper drops it. Collecting it means a `jobs.employment_type` column, the scraper keeping the value, the three n8n workflows writing it, and `list-user-jobs.use-case.ts` reading it.
- A feedback inbox in the app. Read submissions from the SQL editor until people are sending enough to triage.
- **Arabic localisation**: UI chrome and right-to-left only. Decide the routing first: `/ar/...` segments index well but move every route under `[locale]`; a cookie avoids that but serves both languages on one URL.
