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
      - **`026`–`028`**: `026` closes database-level public reads on `jobs`, `companies`, `sources` and `regions`. `027` adds the `jobak_collector` role. `028` stops `anon` and `authenticated` calling the older `SECURITY DEFINER` functions ([database](../backend/database.md)).
- [ ] **config: after `028`**, check that the company enrichment and LinkedIn posting workflows, if you still run them outside this repo, work as `service_role`.
- [ ] **config: turn off the Supabase Data API** on staging, then production, after checking that nothing reads through `/rest/v1/`.

### Job pipeline ([guide](../features/job-pipeline.md))

- [ ] **config: login users**: `jobak_n8n` (`IN ROLE jobak_collector`), plus n8n's own user for its `n8n` schema.
- [ ] **config: the scraper on Vercel** (private repo `jobak-net/jobak-scraper`), with `SCRAPER_SECRET`.
- [ ] **config: n8n on the Hugging Face Space**:
      - `N8N_ENCRYPTION_KEY` on the Space;
      - the credentials "Jobak collector (Postgres)" and "Jobak scraper (secret header)", the second with `SCRAPER_SECRET`;
      - the scraper repo's three workflows (`n8n/`), with the scraper's URL in each Set Config node;
      - an uptime ping every 5 minutes, so the Space doesn't sleep.
- [ ] **config: `JOBS_FEED_ENABLED=true` on jobak.net only.** Unset, the feed answers 404, the right default for self-hosted installs.
- [ ] **config: first run on staging.** One collection run puts jobs on the board, the dashboard's Refresh scores them with your own key, and the `refresh_job_matches` MCP tool works.

### Sign-in (Clerk)

- [ ] **config: the production instance**: `npx -y clerk@latest deploy --mode agent --domain jobak.net`.
- [ ] **config: keys per environment**: `CLERK_SECRET_KEY` plus `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` (or `CLERK_PUBLISHABLE_KEY`). With sign-in on and either missing, the app refuses to start rather than opening up.
- [ ] **config: the webhook**: Clerk Dashboard → Webhooks → `https://jobak.net/api/v1/webhooks/clerk`, events `user.created`, `user.updated` and `user.deleted`, and set `CLERK_WEBHOOK_SIGNING_SECRET`. Without `user.deleted`, a deleted account's preferences, matches and saved keys outlive it.
- [ ] **config: Paths**: sign-in `/login`, sign-up `/register`, so links in Clerk's emails land on our pages.
- [ ] **config: MCP**: `MCP_RESOURCE_URL=https://jobak.net/api/mcp`. Register it in the Clerk Dashboard (Agents → MCP servers) with *Include Audience* and *Allow public clients to connect* on. Without the variable every MCP request fails; the web app is unaffected ([MCP server](../features/mcp-server.md#deploy-on-vercel)).

### Build settings

- [ ] **config: `NEXT_PUBLIC_APP_ENV=production` on the production build**, set at build time: `NEXT_PUBLIC_*` values are fixed during `next build`. Nothing else lets search engines in, and unset means "don't index" (`src/frontend/shared/config/site.ts`).
- [ ] **config: check after the first production deploy.** `curl https://jobak.net/robots.txt` should show `Allow: /`, and the page should carry `<meta name="robots" content="index, follow">`. Staging should show the opposite.

### Legal

- [ ] **decide: legal review of `/privacy` and `/terms`.** They cover accounts (Clerk), cookies and encrypted AI keys. They don't yet mention:
      - saved CVs (`025_applicant_cvs.sql`), and CV text sent to the member's AI provider;
      - the integrations that run in the browser with the member's own credentials: Apify (job collection), LiveKit (interview practice) and Steel (company research).
- [ ] **decide: a cookie banner.** Clerk sets session cookies; check what the launch regions require.

## 2. Product decisions

- [ ] **decide: what a new member sees** when no collected job matches their titles yet. Say plainly when results will come, or run a collection on their terms at onboarding.
- [ ] **decide: whether the dashboard names job sources.** It is normal attribution and behind sign-in, but it is a product and legal call.
- [ ] **decide: the talent directory.** It is `robots: index: false` until it has enough profiles to be worth finding (`src/app/(public)/talent/page.tsx`). Seed it with willing members before linking it prominently.
- [ ] **decide: a second AI provider when the first fails.** A member's preferred provider is the only one used; nothing retries with another key they saved.
- [ ] **decide: AI provider marks.** `ai-provider-marks.tsx` draws abstract stand-ins; the real logos need each brand's usage terms.
- [ ] **decide: where feedback notifications go.** Submissions land in the `feedback` table and nothing pings anyone.

**Standing rule:** never name a third-party job platform in public copy. Describe sources generically ("job platforms").

## 3. Code gaps

- [ ] **code: the contract type is invented.** Every match gets `type: "full-time"` (`src/backend/modules/job-search/application/list-user-jobs.use-case.ts`), because no source reports it reliably. Collect it, derive it, or stop showing it.
- [ ] **code: retire `groq_api_key_encrypted`.** `pg-ai-settings.repository.ts` still reads and writes it as a fallback from before the multi-provider keys. Move any remaining keys into `ai_keys_encrypted`, then drop the column in a migration.
- [ ] **code: drop the `waitlist` table** (`016`) after exporting or inviting the people on it.
- [ ] **code: add a `sitemap.ts`** and name it in `src/app/robots.ts` (production only).
- [ ] **code: `twitter.creator` is `@jobak`** (`src/frontend/shared/config/metadata.ts`). Confirm the handle exists, or drop it.
- [ ] **code: alert on `collection_runs`.** A run with `ok = false`, or a source whose `found` drops to zero, is how a broken collector shows; nothing watches for it yet.
- [ ] **code, awaiting the owner's go-ahead:** rename Clerk's `appearance.layout` to `options` (`clerk-appearance.ts`), and redirect `/dashboard/ai-assistants` to `/dashboard/mcp`.
- [ ] **code: three minor findings** from the job pipeline review:
      - a batch whose AI reply never parses stays a candidate, so it can be scored again;
      - a member without a key sends one refresh (409) per dashboard visit;
      - a reload about once a second, seen once on a first dev load and never reproduced: check for it on staging.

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
- A feedback inbox in the app. Read submissions from the SQL editor until people are sending enough to triage.
- **Arabic localisation**: UI chrome and right-to-left only. Decide the routing first: `/ar/...` segments index well but move every route under `[locale]`; a cookie avoids that but serves both languages on one URL.
