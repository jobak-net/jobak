/**
 * The contract of in-app notifications: today, one kind, "new matching jobs"
 * on the dashboard bell. Imports nothing (see `src/shared/README.md`).
 *
 * A job is new when it matches the member's preferences the way Job matches
 * does (titles, places, work type), arrived after they last opened the bell,
 * and isn't in their matches yet. Nothing is scored: the bell says the jobs
 * match their titles, never that they're strong matches.
 *
 *   GET  /api/v1/notifications            200 NotificationsResponse
 *   POST /api/v1/notifications/seen       200 NotificationsSeen
 *   PUT  /api/v1/notifications/settings   200 NotificationSettings   body: NotificationSettings
 *
 *   400  { error }   a setting that isn't true or false
 *   401  { error }   nobody is signed in
 *
 * The first GET starts the count at that moment, so nothing is new on a first
 * visit. Switching "new matches" back on starts it again from then.
 */

/** How many of the new jobs the bell lists. */
export const NEW_MATCHES_PREVIEW_LIMIT = 5;

export interface NewMatchJob {
  id: string;
  title: string;
  company: string;
  /** Empty when the posting names no place. */
  location: string;
}

export interface NewMatchesNotice {
  /** Settings → Notifications → "New matching jobs". */
  enabled: boolean;
  /** Jobs new since `since`; 0 when switched off. */
  count: number;
  /** When the member last opened the bell; null only when switched off before ever visiting. */
  since: string | null;
  /** The newest of them, at most `NEW_MATCHES_PREVIEW_LIMIT`. */
  latest: NewMatchJob[];
}

export interface NotificationsResponse {
  newMatches: NewMatchesNotice;
}

export interface NotificationSettings {
  newMatches: boolean;
}

export interface NotificationsSeen {
  seenAt: string;
}

export const NOTIFICATIONS_API_PATH = "/api/v1/notifications";
export const NOTIFICATIONS_SEEN_API_PATH = "/api/v1/notifications/seen";
export const NOTIFICATIONS_SETTINGS_API_PATH = "/api/v1/notifications/settings";
