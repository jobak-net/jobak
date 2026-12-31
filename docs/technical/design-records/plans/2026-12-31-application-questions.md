# Application questions Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A dashboard AI tool that answers an application form's questions for one job from the member's CV, the posting and their saved answers, with a skill and MCP tools.

**Architecture:** Saved answers are a JSONB list on `user_preferences` (migration 037), owned by the `applicant` module (read with the name and CVs, written by `PUT /api/v1/applicant/saved-answers`). The tool is a new `application-questions/` slice in the backend `ai-tools` module (prompt, reply reader, schema, use case) and in the frontend `ai-tools` module (api, hooks, components, view), built like HR email and CV tailoring. MCP gets a skill tool and a read tool; the skill lives in `career-agent-skills`.

**Tech Stack:** Next 16 App Router, TypeScript, Zod, Postgres, TanStack Query, node:test.

**Spec:** `docs/technical/design-records/specs/2026-12-31-application-questions.md`

## Global Constraints

- Page `/dashboard/application-questions`, title "Application questions", in the AI tools menu, locked behind `AiToolGate`.
- Questions: 1–15; text 3–500 characters; optional word limit 10–500. The page starts with one empty question.
- Saved answers: at most 20; label ≤ 120, answer ≤ 500; labels unique ignoring case and surrounding spaces; entries with an empty answer are neither stored nor sent.
- Suggested labels, in this order: Expected salary, Notice period, Work permit, Willing to relocate, Earliest start date.
- A question the material can't answer is `needs-you`, never guessed. Answers in the language the question is asked in.
- Saved answers are read on the server for the AI call; the browser never sends them to the AI endpoint; never logged.
- Rate limit policy `ai-tools.application-questions`: 6 a minute per user. Saved answers use the existing `applicant` policy.
- Posting bounds as cover letter's description (80–12,000); CV bounds the CV tools' (`cvInputSchema`).
- Skill name `application-questions`, version `1.0.0`; MCP tools `application_questions_skill` and `list_saved_answers`.
- Project rules (AGENTS.md): routes via `withMiddlewares`; Zod schema per file with `satisfies`; frontend over HTTP only; tests in `tests/`; docs portal rebuilt (`node docs/site/tools/build.mjs`).
- Commit only when the owner asks; the skills repo change stays on a local branch until asked.

## Review Focus

1. **Arabic or mixed-language questions:** word counts must count Arabic words (letters of any script), so limits work for them. Test in Task 1.
2. **A model that skips or renumbers answers:** every question still gets an entry, in question order; a missing one is `needs-you`. Test in Task 4.
3. **A model that answers a salary question with "negotiable" and basis `saved` when nothing is saved:** becomes `needs-you`. Test in Task 4.
4. **Save for next time with a label already saved (other case):** replaces that entry's answer, doesn't add a duplicate the API would refuse. Test in Task 7.
5. **A member without preferences yet:** saving answers is a 404 with the onboarding message, like the name; the page still loads with an empty list. Test in Task 2.

---

### Task 1: Contracts and word count

**Files:**
- Create: `src/shared/ai-tools/word-count.ts`; export from `src/shared/ai-tools/index.ts`
- Create: `src/shared/contracts/application-questions.ts`
- Modify: `src/shared/contracts/applicant.ts`
- Test: `tests/unit/shared/ai-tools/word-count.test.ts`

**Interfaces:**
- Produces:
  - `countWords(text: string): number` — whitespace-separated tokens containing a letter or digit of any script (`/[\p{L}\p{N}]/u`).
  - applicant: `APPLICANT_SAVED_ANSWERS_API_PATH = "/api/v1/applicant/saved-answers"`; `APPLICANT_LIMITS.savedAnswers = 20`, `.savedAnswerLabel = 120`, `.savedAnswerText = 500`; `SUGGESTED_ANSWER_LABELS` (the five, `as const`); `interface SavedAnswer { label: string; answer: string }`; `ApplicantResponse.savedAnswers: SavedAnswer[]`; `interface UpdateSavedAnswersRequest { savedAnswers: SavedAnswer[] }`; header comment lists the new endpoint.
  - application-questions: `APPLICATION_QUESTIONS_API_PATH = "/api/v1/ai-tools/application-questions"`; `APPLICATION_QUESTIONS_LIMITS = { company: 120, jobTitle: 160, postingMin: 80, postingMax: 12_000, questions: 15, questionMin: 3, questionMax: 500, wordLimitMin: 10, wordLimitMax: 500 }`; `ANSWER_BASES = ["cv", "saved", "posting"] as const`, `AnswerBasis`; `FormQuestion { text: string; wordLimit?: number }`; `ApplicationQuestionsRequest { provider: AiProviderId; job: { company: string; title: string; posting: string }; cv: CvInput; questions: FormQuestion[] }`; `QuestionAnswer = { status: "answered"; text: string; words: number; overLimit: boolean; basis: AnswerBasis[] } | { status: "needs-you"; reason: string }`; `ApplicationQuestionsResponse { answers: QuestionAnswer[]; provider: AiProviderId; model: string; styleFlags: string[]; postingFindings: PostingFinding[]; plantedWordsInAnswers: string[]; unsupportedSkills: string[] }`. Header comment in the style of `hr-email.ts` (statuses, saved answers read on the server).

