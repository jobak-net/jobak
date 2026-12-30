import type { AiClient } from "@/backend/modules/integrations";
import type { MatchesRefreshResult } from "@/shared/contracts/matches";

import {
    MATCH_BATCH_SIZE,
    MATCH_CANDIDATE_LIMIT,
    batches,
    buildScoringPrompt,
    parseScoringReply,
    toScoringProfile,
} from "../domain/match-scoring";
import type { MatchScoringRepository } from "../domain/match-scoring.repository";
import type { PreferencesReader } from "../domain/preferences-reader";

/** The member's AI client: their preferred provider, their key, their model. */
export type AiClientSource = (userId: string) => Promise<Pick<AiClient, "complete">>;

const NOTHING: MatchesRefreshResult = { scored: 0, skipped: 0, remaining: false };

/**
 * Scores a member's new candidate jobs with their own AI key —
 * `POST /api/v1/matches/refresh` and the `refresh_job_matches` MCP tool.
 *
 * It runs only when the member asks (opening the dashboard, pressing Refresh,
 * or their assistant calling the tool), never on a schedule: their credit is
 * spent only while they use the app. Keys are decrypted in one place
 * (`clientForUser`), so scoring can't run anywhere but here.
 *
 * Order matters: preferences, then candidates, then the AI client, so a member
 * with nothing to score never sees `ai-not-connected`. Each batch is saved as
 * it comes back; a provider error stops the round but keeps what was saved.
 *
 * A reply that can't be read, or that scores no job at all, is asked for once more. Whatever the model still
 * hasn't scored is set aside (`setAside`): left as a candidate, the same jobs
 * came first in every later round, spent the member's credit each time, and
 * kept "Score more" on screen for good. Set-aside jobs stay listed, unscored.
 */
export class ScoreMatchesUseCase {
    constructor(
        private readonly preferences: PreferencesReader,
        private readonly repository: MatchScoringRepository,
        private readonly ai: AiClientSource,
    ) {}

    async execute(userId: string): Promise<MatchesRefreshResult> {
        const preferences = await this.preferences.get(userId);
        if (!preferences) return NOTHING;

        const candidates = await this.repository.candidates(userId, MATCH_CANDIDATE_LIMIT);
        if (candidates.length === 0) return NOTHING;

        const client = await this.ai(userId);
        const profile = toScoringProfile(preferences);
        let scored = 0;
        let skipped = 0;

        for (const batch of batches(candidates, MATCH_BATCH_SIZE)) {
            const { system, user } = buildScoringPrompt(profile, batch);
            const ask = async () => {
                // complete() applies our per-provider rate limit itself.
                const reply = await client.complete({ system, messages: [{ role: "user", content: user }], responseFormat: "json" });
                const parsed = parseScoringReply(reply.text, batch);
                // An empty answer is a failed answer: asking again costs one call,
                // setting the whole batch aside would lose all of it.
                return parsed && parsed.length > 0 ? parsed : null;
            };
            const matches = (await ask()) ?? (await ask()) ?? [];

            await this.repository.saveScores(userId, matches);
            const answered = new Set(matches.map((match) => match.jobId));
            await this.repository.setAside(userId, batch.filter((job) => !answered.has(job.id)).map((job) => job.id));
            scored += matches.length;
            skipped += batch.length - matches.length;
        }

        const remaining = (await this.repository.candidates(userId, 1)).length > 0;
        return { scored, skipped, remaining };
    }
}
