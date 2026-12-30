import { z } from "zod";

import { APPLICATION_STAGES, type ApplicationMove } from "@/shared/contracts/applications";

/** The body of `PUT /api/v1/applications/[jobId]`: one of the five stages. */
export const applicationMoveSchema = z.object({
    stage: z.enum(APPLICATION_STAGES),
}) satisfies z.ZodType<ApplicationMove>;