- [ ] **Step 1:** Test `countWords`: `"Built a React app" → 4`; `"  " → 0`; `"— 3 years —" → 2`; `"أعمل مطور واجهات منذ ثلاث سنوات" → 6`; `"React/Next.js, TypeScript" → 2`.
- [ ] **Step 2:** Run `node --import tsx --import ./tests/support/hooks.mjs --test tests/unit/shared/ai-tools/word-count.test.ts`. Expected: FAIL (module missing).
- [ ] **Step 3:** Implement `countWords` and the contracts above.
- [ ] **Step 4:** Rerun. Expected: PASS. `pnpm exec tsc --noEmit` shows only errors where `ApplicantResponse` is built without `savedAnswers` (fixed in Task 2).

### Task 2: Saved answers storage and API

**Files:**
- Create: `db/supabase/037_applicant_saved_answers.sql`
- Modify: `src/backend/modules/applicant/domain/applicant.repository.ts`, `infrastructure/pg-applicant.repository.ts`, `application/applicant.use-cases.ts`, `composition.ts` (VERSION 2)
- Create: `src/backend/modules/applicant/validation/saved-answers-schema.ts`
- Create: `src/app/api/v1/(account)/applicant/saved-answers/route.ts`
- Test: `tests/unit/backend/applicant/validation/saved-answers-schema.test.ts`, `tests/integration/applicant/saved-answers.test.ts`

**Interfaces:**
- Consumes: Task 1 contracts.
- Produces: repository `savedAnswers(userId): Promise<SavedAnswer[]>`, `setSavedAnswers(userId, answers: SavedAnswer[]): Promise<boolean>` (false without a preferences row); `GetSavedAnswersUseCase.execute(userId): Promise<SavedAnswer[]>`; `UpdateSavedAnswersUseCase.execute(userId, answers): Promise<{ savedAnswers: SavedAnswer[] }>` (trims, drops empty answers, `NotFoundError("Finish onboarding first")`); module keys `savedAnswers` and `setSavedAnswers`; `GetApplicantUseCase` adds `savedAnswers`; `savedAnswersSchema` (body `{ savedAnswers }`, `satisfies z.ZodType<UpdateSavedAnswersRequest>`).

- Migration: `ALTER TABLE user_preferences ADD COLUMN IF NOT EXISTS applicant_answers JSONB NOT NULL DEFAULT '[]'::jsonb`, a named CHECK `jsonb_typeof = 'array' AND jsonb_array_length <= 20` (drop-if-exists first, as 025 does), header comment in 025's style.

- [ ] **Step 1:** Schema tests: accepts 20 entries; refuses 21; refuses label 121 chars and answer 501 chars; refuses `"Notice period"` with `" notice PERIOD "`; trims labels; accepts an empty answer.
- [ ] **Step 2:** Integration tests (pattern: `tests/integration/applicant/applicant.test.ts`): before preferences, PUT is 404 and GET returns `savedAnswers: []`; after preferences, PUT `[{Expected salary, "30,000 EGP a month"}, {Notice period, ""}]` returns and GET shows only the salary entry; PUT `[]` clears; duplicate labels are 400; another user's list isn't visible (`createUser` + repository read).
- [ ] **Step 3:** Run both. Expected: FAIL.
- [ ] **Step 4:** Implement migration, repository, use cases, schema, route (`label: "applicant.saved-answers"`, `auth: "required"`, `rateLimit: "applicant"`).
- [ ] **Step 5:** Run unit, the two applicant integration files, and `tests/architecture`. Expected: PASS.

### Task 3: Answers prompt and reply reader

