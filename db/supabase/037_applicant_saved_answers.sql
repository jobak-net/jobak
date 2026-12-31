-- ============================================================
-- Jobak — the saved answers a user applies with
--
-- Application forms ask for facts no CV holds: expected salary, notice
-- period, work permit, willingness to relocate, start date. The Application
-- questions tool keeps them once, as the member's own list, and its AI reads
-- them for every form after the first:
--
--   user_preferences.applicant_answers   a JSON array of
--       { "label": "Expected salary", "answer": "30,000 EGP a month" },
--       in the member's order. Next to `applicant_name` (025): it lives and
--       goes with the member's preferences, like the name.
--
-- The app checks each entry (label 1-120 characters, unique ignoring case;
-- answer 1-500) and drops empty answers; the database holds the list's shape
-- and its size: an array of at most 20.
--
-- Personal data: reachable only over the app's own connection, like the rest
-- of user_preferences, and sent only to the member's own AI provider.
--
-- No BEGIN/COMMIT: the runner wraps each file in a transaction.
-- ============================================================

ALTER TABLE user_preferences
  ADD COLUMN IF NOT EXISTS applicant_answers JSONB NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE user_preferences DROP CONSTRAINT IF EXISTS user_preferences_applicant_answers_shape;
ALTER TABLE user_preferences ADD CONSTRAINT user_preferences_applicant_answers_shape CHECK (
  jsonb_typeof(applicant_answers) = 'array' AND jsonb_array_length(applicant_answers) <= 20
);

COMMENT ON COLUMN user_preferences.applicant_answers IS
  'The member''s saved answers for application forms: [{label, answer}], at most 20, in their order.';
