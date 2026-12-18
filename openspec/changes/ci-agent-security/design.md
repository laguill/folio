# Design

## Context

Folio has two GitHub Actions workflows: `ci.yml` runs on push to `main` and on pull requests, and
`release.yml` runs on `v*` tags with the Tauri signing secrets. Both currently reference actions by
mutable major tags (`actions/checkout@v4`, `pnpm/action-setup@v4`, and others). `release.yml` sets
`permissions: contents: write` at the top, so every job inherits it. The repository has no
mechanical check for these invariants, and `AGENTS.md` does not tell OpenCode how to treat issue or
pull request text written by people outside the project.

The source article is TanStack's announcement of TanStack Source private beta,
`https://tanstack.com/blog/tanstack-source-private-beta`. It documents the May 2026 npm compromise
and the GitHub Actions footguns that enabled it, plus the agent risks of reading untrusted text.

## Goals / Non-Goals

**Goals:** close the footguns that GitHub Actions still leaves open in this repository, make the
rules mechanical, and write the agent boundaries where every agent reads them.

**Non-Goals:** migrating Folio to TanStack Source, replacing GitHub Actions, adding a third-party
action linter, adding repository settings that only the GitHub web UI can change, or changing the
application code.

## Decisions

### One shell script enforces the workflow policy

`scripts/check-workflows.sh` reads every `*.yml` and `*.yaml` in `.github/workflows/` (or a
directory passed as the first argument) and fails on:

- `pull_request_target` or `workflow_run` anywhere in the file;
- a `uses:` value that is not a 40-character hex commit SHA (local `./` actions are allowed);
- a workflow without a top-level `permissions:` block;
- a top-level `permissions:` that grants `write` or `write-all`.

A shell script needs no new dependency and runs locally with the same command as CI. Passing a
directory argument lets a task prove the script rejects a bad fixture without touching the repo.

### Pins use the current major's latest release

Each action keeps the major version already used by the repository and moves to that major's latest
tag at the time of the change, resolved to the commit SHA (dereferencing annotated tags). The
trailing comment records the tag so the next update is a one-line diff. `dtolnay/rust-toolchain`
and `taiki-e/install-action` resolve their `stable`, `nextest` and `cargo-deny` refs to commits.

### Release secrets bind to a GitHub environment

The bundle job in `release.yml` names `environment: release`. The repository owner configures that
environment to accept only `v*` tags and can add required reviewers there. Job-level
`permissions: contents: write` is granted only to `bundle` and `publish`; the workflow default is
`contents: read`.

### The document adapts the article, it does not copy it

`docs/best-practices.md` maps each rule to what Folio actually does on GitHub Actions today. Rules
that need a feature GitHub does not offer (placeholder-swapped secrets, hidden checks in a vault,
live CI streams) are stated as limits and workarounds, not as promises.

## Risks

- Pinning to SHAs means routine updates are manual. The version comment and
  `scripts/check-workflows.sh` make a stale pin visible; Dependabot or a scheduled update is a
  later change.
- Adding `environment: release` before the environment exists works, but the protection rules are
  only real once the owner configures them in the GitHub UI. The document lists them as a
  checklist.
- A strict script could block a legitimate future trigger. Adding a new exception is a one-line
  change to the script with a review, which is the point.
