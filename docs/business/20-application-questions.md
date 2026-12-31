# 20. Application questions

Many application forms ask more than a CV answers: why this company, a project they're proud of, their expected salary, when they can start. The member pastes the form's questions and gets an answer for each, written by their own AI from their CV, the job posting and the facts they keep for forms. **An answer the material can't give is left for the member, never guessed.**

**Previous:** [19. AI assistants](19-ai-assistants.md) · [All flows](README.md)

---

## The flow

<!-- diagram: business-application-questions -->
```mermaid
flowchart LR
    job["The posting ·<br/>company and title (optional)"]:::fe
    cv["Their CV<br/>(saved, upload or paste)"]:::fe
    qs["The questions<br/>(1–15, each with an optional word limit)"]:::fe
    saved["Saved answers<br/>(salary, notice period…)"]:::fe
    write["The member's AI answers"]:::ext
    check["Checks: word limits ·<br/>planted words · skills not in the CV ·<br/>AI-sounding phrases"]:::logic
    out["An answer per question (editable),<br/>or Needs your answer"]:::fe
    keep["Save for next time"]:::fe

    job --> write
    cv --> write
    qs --> write
    saved --> write
    write --> check --> out
    out -->|"a fact only they have"| keep --> saved

    classDef fe fill:#dbeafe,stroke:#2563eb,color:#1e3a8a
    classDef logic fill:#ede9fe,stroke:#7c3aed,color:#4c1d95
    classDef ext fill:#ffedd5,stroke:#ea580c,color:#7c2d12
```

## What the member does

1. Pastes the **job posting** (required) and, optionally, the company and job title. The posting is checked for text planted for AI tools as it's pasted.
2. Picks a **saved CV**, uploads one or pastes it. A new CV is kept for next time, as on the other CV tools.
3. Adds the **questions**, one per row, with **+ Add question** (up to 15), each with a word limit if the form gives one.
4. Checks the **saved answers**: facts a CV doesn't hold. A new member sees five suggestions to fill in (expected salary, notice period, work permit, willing to relocate, earliest start date) and can add their own.
5. Presses **Write the answers** and picks a saved key.

Each answer comes back under its question, editable, with its word count against the limit and what it was drawn from (the CV, the saved answers, the posting). A question the material can't answer says **Needs your answer**: the member types it, and **Save for next time** keeps it in their saved answers.

## Rules

- **Nothing is invented.** Experience comes only from the CV, standing facts only from the saved answers, and what the company does only from the posting.
- **Missing facts are the member's.** Salary, notice period, a start date: if no saved answer gives it, the answer is left for them.
- **Word limits are kept.** An answer over its limit is flagged with its count.
- **Each answer is in the question's language.**
- **Saved answers** are up to 20, each a label and an answer, kept in the profile and sent only to the member's own AI, with the questions. An empty one is never saved.
- **Checked like the other tools:** planted words that reached an answer, phrasing that reads as generated, and skills an answer claims that the CV never names.
- **Use in your own AI** gives the same method to any assistant, and the MCP tools let one read the saved answers.

---

**For engineers:** [Application questions guide](../technical/features/application-questions.md)
