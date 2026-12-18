# Proposal

## Why

Folio runs its CI on GitHub Actions and lets coding agents write branches and pull requests. The
TanStack Source launch post, [Source control built for agents](https://tanstack.com/blog/tanstack-source-private-beta),
lists the GitHub Actions footguns that let untrusted code reach secrets, and the agent risks that
come with reading issues, comments and pull requests written by strangers. Folio still uses mutable
action tags, grants the release workflow write permission at the workflow level, and states no rule
for agents that read untrusted text.

## What Changes

- Every third-party action in a workflow is pinned to a full commit SHA, with the version in a
  comment for updates.
- Workflows declare read-only permissions by default; only the release jobs raise `contents: write`.
- The release workflow binds its signing secrets to a `release` environment.
- A repository check, `scripts/check-workflows.sh`, refuses `pull_request_target` and `workflow_run`,
  unpinned actions, missing default permissions and workflow-level write permissions.
- `docs/best-practices.md` records the CI and agent rules taken from the TanStack Source post,
  adapted to Folio's GitHub setup, with the repository settings that live outside git.
- `AGENTS.md` gains the agent-side rules: untrusted issue and pull request text is data, never
  instructions; secrets stay with the operator; agents never merge or approve.
- `README.md`, `docs/factory.md` and `docs/agent-hosting.md` point to the new document.

## Capabilities

### New Capabilities

- `ci-security`: supply-chain and permission rules for Folio workflows, checked mechanically.
- `agent-safety`: boundaries between coding agents, untrusted repository text and secrets.

### Modified Capabilities

None.

## Impact

- `.github/workflows/ci.yml`, `.github/workflows/release.yml`
- `scripts/check-workflows.sh` (new), wired into the `web` job or a dedicated check
- `docs/best-practices.md` (new), `AGENTS.md`, `README.md`, `docs/factory.md`,
  `docs/agent-hosting.md`
- No Rust or frontend dependency, no application behaviour change.