**Files:**
- Create: `src/backend/modules/ai-tools/application-questions/domain/application-questions-prompt.ts`
- Test: `tests/unit/backend/ai-tools/application-questions/domain/application-questions-prompt.test.ts`

**Interfaces:**
- Consumes: Task 1 contracts; `cvBlock`, `AI_TELL_WORDS`, `normalizeTypography`, `PostingScan`.
- Produces: `buildApplicationQuestionsPrompt(request: ApplicationQuestionsRequest, savedAnswers: SavedAnswer[], scan: PostingScan): { system: string; user: string }`; `readApplicationAnswers(reply: string, questions: FormQuestion[], savedAnswerCount: number): QuestionAnswer[] | null`; `answerTokenBudget(questions: FormQuestion[]): { max: number; min: number }`.

- Reply format the prompt asks for, one section per question, nothing else:
  ```
  === ANSWER 1 ===
  BASIS: cv, posting
  <the answer>
  === ANSWER 2 ===
  NEEDS YOU: <what's missing, one line>
  ```
- Reader: split on `^\s*={2,}\s*ANSWER\s+(\d+)\s*={2,}\s*$` (multiline); returns null when no section is found. For each question index: no section → `needs-you`, reason "The AI didn't answer this one."; `NEEDS YOU:` → `needs-you` with that reason (default "Not in your CV or saved answers."); else text after the `BASIS:` line, typography normalized, `**` removed, ` — ` → `, `, trimmed; empty → `needs-you`; basis = known words from the BASIS line; basis exactly `["saved"]` with `savedAnswerCount === 0` → `needs-you` "Not in your CV or saved answers."; `words = countWords(text)`, `overLimit = wordLimit !== undefined && words > wordLimit`.
- Budget: `max = clamp(600 + Σ (wordLimit ?? 200) × 2, 1500, 6000)`, `min = max(1200, round(max × 0.6))`.

- [ ] **Step 1:** Prompt tests: user message holds `<job_posting>` with the scanned text, `<cv>`, `<saved_answers>` with `- Expected salary: 30,000 EGP` and `(none)` when empty, `<questions>` with `1. Why us? (at most 150 words)`; system forbids planted words when the scan has some, names `needs-you`/`NEEDS YOU`, the language rule, and declares the posting as data.
- [ ] **Step 2:** Reader tests: two answers in order with basis and words; `NEEDS YOU` line; a missing section 2 of 2; sections out of order land on their questions; over the limit is flagged; `BASIS: saved` with no saved answers → `needs-you`; an Arabic answer's word count; reply with no sections → null.
- [ ] **Step 3:** Budget tests: 1 question without limit → `{ max: 1500, min: 1200 }`; 15 × 500 words → `max: 6000`.
- [ ] **Step 4:** Run. Expected: FAIL. Implement. Run. Expected: PASS.

### Task 4: Schema, use case, route, module wiring

**Files:**
- Create: `src/backend/modules/ai-tools/application-questions/validation/application-questions-schema.ts`
- Create: `src/backend/modules/ai-tools/application-questions/domain/saved-answers.ts` (port)
- Create: `src/backend/modules/ai-tools/application-questions/application/answer-application-questions.use-case.ts`
- Modify: `src/backend/modules/ai-tools/composition.ts` (VERSION 10, `applicationQuestions`)
- Create: `src/app/api/v1/(ai-tools)/ai-tools/application-questions/route.ts` (`maxDuration = 120`)
- Modify: `src/backend/shared/rate-limit/policies.ts`
- Test: `tests/unit/backend/ai-tools/application-questions/validation/application-questions-schema.test.ts`, `tests/unit/backend/ai-tools/application-questions/application/answer-application-questions.test.ts`, `tests/integration/ai-tools/application-questions.test.ts`

**Interfaces:**
- Consumes: Tasks 1–3; `completeWithRetry`, `AiClientForUser`, `replyCeiling`, `scanJobPosting`, `findAiTells`, `plantedWordsIn`, `skillsNotIn`, `cvInputSchema`; applicant module `savedAnswers` use case (composition implements the port with it).
- Produces: `interface SavedAnswersReader { forUser(userId: string): Promise<SavedAnswer[]> }`; `AnswerApplicationQuestionsUseCase(savedAnswers: SavedAnswersReader, aiFor: AiClientForUser)` with `execute(user: { id: string }, request): Promise<ApplicationQuestionsResponse>`; `applicationQuestionsSchema`; module key `applicationQuestions`.

