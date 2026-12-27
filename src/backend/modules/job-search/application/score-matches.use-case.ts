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
            // complete() applies our per-provider rate limit itself.
            const reply = await client.complete({ system, messages: [{ role: "user", content: user }], responseFormat: "json" });
            const matches = parseScoringReply(reply.text, batch);
            if (!matches) {
                skipped += batch.length;
                continue;
            }
            await this.repository.saveScores(userId, matches);
            scored += matches.length;
            skipped += batch.length - matches.length;
        }

        const remaining = (await this.repository.candidates(userId, 1)).length > 0;
        return { scored, skipped, remaining };
    }
}
