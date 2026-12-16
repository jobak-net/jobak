# 11. Email to HR

One short, natural email to HR, a recruiter or a hiring manager, written from the member's own facts. **Jobak never sends it:** the member copies it, or opens it in their own mail app.

**Previous:** [10. CV tailoring](10-cv-tailoring.md) · **Next:** [12. Company research](12-company-research.md) · [All flows](README.md)

---

## The flow

<!-- diagram: business-hr-email -->
```mermaid
flowchart LR
    purpose["What is it for?<br/>(10 purposes)"]:::fe
    fields["Only the fields that<br/>purpose needs"]:::fe
    say["Name · recipient (optional) ·<br/>what to say · tone"]:::fe
    write["The member's AI writes it"]:::ext
    check["Checks: planted words ·<br/>skills not in their material ·<br/>AI-sounding phrases"]:::logic
    out["Subject + email (editable) ·<br/>before you send it"]:::fe
    send["Copy, or open in<br/>their own mail app"]:::fe

    purpose --> fields --> say --> write --> check --> out --> send

    classDef fe fill:#dbeafe,stroke:#2563eb,color:#1e3a8a
    classDef logic fill:#ede9fe,stroke:#7c3aed,color:#4c1d95
    classDef ext fill:#ffedd5,stroke:#ea580c,color:#7c2d12
```

## The ten purposes

| Purpose | Asks for |
|---|---|
| Apply for a job | company, position, the posting (optional), a saved CV |
| Follow up | company, position, what they're following up on |
| Reply to HR | **HR's message** (required), their answers |
| About an interview | the invitation (optional): confirm, reschedule or ask |
| Thank you after an interview | company, position, a point they discussed |
| Salary or offer | the offer and **what they'd like to ask** (required) |
| Reach out to a recruiter | company, position, the posting, a saved CV |
| Ask for a referral | company, position, the posting, a saved CV, how they know the person |
| After a rejection | HR's message (optional), asking for feedback or other roles |
| Improve my draft | **their draft** (required), what to change |

Tones: short and direct, friendly (the default), or formal. [Company research](12-company-research.md) is offered for the three purposes that take a posting: apply, reach out and ask for a referral.

## Rules

- **Dates, figures and names come only from the member.** The AI never invents a date, an amount, a name, a connection or a skill. A missing detail goes into **before you send it** ("Notice period not provided"), never into a made-up value.
- **The recipient's address** is used only to fill in the mail app. The AI never sees it.
- **Without a CV the email says less, never more.** Their profile's roles, skills and level are used instead.
- **Placeholders stay visible.** If the AI leaves a `[Start Date]`, it stays in the email and is added to the notes, so the member sees it.
- **No template phrases:** no "I hope this email finds you well", no flattery, no exclamation marks, no emojis.
- **Attachments are theirs to add.** The notes remind them to attach their CV.

---

**For engineers:** [HR email guide](../technical/features/hr-email.md)
