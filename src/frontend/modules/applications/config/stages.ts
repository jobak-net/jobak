import type { ApplicationStage } from "@/shared/contracts/applications";

/** How each stage is shown: its name and the colour of its dot, in board order. */
export const STAGE_STYLES: { id: ApplicationStage; label: string; color: string }[] = [
    { id: "saved", label: "Saved", color: "var(--fg-tertiary)" },
    { id: "applied", label: "Applied", color: "var(--hue-1)" },
    { id: "interviewing", label: "Interviewing", color: "var(--status-amber)" },
    { id: "offer", label: "Offer", color: "var(--score-high)" },
    { id: "closed", label: "Closed", color: "var(--status-rose)" },
];

export const stageLabel = (stage: ApplicationStage) => STAGE_STYLES.find((s) => s.id === stage)?.label ?? stage;
