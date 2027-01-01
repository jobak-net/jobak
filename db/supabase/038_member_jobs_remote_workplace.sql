-- 038: mark member jobs from remote boards remote.
--
-- Until now a member's job was saved as remote only when its title or
-- location said "remote". Remote-only boards say "Worldwide" or give a
-- country, and Wellfound's remote search gives no place at all, so those jobs
-- went in with no workplace and never reached members who want remote work.
-- The contributions rule now knows these cases (workplaceOf in
-- src/backend/modules/job-contributions/domain/contribution-rules.ts); this
-- applies it to the jobs already in the pool. Only member jobs with no
-- workplace change. Safe to run again.
--
-- The boards are spotted by their link's domain: only Himalayas has a row in
-- `sources`, and the contributions insert keeps the original link.

UPDATE jobs
   SET job_type = 'remote'
 WHERE origin = 'member'
   AND job_type IS NULL
   AND (
        title ~* '\m(remote|worldwide|anywhere)\M'
     OR location ~* '\m(remote|worldwide|anywhere)\M'
     OR apply_url ~* '^https?://([a-z0-9-]+\.)*(himalayas\.app|remoteok\.com|weworkremotely\.com)(/|$)'
     OR (apply_url ~* '^https?://([a-z0-9-]+\.)*wellfound\.com(/|$)' AND COALESCE(btrim(location), '') = '')
   );
