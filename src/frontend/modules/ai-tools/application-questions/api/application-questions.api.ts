import { clientFetch, unwrap } from "@/frontend/shared/api";
import {
  APPLICATION_QUESTIONS_API_PATH,
  type ApplicationQuestionsRequest,
  type ApplicationQuestionsResponse,
} from "@/shared/contracts/application-questions";

/*************** Mutations ***************/

/**
 * Answers a form's questions with the user's own AI: `POST /api/v1/ai-tools/application-questions`.
 * Throws an `ApiError` — `ai-not-connected`, `ai-key-rejected`,
 * `ai-provider-limited`, `rate-limited`, or 503 when the AI didn't deliver.
 */
export async function answerApplicationQuestions(request: ApplicationQuestionsRequest): Promise<ApplicationQuestionsResponse> {
  return unwrap(await clientFetch<ApplicationQuestionsResponse>(APPLICATION_QUESTIONS_API_PATH, { method: "POST", body: request }));
}