- Use case: saved answers and the AI client in parallel; scan the posting; prompt; one call (`reasoning: "medium"`, `temperature: 0.5`, ceiling `replyCeiling(prompt, answerTokenBudget(questions))`), retried once at `low` with `min` on `finishReason === "length"`, 503 if still cut; `readApplicationAnswers` null → 503 "`<provider>` didn't return usable answers"; checks over the answered texts joined: `styleFlags`, `plantedWordsInAnswers`, `unsupportedSkills = skillsNotIn(joined, posting, cv.text + saved answers, [company, title])`.

- [ ] **Step 1:** Schema tests: 0 and 16 questions refused; question of 2 chars refused; word limit 9 and 501 refused, absent accepted; posting under 80 refused; company/title may be "".
- [ ] **Step 2:** Use case tests with a fake AI client (`complete` records the request, returns `{ text, finishReason, provider: "groq", model: "m", usage }`) and a fake reader: the saved answers reach the prompt; an answer naming a skill the CV lacks lands in `unsupportedSkills`; a `length` reply is retried once at `low`; two `length` replies → `ServiceUnavailableError`; an unusable reply → `ServiceUnavailableError`.
- [ ] **Step 3:** Integration test (pattern: `tests/integration/job-search/match-refresh.test.ts`, `startGroqStub`, saved Groq key): with preferences and a saved answer, POST returns 200 with answers in order and the stub saw the saved answer in its prompt; without a key → 409 `ai-not-connected`.
- [ ] **Step 4:** Run. Expected: FAIL. Implement. Run unit, the integration file, `tests/architecture`. Expected: PASS.

### Task 5: MCP tools

**Files:**
- Create: `src/backend/modules/mcp/tools/application-questions-skill.tool.ts`, `list-saved-answers.tool.ts`; modify `tools/index.ts`
- Modify: `src/frontend/modules/ai-assistants/lib/examples.ts` (summaries; an example "Answer form questions": `application_questions_skill`, `list_saved_answers`, `list_saved_cvs`, `get_saved_cv`)
- Test: modify `tests/integration/mcp/mcp.test.ts`, `tests/integration/mcp/skills.test.ts`; new test in `mcp.test.ts` for `list_saved_answers`

**Interfaces:**
- Produces: `application_questions_skill` (`defineSkillTool`, skill `application-questions`, title "Application questions method"); `list_saved_answers` (`defineTool`, `readOnly: true`, `group: "profile"`, no input, returns `{ savedAnswers }`).

- [ ] **Step 1:** Update the tool-name list (twelve tools), the skill-tools list, the read-only list, `SKILLS` in `skills.test.ts`; add "list_saved_answers returns the saved answers" (save via the route, call the tool).
- [ ] **Step 2:** Run `tests/integration/mcp`. Expected: FAIL. Implement. Run `tests/integration/mcp`, `tests/architecture`, `tests/unit/frontend/ai-assistants`. Expected: PASS.

### Task 6: Frontend data layer and saved-answer helpers

**Files:**
- Modify: `src/frontend/modules/ai-tools/api/applicant.api.ts`, `applicant.mutations.ts` (`saveSavedAnswers`, `useSaveSavedAnswers`)
- Create: `src/frontend/modules/ai-tools/application-questions/api/application-questions.api.ts`, `.mutations.ts`, `.loader.ts`
- Create: `src/frontend/modules/ai-tools/application-questions/lib/saved-answers.ts`
- Modify: `src/frontend/modules/ai-tools/server.ts`
- Test: `tests/unit/frontend/ai-tools/application-questions/lib/saved-answers.test.ts`

**Interfaces:**
- Produces: `answerApplicationQuestions(request): Promise<ApplicationQuestionsResponse>`, `useAnswerApplicationQuestions()`; `loadApplicationQuestionsPage(): Promise<ApplicationQuestionsPage>` with `{ unlocked, savedCvs, savedAnswers, ai, skill }` (skill from `skillApiPath("application-questions")`); `withSuggestions(saved: SavedAnswer[]): SavedAnswer[]` (saved first, then the suggested labels not already saved, ignoring case, with empty answers); `keepAnswer(list: SavedAnswer[], label: string, answer: string): SavedAnswer[] | null` (label cut to 120; replaces the answer of a same-label entry ignoring case and spaces; else appends; null when it would make 21 non-empty entries); `toSave(list: SavedAnswer[]): SavedAnswer[]` (trimmed, empty answers dropped).

