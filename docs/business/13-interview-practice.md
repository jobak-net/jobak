# 13. Interview practice

A mock interview by voice. An AI playing the company's HR interviewer calls the member in the browser, asks questions drawn from the job description, follows up, and ends with a score and feedback. It runs on **the member's own LiveKit account**, not on Jobak's servers.

**Previous:** [12. Company research](12-company-research.md) · **Next:** [14. Find jobs elsewhere](14-find-jobs-elsewhere.md) · [All flows](README.md)

---

## The flow

<!-- diagram: business-interview -->
```mermaid
flowchart TD
    setup{"LiveKit connected<br/>in this browser?"}:::logic
    wizard["Three-step setup, with a video<br/>1 token server · 2 interviewer agent ·<br/>3 paste the ID and agent name"]:::fe
    verify["ID checked with LiveKit<br/>(no call, no cost)"]:::ext
    form["Role · company · job description<br/>(+ company research, optional)"]:::fe
    callN["The call<br/>mic · live transcript · timer · mute"]:::ext
    finish["Finish and get feedback"]:::fe
    eval["Score out of 10 · summary ·<br/>what went well · each mistake<br/>with a better answer"]:::fe
    keep["Download PDF · copy or<br/>download the transcript"]:::fe
    nofb["No feedback after 45 s:<br/>transcript kept"]:::err

    setup -->|"no"| wizard --> verify --> form
    setup -->|"yes"| form
    form --> callN --> finish --> eval --> keep
    finish -->|"agent never answered"| nofb

    classDef fe fill:#dbeafe,stroke:#2563eb,color:#1e3a8a
    classDef logic fill:#ede9fe,stroke:#7c3aed,color:#4c1d95
    classDef ext fill:#ffedd5,stroke:#ea580c,color:#7c2d12
    classDef err fill:#fee2e2,stroke:#dc2626,color:#7f1d1d
```

## Setting it up (once)

The member builds their own interviewer in LiveKit Cloud, guided by a narrated two-minute video and a three-step wizard. The wizard is on the locked page itself, and also in Settings → Interview practice.

1. **Turn on the development token server** in LiveKit and copy its ID.
2. **Create the interviewer agent** from a template, pasting Jobak's instructions, adding the `submit_evaluation` tool that sends the feedback back, and naming the agent.
3. **Paste the token server ID and the agent name**, then press Connect. LiveKit checks the ID without starting a call, and the page unlocks.

No LiveKit API key or secret is ever asked for.

## The interview

- the call opens full-window: the browser asks for the microphone, and a status line shows whether the interviewer is joining, speaking, listening or thinking;
- the transcript of both sides fills in live;
- **End without feedback** hangs up; **Finish and get feedback** asks the interviewer to wrap up and send its evaluation;
- afterwards: the score (1–10), a summary, strengths, and each mistake with what was said, why it hurts and a better answer. **Download PDF** saves it with the transcript;
- a **Last interview** row reopens it until the page is left.

## Rules

- **Nothing is saved by Jobak.** The transcript and evaluation live only on the page; Copy, Download and the PDF are how to keep them.
- **No AI key, no Jobak server:** the interviewer runs on the member's LiveKit, and its evaluation goes straight to their browser.
- **A known trade-off:** LiveKit marks the token server "for development and testing", because anyone with the ID can open calls on that project. The setup says so, and Settings shows only the ID's last four characters.

## When something goes wrong

| What the member reads | Meaning |
|---|---|
| LiveKit didn't accept this token server ID | wrong ID, or the agent's ID pasted instead |
| Allow the microphone to practise | the browser blocked the mic |
| The interviewer didn't join | the agent name doesn't match, or the agent isn't deployed (30 s wait) |
| The interviewer didn't send feedback | the agent lacks the `submit_evaluation` tool; the transcript is kept |
| The call dropped | connection lost; the transcript is kept |

---

**For engineers:** [interview practice guide](../technical/features/interview-practice.md) · [design record](../technical/design-records/specs/2026-11-24-interview-practice-livekit-design.md) · [data flow E5](../technical/system/data-flow.md#e5-browser-only-data-apify-livekit-and-steel)
