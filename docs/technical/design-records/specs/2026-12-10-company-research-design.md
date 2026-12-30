# Company research for the AI tools (Steel)

Date: 2026-12-10 · Status: draft for approval · Approach: A (picked by the owner)

## Intent

Applicants get documents that fit the company they are applying to, not only the
text of a job ad they pasted. In each AI tool, the user gives the **job ad's URL**
and, optionally, the **company's own website**. Jobak reads those pages and the
user's AI uses them to write a sharper cover letter, CV, HR email and practice
interview: the company's real requirements, products, values and wording.

The pages are read **in the user's browser, with the user's own Steel account**,
the same way job collection uses the user's own Apify token. Nothing about the
scraping runs or is paid for on Jobak's side.

## Goals

- One research run per job: a job ad URL (required for a run) plus an optional
  company website. Its result feeds every tool that takes a job: cover letter,
  CV tailor (fit analysis and tailoring), HR email, interview practice.
- Reading the job ad fills the tool's company, job title and posting fields when
  they are empty. The user sees what was filled and can edit it before running
  the tool. The live posting check (`posting-check.tsx`) runs on it as it does on
  pasted text.
- Reading the company website collects a small set of pages (home plus up to 3
  about / values / careers style pages) and sends their trimmed text to the AI
  as background about the company.
- The user sees which pages were read (title and URL), can drop any of them
  before running a tool, and sees roughly what the run cost.
- Pasting a posting keeps working exactly as today. Research is an addition,
  never a requirement.

## Non-goals

- An AI agent that decides which links to open (approach B). Pages are picked by
  a fixed rule.
- Pages behind a login, forms, or anything that needs a multi-step browser
  session. Only Steel's one-shot scrape (`POST /v1/scrape`) is used.
- Scraping from Jobak's server or with a Steel key that Jobak owns (approach C).
- Searching job boards (Workable, Bayt): a separate project, brainstormed after
  this one. Bayt is already in job collection; Workable is not.
- CV review. It reviews a CV against a target role, with no job ad, so there is
  nothing to research. *(Builder's note: this is the designer's call, open to the
  owner.)*

## Anti-goals (a failure even if it works)

- The Steel key reaches Jobak's server in any form, or appears in a log.
- Text from a scraped page is followed as an instruction by the AI, or slips a
  planted word into the user's document. Company pages are untrusted, exactly
  like job postings.
- Spending the user's Steel credit without them pressing a button, or more than
  the run said it would (at most 5 scrapes a run, about $0.025 at $5 / 1k).
- Silently changing a posting the user typed: research only fills empty fields;
  a filled field is replaced only after the user confirms.

## Constraints

- **AGENTS.md**: the frontend calls no third-party API directly except the
  listed exceptions (today Apify and LiveKit). This adds **Steel** to that
  exception, on the same terms as Apify: one client file in its module that may
  call `fetch`, to `https://api.steel.dev` only, run through TanStack Query; the
  key never reaches Jobak's server. AGENTS.md and `docs/technical/frontend/data-fetching.md`
  are updated in the same change.
- **AI calls stay on the backend.** The tools' endpoints keep using
  `clientForUser` and the user's saved AI key. The browser sends the research
  text as part of the tool's request body; it never calls an AI provider.
- Contracts live in `src/shared/contracts/`, validated with Zod on the way in
  (`validation/` folder, `satisfies z.ZodType<…>`), errors from
  `src/shared/errors/error-codes.ts`.