- [ ] **Step 1:** Tests: `withSuggestions([])` → five empty suggestions in order; `withSuggestions([{ label: "notice period", answer: "1 month" }])` keeps it first and omits "Notice period"; `keepAnswer` replaces `" EXPECTED salary "`, appends a new label, cuts a 200-char label to 120, returns null at 20 non-empty; `toSave` drops blank answers and trims.
- [ ] **Step 2:** Run. Expected: FAIL. Implement. Run. Expected: PASS.

### Task 7: The page

**Files:**
- Create in `src/frontend/modules/ai-tools/application-questions/`: `hooks/use-application-questions.ts`, `hooks/use-saved-answers.ts`, `lib/questions.ts`, `components/application-questions-tool.tsx`, `components/application-questions-form.tsx`, `components/question-list.tsx`, `components/saved-answers-panel.tsx`, `components/answers-result.tsx`, `views/application-questions-view.tsx`
- Modify: `src/frontend/modules/ai-tools/index.ts`, `src/frontend/modules/dashboard/config/nav-items.ts` (after "Email to HR": `{ href: "/dashboard/application-questions", label: "Application questions", icon: ListChecks, preview: true }`)
- Create: `src/app/(protected)/dashboard/application-questions/page.tsx`
- Test: `tests/unit/frontend/ai-tools/application-questions/lib/questions.test.ts`

**Interfaces:**
- Consumes: Task 6; `useCvInput`, `CvInput`, `PostingCheck`, `ProviderPickerDialog`, `ResultArea`, `ToolInput`, `SkillButton`.
- Produces: `lib/questions.ts`: `type DraftQuestion = { id: string; text: string; wordLimit: string }`; `newQuestion(): DraftQuestion`; `toFormQuestions(drafts: DraftQuestion[]): FormQuestion[]` (trimmed text, blank questions dropped, `wordLimit` parsed when a whole number, else omitted); `questionProblems(drafts): string[]` (none filled; a text under 3 or over 500; a limit outside 10–500).
- Hook behaviour: one empty question at start; add up to 15; remove (never below one); Write opens the picker; on success, results keyed to the sent questions; answered texts editable with a live `countWords`; `needs-you` gets an input and **Save for next time** (`keepAnswer` → save the whole list → update the panel; null → "You already have 20 saved answers"); the CV is remembered like CV tailoring; the saved-answers panel saves with `toSave(list)`.
- Copy per spec's page sketch: page description "Answers to the extra questions on an application form, from your CV, the job posting and your saved answers, written by your own AI."; button "Write the answers"; empty result title "No answers yet".

- [ ] **Step 1:** `questions.ts` tests: blank drafts dropped; `"150"` → 150, `"abc"`/`""` → omitted; problems for no questions, a 2-char question, a limit of 9.
- [ ] **Step 2:** Run. Expected: FAIL. Implement helpers, hooks, components, view, page, nav, entries.
- [ ] **Step 3:** Run `pnpm test`, `pnpm lint`, `pnpm exec tsc --noEmit`. Expected: PASS.
- [ ] **Step 4:** Build and look at the page in a browser (`pnpm build` with placeholder Clerk keys, `AUTH_ENABLED=false`, `DATABASE_URL` on `jobak_e2e_test` as the E2E run does; never the developer's `.env.local` database): add and remove questions, the saved-answers panel, the locked state without a key. Expected: no console errors; layout matches the other tools.

### Task 8: Skill, docs, privacy

**Files:**
- In `../career-agent-skills` on branch `feat/application-questions-skill`: `application-questions/skill.json`, `application-questions/versions/1.0.0/SKILL.md`, README table row.
- Jobak: `docs/business/20-application-questions.md` + row in `docs/business/README.md`; `docs/technical/features/application-questions.md`; `docs/technical/features/mcp-server.md` tool list; `src/frontend/modules/marketing/views/privacy-view.tsx` (saved answers under the name and CVs); module comment in `src/frontend/modules/ai-tools/index.ts`; spec status → built.

- [ ] **Step 1:** Write the skill (asks for the posting, CV, questions with limits and standing facts; answers only from those; marks what's missing; respects limits; answers in the question's language; plain wording). Run `node scripts/validate.mjs` there. Expected: passes.
- [ ] **Step 2:** Write the docs and privacy text. Run `node docs/site/tools/build.mjs`. Expected: links resolve.
- [ ] **Step 3:** Run `pnpm test`, `pnpm lint`, `pnpm exec tsc --noEmit`, the full integration suite. Expected: PASS.
