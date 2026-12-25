# 09. CV review

A review of the member's CV, the way recruiters and screening software read it: a score, what to fix, and then, if they ask, an improved CV that invents nothing.

**Previous:** [08. Cover letter](08-cover-letter.md) · **Next:** [10. CV tailoring](10-cv-tailoring.md) · [All flows](README.md)

---

## The flow

<!-- diagram: business-cv-review -->
```mermaid
flowchart TD
    cv["Add the CV<br/>saved · upload PDF/Word · paste"]:::fe
    read["File read into text<br/>in the browser"]:::logic
    edit["What the AI will read<br/>(editable)"]:::fe
    role["Target role<br/>(first job title by default)"]:::fe
    keep[("CV kept for next time<br/>5 most recent, text only")]:::db
    review["Review: the member's AI"]:::ext
    result["Score out of 100 · what to fix ·<br/>highlights in the CV · ATS check ·<br/>does it read as AI-written?"]:::fe
    nothing["Nothing to improve<br/>(score 100, or no issues)"]:::logic
    improve["Write the improved CV<br/>(same AI)"]:::ext
    better["Scores before and after ·<br/>what changed · what only you can add ·<br/>the CV: Copy · PDF · Word"]:::fe
    toolong["A PDF over 2 pages<br/>is refused"]:::err

    cv --> read --> edit
    read -->|"too long"| toolong
    cv --> edit
    edit --> role --> review
    review -.-> keep
    review --> result
    result -->|"issues found"| improve --> better
    result --> nothing

    classDef fe fill:#dbeafe,stroke:#2563eb,color:#1e3a8a
    classDef logic fill:#ede9fe,stroke:#7c3aed,color:#4c1d95
    classDef db fill:#dcfce7,stroke:#16a34a,color:#14532d
    classDef ext fill:#ffedd5,stroke:#ea580c,color:#7c2d12
    classDef err fill:#fee2e2,stroke:#dc2626,color:#7f1d1d
```

## What the review gives

- the score out of 100, its rating, and the career level the CV reads as;
- the overall assessment and the first ten-second impression;
- the score by category, what works and what holds it back;
- **what to fix:** each issue quoting the CV's own words, why it matters, a suggestion and a priority, with the passages highlighted and numbered in the CV;
- **the ATS check:** six checks, plus keywords found and missing for the target role;
- **does it read as AI-written?** a rating, with plainer alternatives for the giveaway phrases.

## Rules

- **The file never leaves the browser.** PDFs and Word files are turned into text on the member's device, and only the text is sent.
- **Two pages at most** for a PDF. The text shown is also what screening software extracts, so the member can fix what came out wrong.
- **Saved CVs:** the CV a tool runs on is kept as text, so the next tool can start from it. Only the five most recently used are kept, and the member can delete any of them.
- **The improved CV invents nothing.** Numbers that aren't in the original are flagged as the member edits, and so is wording that reads as generated.
- **No pointless rewrite.** At 100, or with no issues, the page says "Nothing to improve". From 90 up, it warns that a rewrite may not raise the score.
- **Free AI tiers:** review and improvement are two separate requests, so each stays within a free tier's per-minute allowance. The page notes that a minute between them may be needed.

## Not used here

[Company research](12-company-research.md): a review judges a CV against a role, not against one job ad. To fit a CV to a specific job, use [CV tailoring](10-cv-tailoring.md).

---

**For engineers:** [CV review guide](../technical/features/cv-review.md) · [data flow E4](../technical/system/data-flow.md#e4-cvs-and-the-applicants-name)
