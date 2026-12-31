import { ServiceUnavailableError } from "@/backend/shared/exceptions";
import { findAiTells, plantedWordsIn, scanJobPosting } from "@/shared/ai-tools";
import type { ApplicationQuestionsRequest, ApplicationQuestionsResponse } from "@/shared/contracts/application-questions";

import { completeWithRetry, type AiClientForUser } from "../../shared/application/complete-with-retry";
import { replyCeiling } from "../../shared/application/token-budget";
import { skillsNotIn } from "../../shared/domain/claims";
import {
  answerTokenBudget,
  buildApplicationQuestionsPrompt,
  readApplicationAnswers,
} from "../domain/application-questions-prompt";
import type { SavedAnswersReader } from "../domain/saved-answers";

/**
 * `POST /api/v1/ai-tools/application-questions`: a form's extra questions,
 * answered by the user's own AI, following the Application questions skill.
 *
 *   1. the facts: the CV sent with the request and the member's saved answers
 *      (read on the server, never sent by the browser);
 *   2. the posting is scanned (`scanJobPosting`): invisible text stripped,
 *      planted words forbidden;
 *   3. one call at medium reasoning, its ceiling sized by the questions' word
 *      limits; a reply that thinks through it is retried once at low;
 *   4. the reply is read (`readApplicationAnswers`) and the answered texts
 *      checked: phrasing that reads as generated, planted words that made it
 *      in, and skills the answers claim that the CV and saved answers never
 *      name (`skillsNotIn`).
 *
 * Throws what `clientForUser` and `AiClient.complete` throw, plus a 503 when
 * the reply has no usable answers.
 */
export class AnswerApplicationQuestionsUseCase {
  constructor(
    private readonly savedAnswers: SavedAnswersReader,
    private readonly aiFor: AiClientForUser,
  ) {}

  async execute(user: { id: string }, request: ApplicationQuestionsRequest): Promise<ApplicationQuestionsResponse> {
    const [saved, ai] = await Promise.all([this.savedAnswers.forUser(user.id), this.aiFor(user.id, request.provider)]);
    const scan = scanJobPosting(request.job.posting);
    const prompt = buildApplicationQuestionsPrompt(request, saved, scan);
    const budget = answerTokenBudget(request.questions);

    const call = {
      system: prompt.system,
      messages: [{ role: "user" as const, content: prompt.user }],
      maxTokens: replyCeiling(prompt, budget),
      reasoning: "medium" as const,
      // A little variety in wording; ignored by models that fix their own.
      temperature: 0.5,
    };
    let reply = await completeWithRetry(ai, call, "application-questions");
    if (reply.finishReason === "length") {
      console.warn(`[application-questions] hit the token limit (${reply.usage?.outputTokens ?? "?"} tokens); retrying at low reasoning`);
      reply = await completeWithRetry(ai, { ...call, maxTokens: budget.min, reasoning: "low" }, "application-questions");
    }
    if (reply.finishReason === "length") throw new ServiceUnavailableError(`${reply.provider} cut the answers off at the token limit`);

    const answers = readApplicationAnswers(reply.text, request.questions, saved.length);
    if (!answers) throw new ServiceUnavailableError(`${reply.provider} didn't return usable answers`);

    const written = answers.flatMap((answer) => (answer.status === "answered" ? [answer.text] : [])).join("\n");
    // What the applicant's own material says: a skill outside it is a claim to check.
    const facts = [request.cv.text, ...saved.map((s) => `${s.label}: ${s.answer}`)].join("\n");
    return {
      answers,
      provider: reply.provider,
      model: reply.model,
      styleFlags: findAiTells(written),
      postingFindings: scan.findings,
      plantedWordsInAnswers: plantedWordsIn(written, scan.plantedWords),
      unsupportedSkills: skillsNotIn(written, request.job.posting, facts, [request.job.company, request.job.title]),
    };
  }
}
