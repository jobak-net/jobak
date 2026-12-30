-- ============================================================
-- Jobak — retire user_preferences.groq_api_key_encrypted
-- Applied in order by the migration runner (pnpm db:migrate). Safe to re-run.
-- ============================================================
--
-- The single-provider column from 001, from before keys were stored per
-- provider in `ai_keys_encrypted`. The app wrote a Groq key to both and read
-- either; from this migration on it reads and writes `ai_keys_encrypted` only.
--
-- A key stored only in the old column is copied first, so nobody loses a
-- connected Groq key. Where both hold one, `ai_keys_encrypted` wins: it is the
-- one the app wrote last. `ai_providers` is left alone: a keyed provider it
-- doesn't list still counts as connected, after the listed ones, which is how
-- the old column's key was treated too.
--
-- Values are already encrypted ("iv:ciphertext"); they move as they are.

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = 'user_preferences' AND column_name = 'groq_api_key_encrypted'
  ) THEN
    UPDATE user_preferences
       SET ai_keys_encrypted = COALESCE(ai_keys_encrypted, '{}'::jsonb) || jsonb_build_object('groq', groq_api_key_encrypted)
     WHERE groq_api_key_encrypted IS NOT NULL
       AND NOT (COALESCE(ai_keys_encrypted, '{}'::jsonb) ? 'groq');

    ALTER TABLE user_preferences DROP COLUMN groq_api_key_encrypted;
  END IF;
END
$$;
