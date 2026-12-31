# Jobak: business flows

What Jobak does for the people who use it, one flow per document, in the order a job seeker meets them. These pages describe behaviour as built: each one was checked against the code, and where the product differs from what the marketing site says, the page says so.

For how it is built, see the [technical documentation](../technical/README.md). To see every diagram at once, open **[the portal](../index.html)**.

## The flows

| # | Flow | In one line | Status |
|---|---|---|---|
| 01 | [Product overview](01-product-overview.md) | what Jobak is, who it serves, how it stays free | — |
| 02 | [From visitor to member](02-visitor-to-member.md) | public pages, signing up, signing in | Live |
| 03 | [Job preferences (onboarding)](03-job-preferences.md) | telling Jobak what to look for | Live |
| 04 | [Connecting an AI provider](04-connecting-ai.md) | bringing your own AI key | Live |
| 05 | [Job matches and saved jobs](05-job-matches.md) | the ranked list, filters, bookmarks | Live, fed from outside the app |
| 06 | [Public job board](06-public-job-board.md) | jobs anyone can browse and share | Live |
| 07 | [Talent directory](07-talent-directory.md) | candidates who chose to be listed | Live, read-only |
| 08 | [Cover letter](08-cover-letter.md) | a first draft for one job | Live |
| 09 | [CV review](09-cv-review.md) | a scored review and an improved CV | Live |
| 10 | [CV tailoring](10-cv-tailoring.md) | fit to one job, then a tailored CV | Live |
| 11 | [Email to HR](11-email-to-hr.md) | ten kinds of job-search email | Live |
| 12 | [Company research](12-company-research.md) | reading the job ad and company site first | Live, optional |
| 13 | [Interview practice](13-interview-practice.md) | a voice mock interview with feedback | Live, needs LiveKit |
| 14 | [Find jobs elsewhere](14-find-jobs-elsewhere.md) | searching 39 job sites at once | Live, needs Apify |
| 15 | [Application tracker](15-application-tracker.md) | stages from saved to an answer | Live |
| 16 | [Referrals](16-referrals.md) | inviting others with a personal link | Live |
| 17 | [Feedback and support](17-feedback-and-support.md) | reporting problems, helping the project | Live |
| 18 | [Settings and account](18-settings-and-account.md) | keys, notifications, leaving | Live, notifications preview |
| 19 | [AI assistants](19-ai-assistants.md) | using Jobak from Claude, Cursor and other assistants | New |
| 20 | [Application questions](20-application-questions.md) | answers to a form's extra questions, with saved answers | New |

## The journey at a glance

<!-- diagram: business-journey -->
```mermaid
flowchart LR
    v(["Visitor"]):::fe --> pub["Public site<br/>job board · talent · marketing"]:::fe
    pub -->|"02 sign up"| acc["Account"]:::logic
    acc -->|"03"| prefs["Job preferences"]:::logic
    prefs -->|"04"| ai["AI connected"]:::logic
    ai --> dash["Dashboard"]:::fe
    dash -->|"05"| matches["Ranked matches<br/>and saved jobs"]:::fe
    dash -->|"08–11"| tools["AI writing tools<br/>cover letter · CV review · CV tailor · HR email"]:::fe
    tools -.->|"12 optional"| research["Company research"]:::ext
    dash -->|"13"| interview["Interview practice"]:::ext
    dash -->|"14"| elsewhere["Find jobs elsewhere"]:::ext
    dash -->|"16"| ref["Referral link"]:::fe
    ref -.->|"brings"| v

    classDef fe fill:#dbeafe,stroke:#2563eb,color:#1e3a8a
    classDef logic fill:#ede9fe,stroke:#7c3aed,color:#4c1d95
    classDef ext fill:#ffedd5,stroke:#ea580c,color:#7c2d12
```

**How to read the diagrams in this folder:**

| Colour | Means |
|---|---|
| 🟦 Blue | something the person sees or does |
| 🟪 Purple | something Jobak decides or does for them |
| 🟩 Green | something Jobak keeps |
| 🟧 Orange | an outside service, usually on the person's own account |
| 🟥 Red | a refusal, a failure, or a dead end |

## Three things that shape every flow

1. **Jobak is free, and the person brings their own accounts.** The AI that writes letters and reviews CVs runs on the person's own AI key. Interview practice, company research and searching other job sites run on their own LiveKit, Steel and Apify accounts. Jobak pays for none of these, and never sees the Apify, LiveKit or Steel credentials. ([01](01-product-overview.md#how-jobak-stays-free))
2. **Nothing is invented.** Every writing tool is told to use only what the person gave it, and the tools flag numbers, claims and planted words that weren't in the source.
3. **Job postings are treated as untrusted.** A posting, or a company page, can hide instructions meant for AI tools. Jobak scans for them, shows what it found, and keeps planted words out of what it writes.
