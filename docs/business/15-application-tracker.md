# 15. Application tracker

A board for following each job Jobak found the member, from saved to an answer. Every move is stored.

**Previous:** [14. Find jobs elsewhere](14-find-jobs-elsewhere.md) · **Next:** [16. Referrals](16-referrals.md) · [All flows](README.md)

---

## The stages

<!-- diagram: business-tracker -->
```mermaid
flowchart LR
    bookmark["Bookmark a match"]:::fe --> saved["Saved"]:::fe --> applied["Applied"]:::fe --> interviewing["Interviewing"]:::fe --> offer["Offer"]:::fe --> closed["Closed"]:::fe
    saved -. "remove" .-> off["Off the board"]:::fe

    classDef fe fill:#dbeafe,stroke:#2563eb,color:#1e3a8a
```

## What a member can do

- **See their jobs** on `/dashboard/applications`, in five columns: Saved, Applied, Interviewing, Offer, Closed. Every job they bookmark in their [matches](05-job-matches.md) is on the board under Saved.
- **Move a card on** with "Move on", or pick any stage from the card's menu, backwards included. The move shows at once and is saved; if saving fails, the card goes back and the reason is shown.
- **Open the posting** from the card's title.
- **Remove a card** with ×: it leaves the board and the job is no longer bookmarked.
- **See the totals on the Overview**: the applications summary counts the cards in each stage, and the "Applications" number counts the jobs moved past Saved.

## Rules

- Only jobs Jobak found are on the board; there is no "add a job from elsewhere".
- A job moved past Saved stays on the board even if its bookmark is removed, and even after the posting closes: the application outlives the listing.
- Moving a card back to Saved keeps it bookmarked. Removing the bookmark of a Saved card takes it off the board.
- "Applied" is remembered from the first time a card left Saved, even if it is moved back later.
- An empty board says how to fill it: bookmark a job in your matches.

## Not in this version

| Not yet | Why it would matter |
|---|---|
| Jobs from outside Jobak | an application found elsewhere can't be tracked |
| Notes on a card | interview dates and contacts live somewhere else |
| A link from the AI tools | a cover letter or tailored CV isn't attached to an application |
| Moving cards from an AI assistant (MCP) | the board is only reachable on the website |

---

**For engineers:** [applications tracker](../technical/features/applications-tracker.md) · [database](../technical/backend/database.md)
