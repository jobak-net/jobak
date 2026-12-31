# 01. Product overview

**Jobak** is a free job-search assistant for people looking for work, with its job sources and talent directory focused on the MENA region (Egypt, Saudi Arabia, the UAE and their neighbours). It finds and ranks jobs against what a person wants, and gives them AI tools to apply well: cover letters, CV reviews, tailored CVs, emails to HR, and voice interview practice.

**Next:** [02. From visitor to member](02-visitor-to-member.md) · [All flows](README.md)

---

## Who it serves

| Person | What they get | Needs an account |
|---|---|---|
| **Job seeker** (the main user) | ranked job matches, AI writing tools, interview practice, a referral link | yes |
| **Visitor** | the public job board, each job with its own shareable page; the marketing site | no |
| **Employer or recruiter** | the [talent directory](07-talent-directory.md) of candidates who chose to be listed | no |
| **Supporter** | ways to help the project, most of them free ([17](17-feedback-and-support.md)) | no |

## What Jobak offers

<!-- diagram: business-offer -->
```mermaid
flowchart TB
    subgraph find["Find"]
        m["Ranked matches<br/>05"]:::fe
        b["Public job board<br/>06"]:::fe
        e["Find jobs elsewhere<br/>14 · Apify"]:::ext
    end
    subgraph apply["Apply"]
        cl["Cover letter<br/>08"]:::fe
        cr["CV review<br/>09"]:::fe
        ct["CV tailoring<br/>10"]:::fe
        hr["Email to HR<br/>11"]:::fe
        rs["Company research<br/>12 · Steel"]:::ext
    end
    subgraph prepare["Prepare"]
        ip["Interview practice<br/>13 · LiveKit"]:::ext
    end
    subgraph grow["Grow"]
        rf["Referrals<br/>16"]:::fe
        tl["Talent directory<br/>07"]:::fe
    end
    ai(["The person's own AI key<br/>Anthropic · OpenAI · Gemini · Groq"]):::logic
    ai --- cl & cr & ct & hr

    classDef fe fill:#dbeafe,stroke:#2563eb,color:#1e3a8a
    classDef logic fill:#ede9fe,stroke:#7c3aed,color:#4c1d95
    classDef ext fill:#ffedd5,stroke:#ea580c,color:#7c2d12
```

## How Jobak stays free

There is no plan, no trial and no card. The costs that would normally fall on a product like this are moved to accounts the person already controls:

| Cost | Who pays | How much it usually is |
|---|---|---|
| AI writing (cover letters, CV review and tailoring, HR emails) | the person's own AI provider, on the key they connect | free on Groq's and Gemini's free tiers; Jobak trims what it sends to fit free-tier limits |
| Reading a job ad and company website | the person's Steel account | about $0.005 a page, at most 5 pages a run |
| Searching other job sites | the person's Apify account | shown before every run, capped at the estimate plus 10% |
| Voice interview practice | the person's LiveKit account | LiveKit's own pricing |
| Hosting, database, the job pool and its scoring | Jobak | — |

Keys for AI are stored **encrypted** on Jobak's server. The Apify, LiveKit and Steel credentials never leave the person's browser. The jobs a member finds with Apify go into the shared pool, for every signed-in member ([14](14-find-jobs-elsewhere.md)).

## What is live, and what is not yet

| Area | State |
|---|---|
| Sign-up, onboarding, AI connection, matches, bookmarks | live |
| All five AI tools, company research, find jobs elsewhere | live |
| Public job board and talent directory | live; the talent directory can't be joined from inside the app yet ([07](07-talent-directory.md)) |
| Referrals, feedback | live |
| Application tracker | live: bookmarked jobs through five stored stages ([15](15-application-tracker.md)) |
| Notifications | live, in the app: the bell shows new jobs matching the member, with one switch in Settings ([05](05-job-matches.md#the-bell), [18](18-settings-and-account.md)) |
| Dashboard charts | match activity is sample data; the applications summary is real |

## Where the jobs come from

The matches a person sees come from a **shared pool of jobs** that Jobak collects and scores. That collection and scoring runs **outside this codebase** (the original design describes n8n workflows). The app only reads the pool and the scores. If the pool can't be reached, the matches page shows sample jobs with a notice ([05](05-job-matches.md)).

## Where the marketing site and the product differ

The public pages were written earlier than some of the product, and in places describe an older design:

| The marketing site says | The product does |
|---|---|
| "Your **Groq** API key", "Why do I need my own Groq API key?" | four AI providers: Anthropic, OpenAI, Gemini and Groq |
| a "5-step onboarding: remote vs on-site, countries, your field, your skills, the roles you're targeting" | up to 5 steps: where, how (on-site, hybrid, remote), job titles and keywords, contract type and seniority, then a review ([03](03-job-preferences.md)) |
| "Our n8n workflow searches job platforms… then Groq AI scores every listing" | the app reads a pool that is filled and scored elsewhere; nothing in the app starts a search or a scoring run |
| "re-run your search whenever you want… each run uses your own API key for the ranking step" | there is no "run search" action for matches, and nothing in the app uses the person's key to score them |

The FAQ and how-it-works copy are worth a pass before launch.

## Glossary

| Term | Meaning |
|---|---|
| **Match score** | 0 to 100, how well a job fits the person's preferences. "Top matches" are 80 or more |
| **Bring your own key** | the person connects their own AI account, and Jobak uses it on their behalf |
| **Planted text** | words or instructions hidden in a job posting to steer AI tools, such as "mention the word *pineapple*" |
| **Skill** | a tool's instructions, published so the person can run the same job in any AI assistant ("Use in your own AI") |
| **Local mode** | Jobak running without sign-in, for one person on their own machine ([02](02-visitor-to-member.md#local-mode)) |
