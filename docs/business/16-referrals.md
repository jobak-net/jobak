# 16. Referrals

Every member has a personal link to share. When someone signs up through it, they appear on the member's referral page. Word of mouth is Jobak's main way of growing, and this is how it's counted.

**Previous:** [15. Application tracker](15-application-tracker.md) · **Next:** [17. Feedback and support](17-feedback-and-support.md) · [All flows](README.md)

---

## The flow

<!-- diagram: business-referrals -->
```mermaid
flowchart TD
    member["Member: Refer a friend<br/>link · Copy · WhatsApp · LinkedIn · Email"]:::fe
    friend(["Friend opens the link<br/>jobak.net/?ref=code"]):::fe
    cookie[("Code remembered in<br/>the friend's browser, 30 days")]:::db
    signup["Friend signs up"]:::fe
    claim{"Account under 7 days old?<br/>Not their own code?<br/>Not already referred?"}:::logic
    count[("Referral recorded")]:::db
    list["Shows on the member's page<br/>as 'Omar H.'"]:::fe
    ignored["Not counted"]:::err

    member --> friend --> cookie --> signup --> claim
    claim -->|"yes"| count --> list
    claim -->|"no"| ignored

    classDef fe fill:#dbeafe,stroke:#2563eb,color:#1e3a8a
    classDef logic fill:#ede9fe,stroke:#7c3aed,color:#4c1d95
    classDef db fill:#dcfce7,stroke:#16a34a,color:#14532d
    classDef err fill:#fee2e2,stroke:#dc2626,color:#7f1d1d
```

## Steps

1. The member opens **Refer a friend**. Their link carries a code made from their account.
2. They share it: **Copy link**, the phone's share sheet where available, WhatsApp, LinkedIn or email, with a ready-written message.
3. A friend opens the link. Any page on the site works: the code is remembered in their browser for **30 days**.
4. The friend signs up. On their first visit to the dashboard, Jobak records the referral if the rules below hold.
5. The friend appears in the member's list by first name and last initial ("Omar H."), with when they joined.

## Rules

| Rule | Why |
|---|---|
| The code is remembered for 30 days | covers "opened the link, signed up a few days later" |
| Only accounts **under 7 days old** can be claimed | an existing member can't be counted just by opening a friend's link |
| Not your own code | no self-referrals |
| One referrer per person | the first claim wins |
| A malformed code is ignored | anything else in `?ref=` is dropped, never stored |
| Friends are shown by first name and last initial | no emails, no full names |

If the list can't be loaded, the page says so, and the link still works.

## A wording gap

The page says "Signing up within 30 days of opening your link connects them to you." That's true for the cookie, but the claim also needs the new account to be **under 7 days old** when it reaches the dashboard. In practice, a friend who signs up and goes straight into the app is counted.

---

**For engineers:** [data flow E7](../technical/system/data-flow.md#e7-referral-attribution) · [proxy](../technical/backend/proxy.md)
