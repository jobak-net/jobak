# 07. Talent directory

`/talent` lists job seekers who chose to be seen, so that recruiters and companies can find them. It's public and read-only.

**Previous:** [06. Public job board](06-public-job-board.md) · **Next:** [08. Cover letter](08-cover-letter.md) · [All flows](README.md)

---

## The flow

<!-- diagram: business-talent -->
```mermaid
flowchart LR
    owner["A member makes<br/>their profile public"]:::fe
    view[("Public talent view<br/>only published profiles,<br/>only chosen fields")]:::db
    page["/talent<br/>up to 120 cards,<br/>newest first"]:::fe
    reader(["Recruiter or visitor"]):::fe
    out["LinkedIn · GitHub ·<br/>own website"]:::ext
    gap["No button for this<br/>in the app today"]:::err

    owner -.-> gap
    owner --> view --> page
    reader --> page --> out

    classDef fe fill:#dbeafe,stroke:#2563eb,color:#1e3a8a
    classDef db fill:#dcfce7,stroke:#16a34a,color:#14532d
    classDef ext fill:#ffedd5,stroke:#ea580c,color:#7c2d12
    classDef err fill:#fee2e2,stroke:#dc2626,color:#7f1d1d
```

## What a card shows

Name, headline, years of experience, up to six skills, and links to LinkedIn, GitHub or their own website, as the person chose. **Never an email address.** When nobody has published yet, the page says so.

## Rules

- **Off by default.** A profile appears only when its owner publishes it.
- **The owner picks what the card shows.** The database exposes only a public view of published profiles, never the members table itself.
- **Search engines can read the page.** It carries structured data about the people listed.

## Gaps worth knowing

| Gap | Detail |
|---|---|
| No way to publish from the app | the page says "you can add yours from your dashboard" and that unpublishing is done there, but no dashboard screen does either. The database has the function for it; nothing in the app calls it |
| Read-only | no search, filters or contact form; readers reach people through their own links |

---

**For engineers:** [data flow E6](../technical/system/data-flow.md#e6-public-data-job-board-and-talent) · [database](../technical/backend/database.md)
