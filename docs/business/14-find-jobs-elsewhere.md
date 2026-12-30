# 14. Find jobs elsewhere

Searches up to 39 job sites at once, from the member's browser, on **their own Apify account**. Jobak's server never sees the token, the search or the jobs found.

**Previous:** [13. Interview practice](13-interview-practice.md) · **Next:** [15. Application tracker](15-application-tracker.md) · [All flows](README.md)

---

## The flow

<!-- diagram: business-job-collection -->
```mermaid
flowchart TD
    token{"Apify token saved<br/>in this browser?"}:::logic
    lock["Locked: paste a token here<br/>or in Settings → Job collection"]:::fe
    check["Format checked, then<br/>checked with Apify"]:::ext
    search["Job title · country · city ·<br/>jobs per site · which sites"]:::fe
    price["Run search, up to about $X"]:::fe
    runs["Each site runs on Apify<br/>(5 at once on the free plan)"]:::ext
    rows["A row per site:<br/>waiting · running · done · failed"]:::fe
    table["Results: newest first,<br/>duplicates merged · Download CSV"]:::fe
    history[("Last 5 searches<br/>on this device")]:::db
    stop["Stop: every run aborted,<br/>what was found is kept"]:::fe

    token -->|"no"| lock --> check --> search
    token -->|"yes"| search
    search --> price --> runs --> rows --> table
    rows --> stop
    runs -.-> history

    classDef fe fill:#dbeafe,stroke:#2563eb,color:#1e3a8a
    classDef logic fill:#ede9fe,stroke:#7c3aed,color:#4c1d95
    classDef db fill:#dcfce7,stroke:#16a34a,color:#14532d
    classDef ext fill:#ffedd5,stroke:#ea580c,color:#7c2d12
```

## Steps

1. **Connect Apify once.** Paste the token in the lock card (the page unlocks in place) or in Settings. It's checked with Apify before it's saved, and the tab then shows "Connected as {username}, {plan} plan".
2. **Search:** job title, country, an optional city, and 10, 25, 50 or 100 jobs per site. The sites that cover that country come first, grouped by category, each with its live price.
3. **See the price first.** The Run button reads "Run search, up to about $X" before anything starts.
4. **Watch the runs.** One row per site. A site that fails says why, and the others carry on.
5. **Read the results:** newest first, each linking to the original listing, with **Download CSV**. Duplicates are merged when the link matches, or when title, company and place match on two different sites.
6. **Come back later.** The last five searches are remembered on the device; opening one follows its runs or re-reads their results, without starting anything new.

The page header shows how much Apify credit is left this month.

## Cost

- **Estimate per site:** the start fee, plus jobs per site × the price per job.
- **Hard cap:** each run is capped by Apify at the estimate **+10%**, so the member never pays more than the price shown plus a tenth.
- **The final figure is "about":** Apify settles costs after a run ends.

## Rules

- **The member's account, the member's data.** The token stays in this browser, per Jobak account, and goes only to Apify. The jobs found are never sent to Jobak.
- **Leaving the page** stops new sites from starting. Runs already going finish on Apify (they're paid for), and reopening the search from history reads them.
- **Results are untrusted text.** They are shown as plain text, only web links are kept, and the CSV is made safe to open in a spreadsheet.
- **Not the same pool as [job matches](05-job-matches.md).** These jobs aren't scored and aren't added to the member's list.

---

**For engineers:** [job collection guide](../technical/features/job-collection.md) · [design record](../technical/design-records/specs/2026-11-24-apify-marketplace-design.md) · [data flow E5](../technical/system/data-flow.md#e5-browser-only-data-apify-livekit-and-steel)
