# 18. Settings and account

Where a member manages what Jobak connects to on their behalf, and their account itself. Settings has six tabs. Three keep things on Jobak's server, and three keep them only in this browser.

**Previous:** [17. Feedback and support](17-feedback-and-support.md) · **Next:** [19. AI assistants](19-ai-assistants.md) · [All flows](README.md)

---

## What lives where

<!-- diagram: business-settings -->
```mermaid
flowchart LR
    subgraph server["Kept by Jobak"]
        ai["AI<br/>keys (encrypted) ·<br/>preferred provider · model"]:::db
        acct["Account<br/>name · email · sign-in<br/>(through Clerk)"]:::db
        notif["Notifications<br/>new matching jobs: on / off"]:::db
    end
    subgraph browser["Kept only in this browser"]
        apify["Job collection<br/>Apify token"]:::ext
        lk["Interview practice<br/>LiveKit ID + agent"]:::ext
        steel["Web research<br/>Steel key"]:::ext
    end

    classDef db fill:#dcfce7,stroke:#16a34a,color:#14532d
    classDef ext fill:#ffedd5,stroke:#ea580c,color:#7c2d12
```

## The tabs

| Tab | What the member can do | Where it's kept |
|---|---|---|
| **AI** | add a key (checked with the provider first), choose the preferred provider and each provider's model, remove a key | Jobak's database, encrypted. See [04](04-connecting-ai.md) |
| **Job collection** | add, replace or remove the Apify token. See [14](14-find-jobs-elsewhere.md) | this browser |
| **Interview practice** | the LiveKit setup wizard. See [13](13-interview-practice.md) | this browser |
| **Web research** | save, test or remove the Steel key. See [12](12-company-research.md) | this browser |
| **Notifications** | one switch, **New matching jobs** (on by default): the bell at the top of the dashboard shows jobs matching the member that arrived since they last opened it. See [05](05-job-matches.md#the-bell) | Jobak's database |
| **Account** | who's signed in; email, sign-in methods, password and two-step verification are under **Manage account** in the avatar menu | Clerk |

Job preferences are changed on their own page, **Preferences** ([03](03-job-preferences.md)).

## Leaving Jobak

<!-- diagram: business-delete-account -->
```mermaid
flowchart LR
    manage["Manage account →<br/>delete account (Clerk)"]:::fe
    clerk["Clerk tells Jobak"]:::ext
    del["Jobak deletes the member"]:::logic
    gone[("Preferences, AI keys, saved CVs,<br/>scores, bookmarks, referrals: deleted")]:::db
    kept[("Feedback: kept, unlinked")]:::db
    local["Browser-only keys stay in<br/>that browser until removed"]:::err

    manage --> clerk --> del --> gone
    del --> kept
    del -.-> local

    classDef fe fill:#dbeafe,stroke:#2563eb,color:#1e3a8a
    classDef logic fill:#ede9fe,stroke:#7c3aed,color:#4c1d95
    classDef db fill:#dcfce7,stroke:#16a34a,color:#14532d
    classDef ext fill:#ffedd5,stroke:#ea580c,color:#7c2d12
    classDef err fill:#fee2e2,stroke:#dc2626,color:#7f1d1d
```

- Deleting the account happens in Clerk's **Manage account**, where Clerk's settings allow it. Clerk then tells Jobak, which deletes the member and everything tied to them.
- Feedback they sent is kept without their name on it.
- Keys kept only in the browser (Apify, LiveKit, Steel) aren't Jobak's to delete. They stay in that browser until removed in Settings or by clearing site data.

## Local mode

When sign-in is turned off (a single person running their own copy), the Account tab says "Running locally" and that there's no account to manage. Everything else works the same.

## Gaps worth knowing

| Gap | Detail |
|---|---|
| Notifications are in-app only | the bell is the only place they show: Jobak sends no emails, digests or reminders |
| The AI tab mentions match scoring | it says matches are ranked with the member's key; scoring runs outside the app ([05](05-job-matches.md#gaps-worth-knowing)) |
| Browser-only keys need re-entering per device | by design: Jobak never holds them |

---

**For engineers:** [authentication flow](../technical/system/authentication-flow.md) · [Clerk webhook F5](../technical/system/authentication-flow.md#f5-keeping-users-in-step-the-clerk-webhook) · [AI providers](../technical/backend/ai-providers.md)
