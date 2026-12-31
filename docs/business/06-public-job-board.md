# 06. Public job board

`/jobs` is the one part of the job pool anyone can browse, with no account. Signed out, it shows the jobs Jobak collects itself; signed in, also the jobs members found on [Find jobs elsewhere](14-find-jobs-elsewhere.md). It's Jobak's shop window: every filter is a real link that search engines can follow, and every job has its own shareable page.

**Previous:** [05. Job matches](05-job-matches.md) · **Next:** [07. Talent directory](07-talent-directory.md) · [All flows](README.md)

---

## The flow

<!-- diagram: business-job-board -->
```mermaid
flowchart TD
    in(["Anyone: search engine,<br/>shared link, the site's menu"]):::fe
    board["/jobs<br/>24 jobs a page, newest first"]:::fe
    filters["Filters<br/>category · region · workplace · search"]:::fe
    detail["/jobs/a-job<br/>the job's own page"]:::fe
    apply["Apply<br/>(the original listing)"]:::ext
    company["All roles at the company ·<br/>its LinkedIn"]:::ext
    who{"Who is reading?"}:::logic
    signup["Create a free account<br/>to get matches like this one"]:::fe
    refer["Refer a friend"]:::fe
    dash["Open your dashboard"]:::fe

    in --> board
    board <--> filters
    board --> detail
    in --> detail
    detail --> apply
    detail --> company
    detail --> who
    who -->|"visitor"| signup
    who -->|"member"| refer
    who -->|"local mode"| dash

    classDef fe fill:#dbeafe,stroke:#2563eb,color:#1e3a8a
    classDef logic fill:#ede9fe,stroke:#7c3aed,color:#4c1d95
    classDef ext fill:#ffedd5,stroke:#ea580c,color:#7c2d12
```

## What's on it

| Filter | Choices | Default |
|---|---|---|
| Category | Engineering, Data & AI, Design, Product, Marketing, Sales, Support, Finance, Operations | all |
| Region | MENA · Remote · Everywhere | **MENA** |
| Workplace | Any · Remote · Hybrid · On-site | any |
| Search | free text, up to 80 characters | — |

A job's page shows the title, company, place, workplace, salary when known, when it was posted, tags and the full description. It never names the job platform the listing was collected from (owner's rule); **Apply** goes to the original listing. Its buttons go to the original listing and, when Jobak found them, the company's own careers page and LinkedIn.

## Rules

- **Jobs members found are for members.** Signed out, they're left out of the board, which says how many match the same filters: "Members have found 140 more jobs. Sign in to see them.", linking to sign-in and back to the same view. Opening one's page signed out goes to sign-in, then back to the job. Signed in, they're listed like any job, marked "Found by a member". They're never in the LinkedIn posts, the self-hosters' feed or search engines' view.

- **Only jobs fit to show.** A job appears when it is active, judged relevant, and has a public address. The rest of the pool stays private.
- **The description is cleaned** on the server before it's shown, so a posting can't run scripts on Jobak's page.
- **Links out are marked** so Jobak doesn't vouch for them, and they open in a new tab.
- **Search engines see structured job data** on each page, so jobs can appear in Google's job results.
- **No description?** The page says none was collected, and links to the full posting.

## Why it matters to the business

The board is where most visitors first meet Jobak: it brings people in from search engines and shared links, and every job page ends with an invitation, changed to suit the reader.

---

**For engineers:** [data flow E6](../technical/system/data-flow.md#e6-public-data-job-board-and-talent) · [database](../technical/backend/database.md) · [backend architecture](../technical/backend/architecture.md)