- **Steel facts** (from Steel's docs, checked 2026-12-10):
  - `POST https://api.steel.dev/v1/scrape`, header `steel-api-key`, body
    `{ url, format: ["markdown"], delay?, useProxy? }`. The response has
    `content.markdown`, `metadata` (`title`, `description`, `statusCode`,
    `jsonLd`, …) and `links` (`{ url, text }[]`).
  - Browser calls are allowed (CORS `*`, `steel-api-key` allowed).
  - 20 scrapes a minute per client IP; a 429 has code `rate_limited`.
  - $5 per 1,000 scrapes on the paid plans.
- Sites behind bot protection (for example hiringcafe.com behind Cloudflare)
  may return a challenge page instead of content. That is reported to the user
  as "this site blocked the reader", never passed to the AI as if it were the
  job ad.

## Design

### Where it lives

- **Frontend:** `src/frontend/modules/ai-tools/shared/` (it is used only by the
  AI tools):
  - `lib/steel-client.ts`: the one file that calls Steel (`scrapePage(key, url)`),
    mapping Steel's answers to typed results/errors.
  - `lib/steel-key-store.ts`: the Steel key per Jobak account in `localStorage`
    (`jobak.steel-key.<accountId>`), same shape and guards as
    `job-collection/lib/token-store.ts` (`saved | none | blocked`).
  - `lib/company-research.ts`: pure helpers: pick company pages from `links`,
    trim and clean page text, detect a challenge or empty page, build the
    research result.
  - `hooks/use-company-research.ts`: state and the run (a TanStack `useMutation`
    around the client), the session cache, dropping pages.
  - `components/company-research-panel.tsx`: the panel each tool shows.
- **Settings:** a "Web research" tab beside "Interview practice": save, test and
  remove the Steel key, with a link to create one. Follows the LiveKit settings
  panel pattern.
- **Backend:** the four request contracts and their prompts gain the optional
  research field (below).

### The panel (in cover letter, CV tailor, HR email, interview practice)

```
┌ Research the company ─────────────────────────────────────┐
│ Job ad URL       [ https://careers.acme.com/jobs/123     ] │
│ Company website  [ https://acme.com          ] (optional) │
│ [ Research ]  up to 5 pages · about $0.03 on your Steel    │
│                                                            │
│ ✓ Job ad: Senior Backend Engineer – Acme   filled ↓        │
│ ✓ acme.com – Home                              [remove]    │
│ ✓ acme.com/about – About us                    [remove]    │
│ ✗ acme.com/careers – the site blocked the reader           │
└────────────────────────────────────────────────────────────┘
```

Without a saved Steel key the panel shows a short card: what research does, that
it uses the user's own Steel account, and a link to Settings → Web research. The
rest of the tool works as today.

### A research run (browser)

1. Scrape the job ad URL (`format: ["markdown"]`). If it is blocked, empty or not
   a 2xx page (`metadata.statusCode`), stop with that message.
2. From it, fill the tool's empty fields: title (from `metadata.title` / JSON-LD
   `JobPosting` when present), company, posting text (the markdown, trimmed to
   the tool's posting limit). If a field is already filled, offer "Replace with
   the job ad" instead of overwriting.
3. If a company website was given: scrape its home page, then pick at most 3
   links from its `links` that are on the same site (same registrable domain)
   and whose path or link text matches about / company / mission / values /
   culture / team / careers / life / products words (English and Arabic, for
   example "من نحن"). Scrape those, one at a time or two at a time, staying well
   under 20 a minute.
4. Clean each company page (drop navigation-like lines, collapse whitespace),
   trim it to about 2,000 characters, and keep the pages that have real text.
5. Cache the result for the browser session, keyed by the two URLs, so switching
   from the cover letter to the CV tailor for the same job does not scrape again.

### What the tools send and the backend does

- New optional field on the cover-letter, CV-tailor (analyze and tailor) and
  HR-email request contracts:
  `company?: { website: string; pages: { url: string; title: string; text: string }[] }`,
  at most 4 pages, at most 2,500 characters of text each (Zod limits, mirrored as
  shared constants like the existing `*_LIMITS`).
- The backend runs the existing posting scan (`scanJobPosting`) over each page's
  text, as it does for the posting: hidden text removed, planted instructions
  ignored, planted words kept out of the output.
- Prompts get a `<company_pages>` block declared untrusted, like `<job_posting>`,
  with rules: use it for specifics (what the company makes, who it serves, its
  stated values and wording); never invent beyond it; when it disagrees with the
  posting, the posting wins for requirements. The tools' token budgets count it.
- **Token budget** *(designer's call)*: `token-budget.ts` sizes every request
  for Groq's free tier (7,400 tokens a minute, input plus the reply ceiling), and
  CV tailor is already near it. Company text is the part that gives way: the
  backend trims the company pages (last page first, then each page's tail) to
  whatever budget is left after the system prompt, posting, CV and reply ceiling
  are counted; the posting and CV are never cut for it. When pages were trimmed
  or dropped, the response says so (`companyTrimmed: true`) and the result shows
  a one-line note ("Some company pages were shortened to fit your AI's limit").
  Each tool also has its own Zod cap on total company text, set from its current
  headroom, so a request is never refused for research alone.
- **Hidden instructions in company pages** *(designer's call)*: treated like the
  posting's. Findings come back in a new response field, `companyFindings`, each
  with the page's URL, and the result screen shows them with the existing
  `PostingCheck` presentation under a "Company pages" heading. Planted words found
  in company pages join the posting's forbidden words.
- **HR email** *(designer's call)*: the research panel and the `company` field
  are offered only for the purposes that show a posting field today (apply,
  outreach, referral, per `hr-email/lib/purposes.ts`). Zod rejects `company` on
  the other purposes.
- **Interview practice** *(designer's call)*: it runs entirely in the browser
  (LiveKit), and every user set up their interviewer agent by hand with exactly
  four metadata variables. So no new metadata key: the company notes are folded
  into `job_description` under a "About the company" heading, after the posting,
  sharing its existing 4,000-character limit (posting first, company notes take
  what is left). Nobody has to redo their agent setup. The shared
  `scanJobPosting` (in `src/shared/ai-tools`, already used by the browser) runs
  over the notes in the browser before they are added.

### Errors the user can see

| Case | Message idea |
|---|---|
| Steel refuses the key (401/403) | The Steel key was refused; check it in Settings → Web research. |
| Out of credit (402 or Steel's billing code) | Your Steel account is out of credit. |
| 429 `rate_limited` | Steel is busy for a minute; try again shortly. |
| Page blocked, challenge or empty | This site blocked the reader; paste the job ad instead. |
| Page not found / error status | That page didn't load (status N). |
| Network failure or timeout | Couldn't reach Steel. |

These are Steel's answers, handled in the client like Apify's; the wording lives
next to the client, following the job-collection module. Errors from Jobak's own
API keep coming from `error-codes.ts`.

## Approaches considered

| | How | Trade-off | Chosen? |
|---|---|---|---|
| A | Steel scrape in the user's browser with their key; fixed rule picks pages; AI step on Jobak's backend with their saved AI key | Fast, predictable, costs Jobak nothing, keeps the AI-key rule; the link rule can miss a page | **Yes**, by the owner |
| B | Same, but the AI picks each next link | Finds better pages, but one AI call per step: slower, costlier, and either many backend calls or the AI key in the browser | No |
| C | Jobak's server scrapes with Jobak's Steel key | Simplest for users, but Jobak pays and scrapes on its side, which the owner does not want | No |

## Left to the builder

- Exact link-matching words and their order of preference; the cleaning rule.
- Whether to scrape company pages one or two at a time.
- How the session cache is stored (memory vs `sessionStorage`).
- Whether the key "test" in Settings uses a scrape of a small public page (costs
  one scrape) or another cheap Steel call; say which in the UI.
- Component split inside the panel, following the AGENTS.md components rule.
- Tests (`node --test`): the link picker, cleaning and trimming, challenge-page
  detection, the client with a fake `fetch`, the key store, and the new prompt
  blocks on the backend.
- Docs: a `docs/technical/features/company-research.md` guide, and the AGENTS.md /
  DATA_FETCHING.md exception lines.
