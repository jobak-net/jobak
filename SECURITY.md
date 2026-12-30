# Security policy

Jobak is open source and runs at [jobak.net](https://jobak.net). Reports that help keep its users' data safe are very welcome.

## Reporting a vulnerability

**Please don't open a public issue, discussion or pull request for a security problem.**

Report it privately through GitHub: the repository's **Security** tab → **Report a vulnerability**. Only the maintainers see it.

Helpful to include:

- what an attacker could do, and to whose data;
- the steps, request or code to reproduce it;
- the URL, endpoint or file involved, and the commit or date you tested.

We'll confirm we've received it, keep you posted while we fix it, and credit you in the advisory if you'd like.

## What's in scope

- This repository's code, and the deployments built from it: jobak.net (`main`) and staging (`staging`).
- In particular: anything that reads or changes another member's data, gets around sign-in or a rate limit, exposes a stored AI key, CV or other personal data, or runs code on the server.

## Out of scope

- Problems in services Jobak uses (Clerk, Supabase, Vercel, Sentry, AI providers, the job boards): report those to the service.
- Denial of service by volume, spam, and social engineering of the maintainers or members.
- Missing hardening with no demonstrated impact (a header, a version string) — still welcome as a normal issue.
- Self-hosted copies run by others, unless the problem is in this code.

## Testing safely

Use your own accounts, never another member's data. Don't run automated scanners at volume against jobak.net, and stop once you've shown the problem. Good-faith research that follows this policy won't be pursued by us.

## Supported versions

Only the current `main` (what jobak.net runs) and `staging` get fixes.
