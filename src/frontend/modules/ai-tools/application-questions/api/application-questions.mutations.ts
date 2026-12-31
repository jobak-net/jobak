"use client";

import { useGenericMutation } from "@/frontend/shared/api";

import { answerApplicationQuestions } from "./application-questions.api";

/** Answers one form's questions. Rejects with an `ApiError` whose `message` is what to show. */
export const useAnswerApplicationQuestions = () => useGenericMutation({ mutationFn: answerApplicationQuestions });
