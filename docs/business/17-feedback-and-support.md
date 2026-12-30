# 17. Feedback and support

How people tell Jobak what's wrong or what they'd like, and how they can help a free project. Both work without an account.

**Previous:** [16. Referrals](16-referrals.md) · **Next:** [18. Settings and account](18-settings-and-account.md) · [All flows](README.md)

---

## Feedback

<!-- diagram: business-feedback -->
```mermaid
flowchart TD
    form["/feedback<br/>category · message · email (optional)"]:::fe
    bot{"Looks like a bot?<br/>hidden field filled, or<br/>sent within 3 seconds"}:::logic
    fake["Told 'received',<br/>nothing kept"]:::err
    limit{"Too many?<br/>3 a minute per person ·<br/>5 a minute site-wide"}:::logic
    slow["Asked to wait a moment"]:::err
    keep[("Feedback stored,<br/>linked to the member if signed in")]:::db
    ping["The team's Telegram chat<br/>gets a copy"]:::fe
    thanks["Thank you"]:::fe

    form --> bot
    bot -->|"yes"| fake
    bot -->|"no"| limit
    limit -->|"yes"| slow
    limit -->|"no"| keep --> thanks
    keep -.-> ping

    classDef fe fill:#dbeafe,stroke:#2563eb,color:#1e3a8a
    classDef logic fill:#ede9fe,stroke:#7c3aed,color:#4c1d95
    classDef db fill:#dcfce7,stroke:#16a34a,color:#14532d
    classDef err fill:#fee2e2,stroke:#dc2626,color:#7f1d1d
```

| Field | Rule |
|---|---|
| Category | bug, a listing problem, a feature idea, praise, or other |
| Message | 10 to 4,000 characters |
| Email | optional, so Jobak can reply; kept only if it looks like an email |
| Page | the page it was sent from, kept short |

**Rules**
- **Open to everyone.** A signed-in member's feedback is linked to them, and a visitor's isn't.
- **Bots get a quiet "received".** A filled hidden field, or a form sent within three seconds of opening, is thrown away without telling the sender.
- **Two flood guards:** three a minute per person in the app, and five a minute across everyone in the database itself.
- **The team hears about it straight away.** Each stored submission is sent to the team's Telegram chat (the same bot as the job collection alert): its category, page, message and reply address, never the member's account. If that fails, the feedback is still stored and the sender still sees "Thank you". An install without a Telegram bot just stores it.
- **Feedback outlives the account.** If a member deletes their account, their feedback stays, unlinked from them.

## Support ("Buy me a coffee")

`/support` explains that Jobak is free and stays free, and lists ways to help, most of which cost nothing:

1. **Star the repository** on GitHub;
2. **Report what's broken**, through the feedback form;
3. **Send it to someone job-hunting**, especially in Egypt, Saudi Arabia or the UAE;
4. **Publish your profile** to the [talent directory](07-talent-directory.md);
5. **Tip**, with nothing on the site locked behind it. The page has room for wallet addresses, with a warning to match the network exactly. None are listed yet.

The site footer carries a short "Buy me a coffee" strip, and the referral page has a "Built in the open" note linking to the repository.

## A gap

The support page asks people to publish their profile, but the app has no way to do that yet ([07](07-talent-directory.md#gaps-worth-knowing)).

---

**For engineers:** [API guide](../technical/backend/api.md) · [rate limits](../technical/backend/rate-limit.md)
