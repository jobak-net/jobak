/**
 * Extra users, for isolation tests: with auth off every request is the local
 * owner, so a second person exists only by inserting them the way the auth
 * module does (an `external_id`, no email).
 */
import { getPool } from "@/backend/shared/database";

export async function createUser(externalId: string): Promise<string> {
    const result = await getPool().query<{ id: string }>(
        "INSERT INTO users (external_id, email, full_name) VALUES ($1, NULL, NULL) RETURNING id",
        [externalId],
    );
    return result.rows[0]!.id;
}
