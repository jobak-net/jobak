"use client";

import { useState } from "react";

import { errorMessageOf } from "@/frontend/shared/api";
import { APPLICANT_LIMITS, type SavedAnswer } from "@/shared/contracts/applicant";

import { useSaveSavedAnswers } from "../../api/applicant.mutations";
import { keepAnswer, toSave, withSuggestions } from "../lib/saved-answers";

/**
 * The saved answers panel: the member's facts for forms (salary, notice
 * period…), then the suggested labels they haven't filled. **Save** writes
 * the whole list; **Save for next time** on an answer the AI couldn't give
 * keeps it here and saves the list at once. Only answered entries are sent
 * (`toSave`), so a suggestion left empty is never stored.
 */
export function useSavedAnswers(initial: SavedAnswer[]) {
  const [list, setList] = useState<SavedAnswer[]>(() => withSuggestions(initial));
  /** What the server holds now: the AI reads these, not the unsaved edits. */
  const [stored, setStored] = useState<SavedAnswer[]>(initial);
  const [error, setError] = useState<string | null>(null);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const save = useSaveSavedAnswers();

  const answered = toSave(list).length;
  const dirty = JSON.stringify(toSave(list)) !== JSON.stringify(stored);

  function edit(index: number, field: keyof SavedAnswer, value: string) {
    setList((all) => all.map((entry, i) => (i === index ? { ...entry, [field]: value } : entry)));
    setError(null);
    setSavedAt(null);
  }

  function remove(index: number) {
    setList((all) => all.filter((_, i) => i !== index));
    setError(null);
    setSavedAt(null);
  }

  function add() {
    setList((all) => [...all, { label: "", answer: "" }]);
  }

  /** Sends `next` (answered entries only) and shows what the server kept. */
  function send(next: SavedAnswer[], onDone?: () => void) {
    setError(null);
    save.mutate(toSave(next), {
      onSuccess: ({ savedAnswers }) => {
        setStored(savedAnswers);
        setList(withSuggestions(savedAnswers));
        setSavedAt(Date.now());
        onDone?.();
      },
      onError: (failure) => setError(errorMessageOf(failure)),
    });
  }

  /**
   * "Save for next time": `answer` under `label` (the question), added to the
   * list as it stands on the page, unsaved edits included, and saved.
   */
  function keep(label: string, answer: string, onDone?: () => void): boolean {
    const next = keepAnswer(list, label, answer);
    if (!next) {
      setError(`You already have ${APPLICANT_LIMITS.savedAnswers} saved answers. Remove one to keep this.`);
      return false;
    }
    send(next, onDone);
    return true;
  }

  return {
    list,
    edit,
    remove,
    add,
    /** Room for another entry: the server keeps at most `APPLICANT_LIMITS.savedAnswers` answered ones. */
    canAdd: answered < APPLICANT_LIMITS.savedAnswers,
    answered,
    dirty,
    save: () => send(list),
    keep,
    saving: save.isPending,
    error,
    /** Set when the last save went through; cleared by the next edit. */
    savedAt,
  };
}

export type SavedAnswersState = ReturnType<typeof useSavedAnswers>;
