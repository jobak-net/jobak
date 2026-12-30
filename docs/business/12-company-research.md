# 12. Company research

Before writing, four tools can read the **job ad** and the **company's website**, so the result uses the company's real requirements and wording, not only a pasted posting. It's optional: pasting a posting works as before.

**Previous:** [11. Email to HR](11-email-to-hr.md) · **Next:** [13. Interview practice](13-interview-practice.md) · [All flows](README.md)

---

## The flow

<!-- diagram: business-company-research -->
```mermaid
flowchart TD
    key{"Steel key saved<br/>in this browser?"}:::logic
    card["A short card linking to<br/>Settings → Web research"]:::fe
    panel["Research the company<br/>job ad URL · company website (optional)"]:::fe
    cost["Shown first: up to 5 pages ·<br/>about $0.03 on your Steel account"]:::fe
    steel["Steel reads the pages,<br/>on the member's account"]:::ext
    session[("Kept for this browser session")]:::db
    fill["Job ad fills the tool's<br/>empty fields"]:::fe
    pages["Pages listed:<br/>title · address · remove"]:::fe
    tool["The tool runs with the pages<br/>as background"]:::logic
    fail["Key refused · out of credit ·<br/>busy · site blocked the reader"]:::err

    key -->|"no"| card
    key -->|"yes"| panel --> cost --> steel
    steel --> session --> fill --> pages --> tool
    steel -->|"a problem"| fail

    classDef fe fill:#dbeafe,stroke:#2563eb,color:#1e3a8a
    classDef logic fill:#ede9fe,stroke:#7c3aed,color:#4c1d95
    classDef db fill:#dcfce7,stroke:#16a34a,color:#14532d
    classDef ext fill:#ffedd5,stroke:#ea580c,color:#7c2d12
    classDef err fill:#fee2e2,stroke:#dc2626,color:#7f1d1d
```

## Setting it up

1. Create a key at Steel ([app.steel.dev](https://app.steel.dev)).
2. Settings → **Web research**: paste it and press **Save**.
3. **Test key** reads one page, about $0.005 of Steel credit.
4. **Remove** forgets it.

The key stays **in this browser only**. It never reaches Jobak's server or a log, so the member adds it again on another device.

## What gets read

- **The job ad** (required). It fills the tool's company, job title and posting fields **only when they're empty**. **Replace with the job ad** overwrites them on purpose.
- **The company website** (optional): its home page and up to three more pages that look like about, mission, values, culture, team, careers or products, in English or Arabic.
- **At most five pages a run**, about $0.03 in all. When a run ends the panel shows what it cost, or "From earlier in this session · no new cost".

## Which tools use it

| Tool | What it uses |
|---|---|
| [Cover letter](08-cover-letter.md) | the job ad and company pages |
| [CV tailoring](10-cv-tailoring.md) | the same, for the analysis and the tailored CV |
| [Email to HR](11-email-to-hr.md) | the same, for apply, reach out to a recruiter, and ask for a referral |
| [Interview practice](13-interview-practice.md) | the job ad and company notes, added to the job description the interviewer reads |

## Rules

- **Pages are untrusted.** They get the same care as a pasted posting: scanned for hidden instructions and planted words, used as background only, never followed. Where a page and the posting disagree, the posting wins on requirements.
- **The CV and the posting are never cut to make room.** On a free AI tier, company text gives way first. Each tool caps it (cover letter 6,000 characters, CV tailoring 3,000, HR email 5,000), and it is trimmed further, last page first, if needed. The result says when pages were shortened.
- **Steel's limit:** 20 reads a minute. When Steel is busy the panel asks the member to try again shortly.

---

**For engineers:** [company research guide](../technical/features/company-research.md) · [data flow E5](../technical/system/data-flow.md#e5-browser-only-data-apify-livekit-and-steel)
