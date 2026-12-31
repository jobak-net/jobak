import { z } from "zod";

import type { NotificationSettings } from "@/shared/contracts/notifications";

/** The body of `PUT /api/v1/notifications/settings`. */
export const notificationSettingsSchema = z.object({
    newMatches: z.boolean(),
}) satisfies z.ZodType<NotificationSettings>;
