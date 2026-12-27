# 05. Job matches and saved jobs

The member's ranked list of jobs: the reason most people come back. It's built from Jobak's shared pool of collected jobs, narrowed by their [preferences](03-job-preferences.md), and ranked by a match score where one exists.

**Previous:** [04. Connecting an AI provider](04-connecting-ai.md) · **Next:** [06. Public job board](06-public-job-board.md) · [All flows](README.md)

---

## Where the jobs come from

<!-- diagram: business-matches -->
```mermaid
flowchart LR
    boards["Job boards and<br/>company career pages"]:::ext
    collect["Collectors<br/>(run outside the app)"]:::ext
    pool[("Shared job pool")]:::db
    scorer["Match scoring<br/>(runs outside the app)"]:::ext
    scores[("Scores per member")]:::db
    prefs[("Member's preferences")]:::db
    pick["Jobak narrows the pool<br/>active · work mode · country,<br/>then matches job titles"]:::logic
    list["Job matches<br/>up to 100, best score first"]:::fe
    sample["Sample jobs,<br/>marked as samples"]:::err

    boards --> collect --> pool
    pool --> scorer --> scores
    prefs --> pick
    pool --> pick
    scores --> pick
    pick -->|"jobs found"| list
    pick -->|"none yet, or the pool<br/>can't be reached"| sample

    classDef fe fill:#dbeafe,stroke:#2563eb,color:#1e3a8a
    classDef logic fill:#ede9fe,stroke:#7c3aed,color:#4c1d95
    classDef db fill:#dcfce7,stroke:#16a34a,color:#14532d
    classDef ext fill:#ffedd5,stroke:#ea580c,color:#7c2d12
    classDef err fill:#fee2e2,stroke:#dc2626,color:#7f1d1d
```

Collecting jobs and scoring them are two separate jobs, and **neither runs inside the Jobak app**: outside processes write to the database, and the app only reads. That's why a new member sees jobs before any of them is scored. Scored jobs rise to the top, and unscored ones stay visible underneath instead of being hidden.

## How the list is built

1. Jobak takes the 400 newest active jobs that fit the member's **work modes** and, unless they chose anywhere in the world, their **countries**.
2. It keeps those whose title matches one of the member's **job titles**, word by word: "Senior Backend Engineer, Payments" counts as a "Backend Engineer".
3. It attaches the member's **score** (0–100) and the reasons for it, where the scorer has rated that job.
4. It shows at most **100**, best score first.

## What the member can do

| On the page | What it does |
|---|---|
| **Filters** | All · Top matches (score 80 or more) · Remote · Saved |
| **Search box** | narrows by title, company, place or tag; the top bar's search lands here pre-filled |
| **Bookmark** | saves the job. It shows at once, and is undone if saving fails |
| **Saved jobs** page | the same list, only bookmarked jobs |
| **Apply** | opens the original listing in a new tab |

The dashboard's **Overview** holds a getting-started list: preferences set, connect your AI key, upload your CV (ticked once any AI tool has saved one), check your matches.

## Rules

- **Nothing until preferences exist.** Without at least one job title there's nothing to narrow the pool by.
- **Sample jobs are never real.** When the list is empty, or the jobs database can't be reached, the page shows sample jobs and says so, with a link to **Find jobs elsewhere** ([14](14-find-jobs-elsewhere.md)) to search more job sites now on the member's own Apify account. Bookmarking a sample changes only the screen.
- **The dashboard doesn't name the job platform** a listing came from. **Apply** still opens the original listing.
- **Bookmarks belong to the member** and are kept with their scores.

## Gaps worth knowing

| Gap | Detail |
|---|---|
| The scorer isn't in this repository | match scores, and their reasons, are written by an outside process. If it stops, jobs still appear, unscored |
| Settings says matches are scored with the member's key | the AI tab reads "Jobak ranks every match with your own key", but nothing in the app does that ([01](01-product-overview.md)) |
| The overview's charts are samples | the activity chart and the applications summary use sample data |

---

**For engineers:** [call chain C6](../technical/backend/call-chains.md#c6-the-users-job-list) · [data flow E2](../technical/system/data-flow.md#e2-job-data-written-outside-the-app-read-by-it) · [database](../technical/backend/database.md)
