# Repository rules

The repository is public, so `main` and `staging` are protected: nothing reaches them except through a reviewed pull request whose checks have passed. GitHub enforces this with **rulesets** (Settings → Rules → Rulesets), set up once by an admin; this page is what to set. Contributors' side: [CONTRIBUTING.md](../../../CONTRIBUTING.md).

<!-- diagram: branch-flow -->
```mermaid
flowchart LR
    feat["any branch<br/>(or a fork)"] -->|pull request| staging
    staging -->|pull request, from staging only| main
    main -->|deploys| prod["jobak.net"]
    staging -->|deploys| stg["staging"]
```

## The checks a pull request needs

| Check (as GitHub lists it) | From | What it runs |
|---|---|---|
| `Build & test` | `.github/workflows/ci.yml` | lint, unit and architecture tests, the docs portal's tests, integration tests on Postgres, the production build, the e2e smoke journey |
| `Branch flow` | `.github/workflows/branch-flow.yml` | runs only on pull requests into `main`, and again when a pull request's base changes; fails unless it comes from this repository's `staging` |
| `CodeQL`, `Secret scan`, `Dependency review` | `.github/workflows/security.yml` | static analysis, gitleaks, and new dependencies with known high or critical vulnerabilities |

`Dependency review` needs the dependency graph: Settings → Advanced Security → **Dependency graph** on. Without it the check fails with "Forbidden".

Also turn on Settings → Advanced Security → **Private vulnerability reporting**, which [SECURITY.md](../../../SECURITY.md) points security reports to.

## Ruleset: staging

Settings → Rules → Rulesets → New ruleset → New branch ruleset.

- **Name** `staging`, **Enforcement status** Active.
- **Bypass list**: empty, so the rules hold for admins too.
- **Target branches**: Add target → Include by pattern → `staging`.
- **Restrict deletions** and **Block force pushes**: on.
- **Require a pull request before merging**: on.
  - Required approvals: **1**.
  - **Dismiss stale pull request approvals when new commits are pushed**: on.
  - **Require review from Code Owners**: on (`.github/CODEOWNERS` names `@jobak-net` and `@hamdyyemad`).
  - **Require conversation resolution before merging**: on.
  - Allowed merge methods: Merge, Squash (leave Rebase off if you want merge commits only).
- **Require status checks to pass**: on, and add `Build & test`, `CodeQL`, `Secret scan`, `Dependency review`. Leave "Require branches to be up to date before merging" off: every merged pull request would otherwise force the others to update and re-run.

## Ruleset: main

The same as `staging`, with **Target branches** `main`, and `Branch flow` added to the required checks.

## Approving your own work

GitHub never counts the author's approval. A pull request opened from the `jobak-net` account is approved from `hamdyyemad`, and the other way round; both need write access to the repository (Settings → Collaborators) for their approval to count.

## What stays possible

- Vercel still deploys every push to `staging` and `main`, which now only come from merged pull requests.
- Changes from Claude Code are pushed to a branch and reach `staging` through a pull request like anyone else's.
