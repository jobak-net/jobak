/** The quiet line under the results once a search's jobs reached the shared pool; null when none were new. */
export function contributionNote(added: number): string | null {
    if (added <= 0) return null;
    return `Added ${added} new job${added === 1 ? "" : "s"} to the shared pool.`;
}
