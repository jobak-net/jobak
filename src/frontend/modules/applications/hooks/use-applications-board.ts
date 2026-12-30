"use client";

import { useState } from "react";

import type { Application, ApplicationStage } from "@/shared/contracts/applications";

import { useMoveApplication, useRemoveApplication } from "../api/applications.mutations";
import { moveCard, removeCard, replaceCard, restoreCard } from "../lib/board";
import { createCardRequests, type CardOutcome } from "../lib/card-requests";

/**
 * The board's cards and what can be done to them. A move or removal shows at
 * once; the server's answer then replaces the card, or a refusal puts it back
 * as the server last had it and shows the API's message.
 *
 * A card's requests go one after another (`createCardRequests`), so picking
 * two stages in a row is stored in that order, and only the last answer is
 * shown.
 */
export function useApplicationsBoard(initial: Application[]) {
    const [cards, setCards] = useState(initial);
    const [error, setError] = useState<string | null>(null);
    const [requests] = useState(() => createCardRequests(initial));
    const moveMutation = useMoveApplication();
    const removeMutation = useRemoveApplication();

    function settle(jobId: string, outcome: CardOutcome) {
        if (outcome.kind === "ok") {
            if (outcome.card) setCards((current) => replaceCard(current, outcome.card!));
            return;
        }
        if (outcome.kind === "failed") {
            const { restore } = outcome;
            setCards((current) => (restore ? restoreCard(current, restore) : removeCard(current, jobId)));
            setError(outcome.error instanceof Error ? outcome.error.message : String(outcome.error));
        }
    }

    function move(jobId: string, stage: ApplicationStage) {
        const current = cards.find((card) => card.jobId === jobId);
        if (!current || current.stage === stage) return;
        setError(null);
        setCards((list) => moveCard(list, jobId, stage, new Date().toISOString()));
        // `mutateAsync`, not `mutate` with callbacks: those fire only for the latest call.
        void requests.send(jobId, () => moveMutation.mutateAsync({ jobId, stage })).then((outcome) => settle(jobId, outcome));
    }

    function remove(jobId: string) {
        if (!cards.some((card) => card.jobId === jobId)) return;
        setError(null);
        setCards((list) => removeCard(list, jobId));
        void requests
            .send(jobId, () => removeMutation.mutateAsync({ jobId }).then(() => null))
            .then((outcome) => settle(jobId, outcome));
    }

    return { cards, error, dismissError: () => setError(null), move, remove };
}
