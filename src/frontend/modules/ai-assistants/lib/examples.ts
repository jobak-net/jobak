import type { AiAssistantTool } from "@/shared/contracts/ai-assistants";

/**
 * The page's own words for each tool. The server's descriptions are written
 * for the assistant ("Call it first whenever…"); people get one plain line.
 * A tool missing here keeps the server's description.
 */
const SUMMARIES: Record<string, string> = {
  cover_letter_skill: "Jobak's method for a cover letter.",
  cv_review_skill: "Jobak's method for scoring and improving your CV.",
  cv_tailor_skill: "Jobak's method for fitting your CV to one job.",
  hr_email_skill: "Jobak's method for an email to HR or a recruiter.",
  application_questions_skill: "Jobak's method for answering an application form's questions.",
  get_job_preferences: "The roles, places and job types you're looking for.",
  list_saved_cvs: "Your saved CVs, and the name you apply with.",
  get_saved_cv: "The full text of one saved CV.",
  list_saved_answers: "Your saved answers for forms: salary, notice period and the like.",
  list_job_matches: "Your job matches, best first.",
  refresh_job_matches: "Scores new jobs against your profile, with your own AI key.",
  bookmark_job: "Saves a job to your bookmarks, or removes it.",
};

export function toolSummary(tool: AiAssistantTool): string {
  return SUMMARIES[tool.name] ?? tool.description;
}

export interface ExampleRequest {
  id: string;
  /** The picker's label. */
  label: string;
  /** What the member types to their assistant. */
  prompt: string;
  /** The Jobak tools an assistant calls for it, in order. */
  tools: readonly string[];
  /** The gist of the assistant's answer. */
  reply: string;
}

/** The example exchanges: one per writing method, the tools that work today. */
export const EXAMPLE_REQUESTS: readonly ExampleRequest[] = [
  {
    id: "review",
    label: "Review my CV",
    prompt: "Review my saved CV",
    tools: ["cv_review_skill", "list_saved_cvs", "get_saved_cv"],
    reply: "Here's your CV on Jobak's scorecard: what's already strong, and the three changes that matter most.",
  },
  {
    id: "cover",
    label: "Cover letter",
    prompt: "Write a cover letter for this job: …",
    tools: ["cover_letter_skill", "list_saved_cvs", "get_saved_cv"],
    reply: "Here's a draft of about 250 words, built only from what your saved CV shows.",
  },
  {
    id: "tailor",
    label: "Tailor my CV",
    prompt: "Tailor my CV to this posting: …",
    tools: ["cv_tailor_skill", "get_job_preferences", "list_saved_cvs", "get_saved_cv"],
    reply: "I put your most relevant work first and listed the requirements your CV doesn't show yet.",
  },
  {
    id: "email",
    label: "Email a recruiter",
    prompt: "Write a short email to the recruiter at …",
    tools: ["hr_email_skill", "list_saved_cvs", "get_saved_cv"],
    reply: "Here's a short email with a clear subject line, ready to send with your CV attached.",
  },
  {
    id: "questions",
    label: "Answer form questions",
    prompt: "Answer these application questions for this job: …",
    tools: ["application_questions_skill", "list_saved_answers", "list_saved_cvs", "get_saved_cv"],
    reply: "Here are your answers within each word limit. Two need a fact only you have: your notice period and your start date.",
  },
];

/** The titles of the calls in an example, from the server's own tools; one it doesn't offer is left out. */
export function exampleCalls(example: ExampleRequest, tools: readonly AiAssistantTool[]): string[] {
  return example.tools.flatMap((name) => {
    const found = tools.find((t) => t.name === name);
    return found ? [found.title] : [];
  });
}
