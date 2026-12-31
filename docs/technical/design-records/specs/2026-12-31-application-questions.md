# Application questions — design

Status: built, 2026-12-31 (approach and storage chosen by the owner). Guide: [application-questions.md](../../features/application-questions.md).

## Why

Application forms often ask more than a CV and a cover letter answer: "Why do you want to join us?", "Describe a project where you used React", "What is your expected salary?", "When can you start?". Members retype the same facts on every form and write each free-text answer from scratch. This tool answers a form's questions for one job from the member's CV, the posting and a short list of facts the member keeps, with their own AI, like the other AI tools.

## Goals

- A page of its own, **Application questions**, at `/dashboard/application-questions`, in the dashboard's AI tools menu (owner's choice: its own page, not a section of cover letter or CV tailoring).
- The member gives the **job posting**, their **CV**, and the form's **questions**, added one by one with a **+ Add question** button and numbered 1 … n.
- Their AI writes an answer to each question from the CV, the posting and the member's **saved answers**.
- A question neither the CV nor the saved answers can answer (a salary, a notice period, a permit) is marked **Needs your answer** and left blank, never guessed. The member types the answer, and **Save for next time** keeps it in their saved answers.
- **Saved answers** (owner's choice: a list, not fixed fields) are kept on the member's profile, next to the name they apply with, so every form after the first gets them.
- A skill for the tool in [jobak-net/career-agent-skills](https://github.com/jobak-net/career-agent-skills), offered on the page (**Use in your own AI**) and through the MCP server, like the other tools.

## Non-goals

- Reading the questions from a form's link, or filling the form in. The member copies questions in and answers out.
- Keeping answers per job or per application. Only saved answers are kept.
- Company research (Steel) on this page. It can be added later the way cover letter and HR email have it.
- A link from cover letter or CV tailoring that carries the posting and CV over. Later, if retyping them is a nuisance.

## Anti-goals

- **An answer that claims what the member's material doesn't say.** No invented employers, years, numbers, skills, salary or dates. A missing fact is a "Needs your answer", not a plausible guess.
- **Answers that read as generated** (the cover letter's AI-tell check applies).
- **Saved answers going anywhere but the member's own AI.** They are read on the server for the member's call and are never in a log.

## The page

```
Application questions                                   [ Use in your own AI ]

Job posting   [ paste … ]          (posting check, as on the other tools)
Company [ optional ]   Job title [ optional ]
CV            [ saved CV ▾ ]  upload · paste      (the shared CV input)

Questions
 1 [ Why do you want to join us?               ]  word limit [ 150 ]  ✕
 2 [ Describe a project where you used React   ]  word limit [     ]  ✕
 3 [ What is your expected salary?             ]  word limit [     ]  ✕
 + Add question

Saved answers                                                       (collapsible)
 Expected salary      [ 30,000 EGP a month, negotiable ]  ✕
 Notice period        [ one month                      ]  ✕
 Work permit          [                                ]
 Willing to relocate  [                                ]
 Earliest start date  [                                ]
 + Add a saved answer                                    [ Save ]

                                                     [ Write the answers ]
```

Results, in question order:

```
1  Why do you want to join us?                      142 / 150 words   [ Copy ]
   [ editable answer … ]
   Drawn from: CV, posting

3  What is your expected salary?                    Needs your answer
   [ type it … ]                                     [ Save for next time ]
   Not in your CV or saved answers.
```

Plus the warnings the other tools give: words planted in the posting that made it into an answer, phrasing that reads as generated, and skills an answer claims that the CV never names.

- It starts with **one empty question**; **+ Add question** adds another, up to **15**. Each question can be removed. Numbers follow the order.
- **Word limit** is optional per question (10–500). An answer over it is flagged with its count.
- Pressing **Write the answers** opens the usual provider picker. A new CV is saved for next time, as on the other CV tools.
- The page is locked behind `AiToolGate` without a saved AI key, like the other tools.

## Saved answers

- A list of entries, each a **label** (up to 120 characters) and an **answer** (up to 500), at most **20** per member, in the member's order. Labels are unique, ignoring case and surrounding spaces.
- A new member sees five suggested labels with empty answers: Expected salary, Notice period, Work permit, Willing to relocate, Earliest start date. An entry with an empty answer is a suggestion: it isn't stored or sent.
- **Save for next time** on a "Needs your answer" adds an entry labelled with the question (cut to 120 characters) and the member's answer, or replaces the answer of an entry with the same label.
- Edited on this page only (Save writes the whole list). Shown under "the name and CVs you apply with" on the privacy page: what is kept, why, and that it goes only to the member's own AI.

## Data and API

- Migration `037_applicant_saved_answers.sql`: `user_preferences.applicant_answers JSONB NOT NULL DEFAULT '[]'`, with a CHECK that it is an array of at most 20. Next to `applicant_name` (025), so it lives and dies with the member's preferences like the name. Must apply on plain Postgres too.
- `GET /api/v1/applicant` also returns `savedAnswers: { label, answer }[]`.
- `PUT /api/v1/applicant/saved-answers` takes the whole list and returns it. 404 when the member has no preferences yet, like the name.
- `POST /api/v1/ai-tools/application-questions`:
  - body: `provider`; `job: { company?, title?, posting }` (posting bounds as cover letter's description); `cv: CvInput` (the CV tools' bounds); `questions: { text, wordLimit? }[]` (1–15, text 3–500 characters).
  - The saved answers are **read on the server**, never sent by the browser.
  - 200: `answers` in question order, each `{ status: "answered", text, words, overLimit, basis: ("cv" | "saved" | "posting")[] }` or `{ status: "needs-you", reason }`; plus `postingFindings`, `plantedWords`, `aiTells` and `unclaimedSkills`, as the other tools name them.
  - Errors: those of the other AI tool endpoints (400, 401, 409 `ai-not-connected`, 422, 429, 503).
  - Rate limit policy `ai-tools.application-questions`: 6 a minute per user.
- Contracts in `src/shared/contracts/application-questions.ts` and `applicant.ts`; error codes and messages in `src/shared/errors/error-codes.ts` if new ones are needed.

## How the answers are written

- One AI call for all the questions, at medium reasoning, retried once at low when it runs out of tokens, as HR email does. The reply's ceiling grows with the number of questions and their word limits.
- The posting is scanned first (`scanJobPosting`): invisible text stripped, planted words forbidden.
- The prompt carries the CV, the posting, the saved answers and the questions with their limits, and says: answer only from these; a fact none of them gives is `needs-you`; keep each answer under its limit; answer in the language the question is asked in; write as the member, plainly.
- The reply is read as structured output and checked on the server: word counts and limits, planted words, AI tells, and skills claimed that the CV never names (`skillsNotIn`). An answer that gives `saved` as its only basis when the member has no saved answers becomes `needs-you`.

## The skill

- `application-questions/` in career-agent-skills, version `1.0.0`: `skill.json` and `versions/1.0.0/SKILL.md`, released the way that repository's README describes (a branch and a pull request there).
- It is the same job for any assistant: ask for the posting, the CV, the questions and any limits, and the member's standing facts; answer from those only; mark what's missing; respect limits.
- Jobak serves it through the existing skills API. MCP gets `application_questions_skill` (`defineSkillTool`) and `list_saved_answers`, which returns the member's saved answers, like `get_saved_cv`. Each tool has its integration tests, and the `mcp-tools` architecture test covers both.

## Docs

- `docs/business/20-application-questions.md` (the next number) and a row in `docs/business/README.md`.
- `docs/technical/features/application-questions.md`, modelled on `hr-email.md`.
- The MCP server guide's tool list; the privacy page.

## Left to the builder

- Component split, hook names, prompt wording and the reply format, following the HR email and CV tailor modules.
- The nav icon, and whether the tool is marked `preview` like its neighbours.
- The skill's wording, within the rules above.
