# 14. Find jobs elsewhere

Searches up to 39 job sites at once, from the member's browser, on **their own Apify account**. Jobak's server never sees the token. The jobs found are **added to Jobak's shared job pool**, so every member sees them: Jobak is open source and built by its community, and running a search is how a member helps it.

**Previous:** [13. Interview practice](13-interview-practice.md) · **Next:** [15. Application tracker](15-application-tracker.md) · [All flows](README.md)

---

## The flow

<!-- diagram: business-job-collection -->
```mermaid
flowchart TD
    token{"Apify token saved<br/>in this browser?"}:::logic
    lock["Locked: paste a token here<br/>or in Settings → Job collection"]:::fe
    check["Format checked, then<br/>checked with Apify"]:::ext
    search["Job title (from the catalogue) · country ·<br/>city · jobs per site · which sites"]:::fe
    price["Run search, up to about $X"]:::fe
    runs["Each site runs on Apify<br/>(5 at once on the free plan)"]:::ext
    rows["A row per site:<br/>waiting · running · done · failed"]:::fe
    table["Results: newest first,<br/>duplicates merged · Download CSV"]:::fe
    history[("Last 5 searches<br/>on this device")]:::db
    pool[("Shared job pool:<br/>new jobs, as found by a member")]:::db
    stop["Stop: every run aborted,<br/>what was found is kept"]:::fe

    token -->|"no"| lock --> check --> search
    token -->|"yes"| search
    search --> price --> runs --> rows --> table
    rows --> stop
    runs -.-> history
    rows -->|"each site's jobs,<br/>new searches only"| pool

    classDef fe fill:#dbeafe,stroke:#2563eb,color:#1e3a8a
    classDef logic fill:#ede9fe,stroke:#7c3aed,color:#4c1d95
    classDef db fill:#dcfce7,stroke:#16a34a,color:#14532d
    classDef ext fill:#ffedd5,stroke:#ea580c,color:#7c2d12
```

## Steps

1. **Connect Apify once.** Paste the token in the lock card (the page unlocks in place) or in Settings. It's checked with Apify before it's saved, and the tab then shows "Connected as {username}, {plan} plan".
2. **Search:** a job title picked from the catalogue (type to search it, as in onboarding), a country from the list, an optional city, and 10, 25, 50 or 100 jobs per site. The sites that cover that country come first, grouped by category, each with its live price.
3. **See the price first.** The Run button reads "Run search, up to about $X" before anything starts. Under it: "Jobs you find are added to Jobak's shared job pool, so other members see them too. Your name isn't shown." Starting the search is the member's agreement.
4. **Watch the runs.** One row per site. A site that fails says why, and the others carry on.
5. **Read the results:** newest first, each linking to the original listing, with **Download CSV**. Duplicates are merged when the link matches, or when title, company and place match on two different sites. A quiet line under them says how many were new to the pool: "Added 23 new jobs to the shared pool."
6. **Come back later.** The last five searches are remembered on the device; opening one follows its runs or re-reads their results, without starting anything new.

The page header shows how much Apify credit is left this month.

## Cost

- **Estimate per site:** the start fee, plus jobs per site × the price per job.
- **Hard cap:** each run is capped by Apify at the estimate **+10%**, so the member never pays more than the price shown plus a tenth.
- **The final figure is "about":** Apify settles costs after a run ends.

## Rules

- **The member's account.** The token stays in this browser, per Jobak account, and goes only to Apify.
- **The jobs go to the shared pool.** As each site finishes, its jobs are sent to Jobak with the search's title and country (not the city). Jobak keeps those that name a company, were posted in the last 30 days (a date more than a day in the future counts as no date), share a word with the search title, and aren't already in the pool (same link, or same title and company in the same country). Links are stored without tracking parameters (`utm_…`, `trk`…) or a `#part`, so variations of one link count as the same link. The country is set only when the job's location names it. Reopening a saved search sends nothing again. If sending fails, the member's results are unaffected.
- **Who sees them:** signed-in members, everywhere they see jobs ([job matches](05-job-matches.md), the [jobs board](06-public-job-board.md), bookmarks, applications, notifications); on the board and a job's page they're marked "Found by a member". Signed-out visitors never see them: not on the board, a job page, the LinkedIn posts or the self-hosters' feed. The member who found a job is never shown to anyone.
- **Removing abuse** is closing a member's contributed jobs and marking them removed, so the member can't bring them back by sending them again, under any link; another member who finds the real listing still can ([operations](../technical/operations/member-contributions.md)).
- **Leaving the page** stops new sites from starting. Runs already going finish on Apify (they're paid for), and reopening the search from history reads them.
- **Results are untrusted text.** They are shown as plain text, only web links are kept, and the CSV is made safe to open in a spreadsheet.
- **The results table itself isn't scored.** The jobs reach the member's own matches the same way as any job in the pool, when matching next runs.

---

**For engineers:** [job collection guide](../technical/features/job-collection.md) · [design record](../technical/design-records/specs/2026-11-24-apify-marketplace-design.md) · [member contributions](../technical/design-records/specs/2026-12-31-member-job-contributions.md) · [data flow E5](../technical/system/data-flow.md#e5-browser-only-data-apify-livekit-and-steel)
