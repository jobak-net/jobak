# 02. From visitor to member

How someone goes from reading Jobak's public pages to having an account, and what Jobak does the first time they arrive signed in.

**Previous:** [01. Product overview](01-product-overview.md) · **Next:** [03. Job preferences](03-job-preferences.md) · [All flows](README.md)

---

## What a visitor can do without an account

| Page | What it offers |
|---|---|
| Home, Features, How it works, About, FAQ | what Jobak is and how it works |
| Jobs (`/jobs`) | the public job board, each job with its own page and link ([06](06-public-job-board.md)) |
| Talent (`/talent`) | candidates who chose to be listed, for employers ([07](07-talent-directory.md)) |
| Feedback (`/feedback`) | report a problem or suggest something, signed in or not ([17](17-feedback-and-support.md)) |
| Support (`/support`) | ways to help the project ([17](17-feedback-and-support.md)) |
| Privacy, Terms | the policies |

## Becoming a member

<!-- diagram: business-signup -->
```mermaid
flowchart TD
    visit(["Visitor opens any page<br/>maybe from a friend's link with ?ref="]):::fe
    remember["Jobak remembers the referral<br/>for 30 days, in a cookie"]:::logic
    choose{"Sign up or sign in"}:::fe
    clerk["Clerk handles it<br/>email and password, GitHub or LinkedIn"]:::ext
    first["First signed-in request:<br/>Jobak creates the member record"]:::logic
    users[("Member record")]:::db
    claim["The referral is credited<br/>if the account is under 7 days old"]:::logic
    onboarded{"Job preferences saved?"}:::logic
    onb["03. Job preferences"]:::fe
    dash["Dashboard"]:::fe

    visit -->|"?ref=code"| remember
    visit --> choose
    remember --> choose
    choose --> clerk --> first --> users
    first --> onboarded
    onboarded -->|"no"| onb
    onboarded -->|"yes"| dash
    dash -.->|"on the first dashboard visit"| claim

    classDef fe fill:#dbeafe,stroke:#2563eb,color:#1e3a8a
    classDef logic fill:#ede9fe,stroke:#7c3aed,color:#4c1d95
    classDef db fill:#dcfce7,stroke:#16a34a,color:#14532d
    classDef ext fill:#ffedd5,stroke:#ea580c,color:#7c2d12
```

1. **Sign up or sign in** at `/register` or `/login`. Both are Clerk's forms inside Jobak's page: email and password, or GitHub or LinkedIn. Jobak never sees a password.
2. **The member record.** The first time a signed-in person reaches Jobak, Jobak creates their record from their Clerk profile (name and email). Clerk also tells Jobak about new, changed and deleted accounts in the background, so the two stay in step.
3. **Where they land.** A new member hasn't told Jobak what they want yet, so the dashboard sends them to [job preferences](03-job-preferences.md). A member who has goes straight to the dashboard. A member who has saved preferences but no AI key is still let into the dashboard. The AI tools stay locked until they [connect one](04-connecting-ai.md).
4. **Referral credit.** If they came through someone's link, the referral is credited on their first dashboard visit ([16](16-referrals.md)).

## Rules

- **The dashboard requires an account.** Visiting `/dashboard` signed out goes to sign-in.
- **Old addresses keep working.** Pages that moved send the visitor to their new address.
- **One cookie notice, once.** Every page shows a one-line notice until the visitor presses OK (except onboarding, where it would cover the step's buttons; it waits for the next page): Jobak only sets the cookies it needs (signing in, and a friend's referral), and the notice links to the Cookies section of the privacy policy. Nothing to accept or refuse, because nothing tracks.
- **A deleted Clerk account is a deleted member.** Deleting the account at Clerk removes the member's record and, with it, everything stored for them ([18](18-settings-and-account.md#leaving-jobak)).

## When something goes wrong

| What happens | What the person sees |
|---|---|
| Jobak can't tell whether they're signed in or onboarded (a server problem) | a "couldn't load" page with Retry, never a wrong redirect |
| They were deleted at Clerk but still had a session | they're treated as signed out |

## Local mode

Jobak can run with sign-in switched off (`AUTH_ENABLED=false`), for one person on their own machine. There are no sign-up pages and no referrals. Everything belongs to a single "local owner". This is for developers and self-hosters, not the public site.

---

**For engineers:** [authentication flow](../technical/system/authentication-flow.md) · [auth guide](../technical/backend/auth.md) · [proxy](../technical/backend/proxy.md)
