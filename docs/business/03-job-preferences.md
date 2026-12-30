# 03. Job preferences (onboarding)

A new member tells Jobak what work they want, in a few short steps. Those answers decide which jobs they see, and every AI tool reads them too.

**Previous:** [02. From visitor to member](02-visitor-to-member.md) · **Next:** [04. Connecting an AI provider](04-connecting-ai.md) · [All flows](README.md)

---

## The steps

<!-- diagram: business-onboarding -->
```mermaid
flowchart LR
    s(["Signed in,<br/>no preferences yet"]):::fe
    loc["1. Where?<br/>MENA countries, or anywhere<br/>in the world for remote work"]:::fe
    mode["2. How?<br/>on-site · hybrid · remote"]:::fe
    titles["3. What roles?<br/>job titles + keywords"]:::fe
    det["4. Anything else?<br/>contract type, seniority<br/>(optional)"]:::fe
    rev["5. Check your answers"]:::fe
    save["Jobak checks every step again<br/>and saves"]:::logic
    data[("Job preferences")]:::db
    back["Sent back to the step<br/>that is incomplete"]:::err
    next(["04. Connect an AI"]):::fe

    s --> loc
    loc -->|"chosen countries"| mode --> titles
    loc -->|"anywhere in the world:<br/>remote only, step 2 skipped"| titles
    titles --> det --> rev --> save
    save --> data --> next
    save -->|"something missing"| back

    classDef fe fill:#dbeafe,stroke:#2563eb,color:#1e3a8a
    classDef logic fill:#ede9fe,stroke:#7c3aed,color:#4c1d95
    classDef db fill:#dcfce7,stroke:#16a34a,color:#14532d
    classDef err fill:#fee2e2,stroke:#dc2626,color:#7f1d1d
```

| Step | Question on screen | What it asks for | Required |
|---|---|---|---|
| 1 | "Where do you want to work?" | MENA countries, or anywhere in the world for remote roles | yes |
| 2 | "How do you want to work?" | every arrangement they'd accept: on-site, hybrid, remote. **Skipped** when they chose anywhere in the world | yes, when shown |
| 3 | "What roles are you looking for?" | job titles, picked from Jobak's catalogue as they type, plus keywords such as skills or tools to match in postings | at least one title |
| 4 | "Any other preferences?" | contract types and seniority levels, as many of each as fit (Entry and Mid, say) | no: empty means "show everything" |
| 5 | "Check your answers" | a summary, with Edit beside each answer | — |

Pressing **Start my search** saves the answers and moves on to [connecting an AI](04-connecting-ai.md).

## Rules

- **The same checks run twice.** The page refuses to move past an incomplete step, and the server runs the same rules again when saving. A refusal on the server sends the person back to the step that needs fixing, with the reason.
- **Job titles must be real titles.** Titles are matched against Jobak's catalogue. An unknown title sends the person back to step 3.
- **Progress survives a refresh.** Answers are kept in the browser while the person goes through the steps, and cleared once saved.
- **Answers can change any time** from **Preferences** in the dashboard, which shows the same steps as tabs. Saving there never resets anything else.

## What the answers drive

| Used by | How |
|---|---|
| [Job matches](05-job-matches.md) | only jobs whose title matches a wanted title, in the chosen countries and work modes |
| The setup screen ([04](04-connecting-ai.md#the-setup-screen)) | the funnel of real job counts shown before the AI step |
| Every AI tool | the person's role defaults to their first job title; their profile goes into the prompt |

---

**For engineers:** [onboarding steps (strategy and factory)](../technical/frontend/onboarding.md) · [call chain C5](../technical/backend/call-chains.md#c5-finishing-onboarding--saving-preferences) · [data flow E1](../technical/system/data-flow.md#e1-job-preferences)
