/**
 * Server entry point for the applicant module: the name, CVs and saved
 * answers a user applies with (`user_preferences.applicant_name`, `user_cvs`,
 * migration 025; `user_preferences.applicant_answers`, 037).
 * Guide: docs/technical/features/cv-review.md ("Saved CVs and name").
 */
export { getApplicantModule, type ApplicantModule } from "./composition";
