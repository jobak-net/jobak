/**
 * The feed's cursor: where a page ended, as (updatedAt, id), carried as
 * URL-safe base64 of JSON. Opaque to callers; anything that doesn't decode
 * back to a valid position is refused (400), never queried.
 *
 * `updatedAt` stays the database's text, microseconds included: a JS `Date`
 * keeps milliseconds, and a cursor rounded down would hand the boundary row
 * out twice.
 */
export interface FeedPosition {
    /** ISO 8601 in UTC, up to six fractional digits. */
    updatedAt: string;
    id: string;
}

const ISO_UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?Z$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function encodeFeedCursor(position: FeedPosition): string {
    return Buffer.from(JSON.stringify({ updatedAt: position.updatedAt, id: position.id }), "utf8").toString("base64url");
}

export function decodeFeedCursor(cursor: string): FeedPosition | null {
    if (!cursor) return null;
    try {
        const value = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8")) as Partial<FeedPosition>;
        if (typeof value.updatedAt !== "string" || !ISO_UTC.test(value.updatedAt) || Number.isNaN(Date.parse(value.updatedAt))) {
            return null;
        }
        if (typeof value.id !== "string" || !UUID.test(value.id)) return null;
        return { updatedAt: value.updatedAt, id: value.id };
    } catch {
        return null;
    }
}
