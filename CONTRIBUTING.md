# Contributing to Jobak

Thanks for helping. Jobak is open source; this is how a change gets in.

## Branches

- Branch from **`staging`**, and open your pull request **into `staging`**.
- `main` is what runs on jobak.net. It only receives pull requests from `staging`, opened by the maintainers when a release is ready. A pull request from any other branch into `main` fails the *Branch flow* check.

## Before you open a pull request

```bash
pnpm lint
pnpm test                 # unit and architecture tests
pnpm db:test:up           # once: the throwaway test Postgres (Docker)
pnpm test:integration     # when the change touches db/ or a backend module
```

CI runs all of these, plus the build, an end-to-end smoke test and the security scans. A pull request merges once every check passes and a maintainer has approved it.

Read [AGENTS.md](AGENTS.md) first: it lists the project rules (no backend imports in the frontend, every route in `withMiddlewares`, tests in `tests/`, and the rest), and the architecture tests enforce them.

## Reporting a security problem

Please don't open a public issue. Write to the maintainers privately through GitHub's *Report a vulnerability* (Security tab).
