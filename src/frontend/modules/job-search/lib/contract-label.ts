import type { JobType } from "@/shared/contracts/jobs";

const LABEL: Record<JobType, string> = {
  "full-time": "Full time",
  "part-time": "Part time",
  freelance: "Freelance",
  contract: "Contract",
};

/**
 * The contract chip's text, or `null` for no chip: an unknown type shows
 * nothing rather than a guess.
 */
export function contractLabel(type: JobType | null): string | null {
  return type ? LABEL[type] : null;
}
