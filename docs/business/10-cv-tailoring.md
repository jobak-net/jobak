# 10. CV tailoring

Shows how the member's CV fits one job, requirement by requirement, and then writes a version of the CV for that role. It changes how they present themselves, never their history.

**Previous:** [09. CV review](09-cv-review.md) · **Next:** [11. Email to HR](11-email-to-hr.md) · [All flows](README.md)

---

## The flow

<!-- diagram: business-cv-tailor -->
```mermaid
flowchart TD
    job["The job posting<br/>(company and title optional)"]:::fe
    research["Research the company<br/>(optional, flow 12)"]:::ext
    scan["Planted-text check"]:::logic
    cv["The CV<br/>saved · upload · paste"]:::fe
    analyse["Analyse the match<br/>(the member's AI)"]:::ext
    match["Match score · headline ·<br/>each requirement and<br/>how the CV meets it"]:::fe
    tailor["Write the tailored CV<br/>(same AI)"]:::ext
    out["Scores before and after ·<br/>what changed · what's still missing ·<br/>the CV: Copy · PDF · Word"]:::fe

    research -.-> job
    job --> scan --> analyse
    cv --> analyse --> match --> tailor --> out

    classDef fe fill:#dbeafe,stroke:#2563eb,color:#1e3a8a
    classDef logic fill:#ede9fe,stroke:#7c3aed,color:#4c1d95
    classDef ext fill:#ffedd5,stroke:#ea580c,color:#7c2d12
```

## The match

- the match score and its rating, with a **truthful headline** the member can present themselves with;
- the score by category, where they fit, and what's missing;
- **what the job asks for:** each requirement with its priority (essential, important, preferred, implied) and how the CV meets it (shown, partly, transferable, missing). The CV's own words are quoted as evidence, and the server checks that the quotes are really in the CV.

## The tailored CV

- scores before and after, and what changed;
- **what's still missing:** left out of the CV, never covered up;
- the posting's terms the CV now uses, and advice beyond the CV;
- the CV itself, editable, with Copy, PDF and Word.

## Rules

- **Gaps stay visible.** A missing requirement is reported, never invented into the CV.
- **Flagged as they edit:** numbers the original doesn't state, words the posting planted, skills the CV now claims that the original never names, and wording that reads as generated.
- **Same CV handling as [CV review](09-cv-review.md#rules):** read in the browser, two pages at most, kept as a saved CV when the analysis runs.
- **Free AI tiers:** the analysis and the tailored CV are separate requests, and company pages are trimmed first when a request would be too big.

---

**For engineers:** [CV tailoring guide](../technical/features/cv-tailor.md) · [company research](../technical/features/company-research.md)
