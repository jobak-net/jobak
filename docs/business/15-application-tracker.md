# 15. Application tracker

A board for following each application from saved to offer. **It's a preview:** it runs on sample data, and nothing the member does on it is saved.

**Previous:** [14. Find jobs elsewhere](14-find-jobs-elsewhere.md) · **Next:** [16. Referrals](16-referrals.md) · [All flows](README.md)

---

## The stages

<!-- diagram: business-tracker -->
```mermaid
flowchart LR
    saved["Saved"]:::fe --> applied["Applied"]:::fe --> interviewing["Interviewing"]:::fe --> offer["Offer"]:::fe --> closed["Closed"]:::fe
    note["Preview: sample cards,<br/>moves are forgotten on reload"]:::err
    note -.- applied

    classDef fe fill:#dbeafe,stroke:#2563eb,color:#1e3a8a
    classDef err fill:#fee2e2,stroke:#dc2626,color:#7f1d1d
```

## As built today

- `/dashboard/applications` shows sample applications in five columns: Saved, Applied, Interviewing, Offer, Closed.
- A card can be moved on to the next stage. The move lasts until the page reloads.
- The page says: "Preview. You can move cards between stages, but nothing is saved yet."
- The dashboard Overview's applications summary uses the same sample data.

## What's missing for it to go live

| Missing | Why it matters |
|---|---|
| Somewhere to store applications | there's no applications table, so nothing can be kept |
| A link from jobs to the tracker | [saved jobs](05-job-matches.md) and the tracker's "Saved" column aren't the same thing yet |
| A link from the AI tools | a cover letter or tailored CV isn't attached to an application |

---

**For engineers:** [frontend architecture](../technical/frontend/architecture.md) · [database](../technical/backend/database.md)
