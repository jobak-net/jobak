/** Seeds `jobs` rows for tests, with the columns the migrations define (001, 009). */
import { getPool } from "@/backend/shared/database";

export interface SeededJob {
    id: string;
    publicSlug: string;
}

export async function seedJob(
    overrides: { title?: string; company?: string; jobType?: "remote" | "onsite" | "hybrid" | null; isActive?: boolean } = {},
): Promise<SeededJob> {
    const { title = "Software Developer", company = "Acme", jobType = "remote", isActive = true } = overrides;
    const result = await getPool().query<{ id: string; public_slug: string }>(
        `INSERT INTO jobs (title, company, apply_url, job_type, is_active, is_relevant, description)
         VALUES ($1, $2, $3, $4, $5, true, 'Build things.')
         RETURNING id, public_slug`,
        [title, company, `https://example.com/apply/${Math.random().toString(36).slice(2)}`, jobType, isActive],
    );
    return { id: result.rows[0]!.id, publicSlug: result.rows[0]!.public_slug };
}
