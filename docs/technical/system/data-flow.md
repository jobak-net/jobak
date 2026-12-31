# Data flow

Where each kind of data comes from, where it is validated, transformed and stored, where it is read back, and how it reaches the screen.

**Related:** [Database flow](../backend/database.md) · [Function call chains](../backend/call-chains.md) · [Request lifecycle](request-lifecycle.md) · [Back to overview](../README.md)

| Data | Originates | Validated | Stored | Consumed |
|---|---|---|---|---|
| [E1 Job preferences](#e1-job-preferences) | onboarding form / Preferences page | browser (shared step rules), zod, use case (same rules again), job-title catalogue | `user_preferences` | job search, AI tool profile, setup steps, account status |
| [E2 Jobs and match scores](#e2-job-data-written-outside-the-app-read-by-it) | jobs: n8n + the scraper (**outside this repo**, as `jobak_collector`); scores: `ScoreMatchesUseCase` with the member's key | scraper sanitises; `sanitizeDescription` on read; scores parsed with Zod | `jobs`, `user_job_matches` | dashboard, matches, saved, public board, jobs feed |
| [E3 AI keys](#e3-ai-provider-keys) | Settings / onboarding AI step | zod key shape, then the provider itself | `user_preferences.ai_keys_encrypted` (AES-256-GCM) | `clientForUser` → AI provider |
| [E4 CVs and the applicant's name](#e4-cvs-and-the-applicants-name) | a file read in the browser, or pasted text | zod (`saveCvSchema`), DB check constraints | `user_cvs`, `user_preferences.applicant_name` | AI tools' CV pickers and prompts |
| [E5 Browser-only integrations](#e5-browser-only-data-apify-livekit-and-steel) | the user's own Apify / LiveKit / Steel accounts | in the browser; company pages again by zod and the posting scan on the server; jobs found by zod `jobContributionSchema` and the contribution rules | `localStorage` (credentials), `sessionStorage` (research results), `jobs` (jobs found, `origin = 'member'`) | Apify API, LiveKit Cloud, Steel; company pages also ride along in AI tool requests; jobs found reach the shared pool |
| [E6 Public data](#e6-public-data-job-board-and-talent) | `jobs`, `user_profiles` | zod query/params | (read only) | `/jobs`, `/talent` |
| [E7 Referrals](#e7-referral-attribution) | `/register?ref=<code>` | `isReferralCode` regex | cookie → `referrals` | `/dashboard/referrals` |

---

## E1. Job preferences

**Starts:** the user answering onboarding questions. **Ends:** the same data read back by four other modules.

<!-- diagram: data-preferences -->
```mermaid
flowchart LR
    subgraph browser["Browser"]
        form["Onboarding steps<br/><i>frontend/modules/onboarding/questions/steps/*</i>"]:::fe
        draft["Draft in localStorage (per account)<br/><i>…/orchestrator/saved-progress.ts</i>"]:::fe
        rulesC["Step rules (client)<br/><i>src/shared/onboarding/steps</i>"]:::logic
    end
    subgraph api["POST /api/v1/onboarding · PUT /api/v1/preferences"]
        zod["zod jobPreferenceSchema (shape)<br/><i>preferences/validation/job-preference-schema.ts</i>"]:::infra
        parse["parsePreferences<br/><i>preferences/domain/job-preferences.ts</i>"]:::logic
        rulesS["validateForCompletion (same rules)<br/><i>src/shared/onboarding/steps</i>"]:::logic
        canon["ResolveTitlesUseCase → canonical titles<br/><i>job-catalogue</i>"]:::logic
    end
    store[("user_preferences<br/>location JSONB, work_preference, job_titles,<br/>skills (keywords), job_types, seniorities, field,<br/>onboarding_completed")]:::db
    read1["ListUserJobsUseCase<br/>(titles, work modes, countries)"]:::logic
    read2["PreferencesProfileReader<br/>(AI tools' applicant profile)"]:::logic
    read3["RunSetupStepUseCase<br/>(funnel and source counts)"]:::logic
    read4["GetAccountStatusUseCase<br/>(onboarded?)"]:::logic
    read5["GET /api/v1/preferences → PreferencesView"]:::fe

    form --> rulesC --> draft
    draft -- "submit" --> zod --> parse --> rulesS --> canon --> store
    store --> read1
    store --> read2
    store --> read3
    store --> read4
    store --> read5

    classDef fe fill:#dbeafe,stroke:#2563eb,color:#1e3a8a
    classDef logic fill:#ede9fe,stroke:#7c3aed,color:#4c1d95
    classDef db fill:#dcfce7,stroke:#16a34a,color:#14532d
    classDef infra fill:#f3f4f6,stroke:#6b7280,color:#111827
```

- **Validated three times, on purpose:** in the browser for instant feedback, by zod for shape, and by the use case with the *same* shared rules (`src/shared/onboarding`), so a hand-crafted request can't skip a step. Job titles must also exist in the catalogue, and they're stored in the catalogue's spelling.
- The database adds its own `CHECK` constraints (location shape, worldwide implies remote: migrations `020`, `021`).
- A refusal is returned as data (`{ ok: false, stepId, message }`), and the UI jumps back to that step.

---

## E2. Job data: written outside the app, read by it

**Starts:** n8n workflows and the private scraper, which are **not in this repository**. **Ends:** the user's match list.

No code in `src/` inserts into `jobs`:

- jobak.net's n8n (on Hugging Face) calls the scraper and writes to Postgres directly, as the `jobak_collector` role (`027`): it upserts on `apply_url` and logs each run to `collection_runs`;
- a self-hosted install's n8n imports jobak.net's pool through `GET /api/v1/jobs/feed` (`deploy/n8n/import-jobak-feed.json`).

Scores are written inside the app: `ScoreMatchesUseCase` scores up to 40 candidates from `match_candidate_jobs` with the member's own AI key, and upserts `user_job_matches`. It runs on `POST /api/v1/matches/refresh`, from the dashboard and through the `refresh_job_matches` MCP tool. Full flow: [job pipeline](../features/job-pipeline.md).

<!-- diagram: data-jobs -->
```mermaid
flowchart LR
    ext["n8n + scraper (outside this repo)<br/>role jobak_collector, upsert on apply_url"]:::ext
    score["ScoreMatchesUseCase<br/><i>job-search/application/score-matches.use-case.ts</i><br/>match_candidate_jobs → member's AI key → batches of 15"]:::logic
    jobs[("jobs<br/>title, company, description (raw HTML or text),<br/>job_type, region_id, source_id, is_active, public_slug")]:::db
    matches[("user_job_matches<br/>score, scored_at, match_reason, tech_stack,<br/>is_bookmarked")]:::db
    pool["PgJobPoolRepository.pool / matches<br/><i>job-search/infrastructure/pg-job-pool.repository.ts</i>"]:::db
    uc["ListUserJobsUseCase<br/>filter by wanted titles, merge score,<br/>sanitizeDescription, sort, top 100"]:::logic
    san["sanitizeDescription<br/><i>src/backend/shared/html/sanitize-description.ts</i><br/>allowlisted tags, safe hrefs, text → paragraphs and lists"]:::logic
    contract["Job[] — src/shared/contracts/jobs.ts"]:::infra
    loader["loadJobs()<br/><i>frontend/modules/job-search/api/job-search.loader.ts</i><br/>failure or empty → SAMPLE_JOBS, sample = true"]:::fe
    views["OverviewView · MatchesView · SavedJobsView"]:::fe
    bm["PUT /api/v1/jobs/[jobId]/bookmark<br/>PgBookmarkRepository.set (upsert is_bookmarked)"]:::db

    ext --> jobs
    jobs --> score
    score -- "POST /api/v1/matches/refresh" --> matches
    jobs --> pool
    matches --> pool
    pool --> uc --> san --> contract --> loader --> views
    views -- "bookmark toggle (useSetBookmark)" --> bm --> matches

    classDef fe fill:#dbeafe,stroke:#2563eb,color:#1e3a8a
    classDef logic fill:#ede9fe,stroke:#7c3aed,color:#4c1d95
    classDef db fill:#dcfce7,stroke:#16a34a,color:#14532d
    classDef ext fill:#ffedd5,stroke:#ea580c,color:#7c2d12
    classDef infra fill:#f3f4f6,stroke:#6b7280,color:#111827
```

- Descriptions are rendered with `dangerouslySetInnerHTML`, so the sanitiser on the read path is the XSS boundary. It runs on every read, whatever wrote the row.
- `scored_at` tells "rated 12" apart from "not rated yet"; unscored jobs sort last.
- The app writes two things here: scores (`ScoreMatchesUseCase`, which never touches `is_bookmarked` / `is_applied`) and the bookmark. A bookmark on a job that doesn't exist hits the foreign key (`23503`) and becomes a `NotFoundError`.

---

## E3. AI provider keys

**Starts:** a key pasted in Settings or the onboarding AI step. **Ends:** a request to the provider made with that key. The plaintext key exists only in the request that connects it and in the request that uses it.

<!-- diagram: data-ai-keys -->
```mermaid
flowchart LR
    input["Key field<br/><i>settings/hooks/use-ai-connection.ts<br/>onboarding/ai/orchestrator/ai-setup-flow.tsx</i><br/>checkKeyFormat (client)"]:::fe
    put["PUT /api/v1/ai-settings/key<br/>zod aiKeySchema (provider + key shape)<br/>rate limit 10/min"]:::infra
    verify["client.verifyKey() → provider's model list<br/>(costs the user nothing)"]:::ext
    enc["encryptSecret — AES-256-GCM, 12-byte IV<br/>'iv-hex:ciphertext-hex'<br/><i>src/backend/shared/crypto/secret-box.ts</i>"]:::infra
    col[("user_preferences.ai_keys_encrypted JSONB { provider: … }<br/>ai_providers (order = preference), ai_models")]:::db
    resp["AiSettingsResponse { connected, preferred, models, defaults }<br/><b>never the key</b>"]:::fe
    use["CreateAiClientForUserUseCase<br/>findKey → decryptSecret (the only call site)"]:::logic
    prov(["Provider API (Authorization / x-api-key header)"]):::ext

    input --> put --> verify --> enc --> col
    col --> resp
    col --> use --> prov

    classDef fe fill:#dbeafe,stroke:#2563eb,color:#1e3a8a
    classDef logic fill:#ede9fe,stroke:#7c3aed,color:#4c1d95
    classDef db fill:#dcfce7,stroke:#16a34a,color:#14532d
    classDef ext fill:#ffedd5,stroke:#ea580c,color:#7c2d12
    classDef infra fill:#f3f4f6,stroke:#6b7280,color:#111827
```

- Keys are written with an `UPDATE`, never an insert: the `user_preferences` row is created by finishing onboarding. Connecting a key before that answers `NotFoundError` ("finish onboarding first").
- Changing `ENCRYPTION_SECRET` makes every stored key unreadable. `clientForUser` logs it (`[ai] … couldn't be decrypted`) and answers `ai-not-connected`, so the user's fix is to add the key again.
- `apify_key_encrypted` and `apify_actors` (migrations `001`, `008`) still exist in `user_preferences`, but nothing in `src/` reads or writes them any more: Apify moved to the browser (E5).

---

## E4. CVs and the applicant's name

**Starts:** a PDF or Word file chosen in an AI tool, or pasted text. **Ends:** CV text in an AI prompt, and a saved copy for next time.

<!-- diagram: data-cvs -->
```mermaid
flowchart LR
    file["CV file input<br/><i>ai-tools/shared/components/cv-file-input.tsx</i>"]:::fe
    read["readCvFile — dynamic import() of pdfjs-dist / mammoth<br/><i>ai-tools/shared/lib/read-cv-file.ts</i><br/>CvFileError on unreadable files"]:::fe
    text["CV text (in component state)<br/>use-cv-input.ts"]:::fe
    tool["AI tool request body<br/>(cv-review, cv-tailor, cover-letter experience)"]:::fe
    route["POST /api/v1/ai-tools/*"]:::infra
    save["POST /api/v1/applicant/cvs (useSaveCv)<br/>zod saveCvSchema"]:::infra
    uc["SaveCvUseCase → PgApplicantRepository.saveCv<br/>sha-256 content hash (applicant/domain/saved-cv.ts)"]:::logic
    tx[("transaction():<br/>INSERT … ON CONFLICT (user_id, content_hash) bump last_used_at,<br/>then DELETE all but the newest N")]:::db
    cvs[("user_cvs")]:::db
    pick["GET /api/v1/applicant → loadApplicant → SavedCvPicker"]:::fe
    export["export-cv.ts / export-document.ts<br/>dynamic jspdf / docx → file download"]:::fe

    file --> read --> text --> tool --> route
    text -- "after a successful run" --> save --> uc --> tx --> cvs
    cvs --> pick --> text
    tool -. "result" .-> export

    classDef fe fill:#dbeafe,stroke:#2563eb,color:#1e3a8a
    classDef logic fill:#ede9fe,stroke:#7c3aed,color:#4c1d95
    classDef db fill:#dcfce7,stroke:#16a34a,color:#14532d
    classDef infra fill:#f3f4f6,stroke:#6b7280,color:#111827
```

Files are parsed **in the browser**: the server only ever receives text. The table's check constraints mirror the contract (200–10,000 characters, at most 2 pages, source `pdf | docx | text`). This is the only place the app uses an explicit transaction.

---

## E5. Browser-only data: Apify, LiveKit and Steel

**Starts:** the user's own credentials, entered on the page. **Ends:** a third-party API. **Jobak's server never sees the credentials, or what the user does with Steel and LiveKit.** One exception, on purpose: the jobs Find jobs elsewhere finds are sent to the shared pool (below).

<!-- diagram: data-browser-only -->
```mermaid
flowchart LR
    subgraph jc["Find jobs elsewhere — /dashboard/job-collection"]
        tok["Apify token → localStorage key per account<br/><i>job-collection/lib/token-store.ts</i>"]:::fe
        hist["Search history and site picks → localStorage<br/><i>job-collection/lib/history.ts</i>"]:::fe
        cli["apify-client.ts — fetch to api.apify.com/v2 only<br/>run through TanStack Query (useCollection, useApifyToken)"]:::fe
        contrib["each site's jobs, new searches only<br/><i>lib/contribution-request.ts, useContributeJobs</i>"]:::fe
    end
    subgraph ip["Interview practice — /dashboard/interview-prep"]
        lk["LiveKit token server id + agent name → localStorage<br/><i>interview-prep/lib/livekit-settings.ts</i>"]:::fe
        sdk["livekit-client SDK (TokenSource, Room)<br/><i>interview-prep/hooks/use-interview-call.ts</i>"]:::fe
        pdf["evaluation → jspdf feedback PDF"]:::fe
    end
    subgraph cr["Company research — panel in cover letter, CV tailor, HR email, interview practice"]
        sk["Steel key → localStorage key per account<br/><i>ai-tools/shared/lib/steel-key-store.ts</i>"]:::fe
        sc["steel-client.ts — fetch to api.steel.dev/v1/scrape only<br/>run through TanStack Query (useCompanyResearch)<br/>≤ 5 pages: job ad + home + 3 company pages"]:::fe
        cache["results → sessionStorage<br/><i>ai-tools/shared/lib/research-cache.ts</i>"]:::fe
    end
    apify(["Apify API<br/>actors run on the user's account"]):::ext
    livekit(["LiveKit Cloud<br/>the user's agent"]):::ext
    steel(["Steel<br/>pages read on the user's account"]):::ext
    contribApi["POST /api/v1/job-contributions (signed in, 120/hour)<br/>zod jobContributionSchema, catalogue title check<br/>ContributeJobsUseCase: drop no company · over 30 days · off-topic,<br/>skip duplicates (link, or job_dedupe_key + country)"]:::infra
    jobs[("jobs, origin = 'member'<br/>contributed_by = the member")]:::db
    api["POST /api/v1/ai-tools/* with company: CompanyResearch<br/>zod companyResearchSchema (COMPANY_TEXT_MAX per tool)<br/>scanCompanyPages, fitCompanyToPrompt"]:::infra

    tok --> cli --> apify
    apify -- "datasets → results table, CSV" --> hist
    apify -- "a site's jobs" --> contrib --> contribApi --> jobs
    lk --> sdk --> livekit
    livekit -- "transcript, evaluation tool call" --> pdf
    sk --> sc --> steel
    steel -- "page text" --> cache
    cache -- "job ad fills empty fields;<br/>pages sent with the tool's request" --> api

    classDef fe fill:#dbeafe,stroke:#2563eb,color:#1e3a8a
    classDef ext fill:#ffedd5,stroke:#ea580c,color:#7c2d12
    classDef infra fill:#f3f4f6,stroke:#6b7280,color:#111827
    classDef db fill:#dcfce7,stroke:#16a34a,color:#14532d
```

Find jobs elsewhere sends the jobs it finds to the shared pool: as each site finishes, one `POST /api/v1/job-contributions` with that site's jobs (at most 100) and the search's catalogue title and country, never the token or the city. The server checks the title against `job_titles`, drops what doesn't belong, and inserts the rest as `origin = 'member'` with `contributed_by`, one statement per job in one transaction, never changing a collected job. Signed-in members see them everywhere; signed-out visitors never do (E6). Spec: [member job contributions](../design-records/specs/2026-12-31-member-job-contributions.md).

Company research also reaches Jobak's server: not the key, but the pages the user chose to keep, as the optional `company` field of the cover letter, CV tailor and HR email requests (`src/shared/contracts/company-research.ts`). The server treats them like a pasted posting: re-validated by zod, scanned for hidden instructions and planted words, and trimmed last page first to fit the AI's limit. Interview practice instead adds them to the job description sent to the user's own LiveKit agent. Feature guide: [company research](../features/company-research.md).

Apify and Steel are the documented exceptions to the "call `clientFetch`, never `fetch`" rule (AGENTS.md). The server's only role is the page loaders, which hand the account id (used to key `localStorage`) and a starting country or candidate name to the view.

---

## E6. Public data: job board and talent

| | Job board (`/jobs`, `/jobs/[slug]`) | Talent (`/talent`) |
|---|---|---|
| Source | `jobs` joined with `companies`, `sources`, `regions`; only rows that are `is_active AND is_relevant` and have a `public_slug` (set by the `jobs_public_slug` trigger, migration `009`); `origin = 'member'` rows only for a signed-in viewer (`auth: "optional"`), counted as `hiddenMemberJobs` otherwise, never in the feed | the `public_talent` **view** (migration `010`): `user_profiles` + `user_preferences`, each field shown only when its own toggle is on |
| Repository | `PgJobBoardRepository.list / findBySlug` (`job-board/infrastructure/pg-job-board.repository.ts`) | `PgPublicTalentRepository` (`talent/infrastructure/pg-public-talent.repository.ts`) |
| Validation | zod `jobBoardQuerySchema` (region, workplace, q, category, page, limit) / `jobSlugParamsSchema` | — |
| Rate limit | `job-board` 120/min per IP | `talent` 60/min per IP |
| Caching | none (`no-store`); the page is dynamic | none, on purpose: a withdrawn profile must disappear on the next request |
| Screen | `JobBoardView`, `JobDetailView` (with JSON-LD) | `TalentView` |

---

## E7. Referral attribution

<!-- diagram: data-referrals -->
```mermaid
sequenceDiagram
    autonumber
    actor V as Visitor
    participant PX as proxy captureReferral
    participant CK as Clerk sign-up
    participant SH as DashboardShell ReferralClaim
    participant RT as POST /api/v1/referrals/claim
    participant DB as referrals / users

    V->>PX: GET /register?ref=1a2b3c4d5e
    PX->>PX: isReferralCode (10 hex chars)
    PX-->>V: Set-Cookie jobak_ref (30 days, readable by script, SameSite=Lax)
    V->>CK: signs up (may leave for GitHub / LinkedIn OAuth and come back)
    V->>SH: first dashboard visit
    SH->>SH: document.cookie has jobak_ref?
    SH->>RT: POST via useClaimReferral → clientFetch (errors ignored)
    RT->>RT: auth optional, rate limit referrals.claim, isAuthEnabled
    RT->>DB: INSERT INTO referrals SELECT referrer by users.referral_code (generated column)<br/>WHERE the new account is under 7 days old (REFERRAL_ATTRIBUTION_WINDOW_DAYS) AND not self, ON CONFLICT (referred_id) DO NOTHING
    RT-->>SH: { claimed } and delete the cookie
    Note over RT: a thrown error keeps the cookie, so the next visit retries
```

A user's referral code is derived, not stored by the app: the first 10 hex characters of their UUID (`referralCodeFor` in `referrals/domain/referral-code.ts`, mirrored by the generated column `users.referral_code` in migration `019`).
