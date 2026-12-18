# The free factory

No subscription, no hosted orchestration. The factory is the repo, the specs, the agent and CI.

## Loop

```text
GitHub issue
  -> /openspec-propose <change>
  -> human review of proposal, specs, design, tasks
  -> /openspec-apply-change
  -> local checks + CI
  -> pull request
  -> review
  -> merge
  -> /openspec-archive-change
```

## Roles

| Role | Who | Output |
|---|---|---|
| Product owner | You | Issue with outcome, why and non-goals |
| Spec | OpenCode + OpenSpec | `proposal.md`, specs, `design.md`, `tasks.md` |
| Implementer | OpenCode | Code, tests, docs for one task at a time |
| Reviewer | CI + you | Green checks, diff review, latency check |
| Archivist | OpenSpec | Archived change, updated living specs |

## Gates

- `cargo fmt --all --check`
- `cargo clippy --workspace --all-targets -- -D warnings`
- `cargo nextest run --workspace`
- `cargo deny check`
- `pnpm lint`, `pnpm test`, `pnpm build`
- Perceived pointer-to-paint p95 at or under 40 ms and draw p95 strictly under 30 ms at 3840x2160 when
  the canvas changes (ADR 0003)
- Linux and Windows before merge

## Security

`docs/best-practices.md` defines the CI and agent rules adapted from the TanStack Source post:
pinned actions, read-only default permissions, no secrets in pull request workflows, untrusted
repository text treated as data, and people approving every merge. `scripts/check-workflows.sh`
enforces the workflow rules in CI.

## Cost

- GitHub Actions is free for public repositories.
- OpenSpec, OpenCode, Biome, Vitest, Playwright, Rust tooling are free and open source.
- Local models through Ollama are free; hosted models are optional and metered per use.

## Alternatives, if the repo-only loop is not enough

| Tool | What it adds | Cost |
|---|---|---|
| **OpenHands** | Self-hosted autonomous agents in sandboxes, issue-to-PR | Free software, model usage extra |
| **Goose** | Local agent with MCP tools, scriptable | Free software, model usage extra |
| **BMAD Method** | Role-based planning chain (analyst, PM, architect, dev, QA) | Free, token-heavy |
| **Spec Kit** | GitHub's spec pipeline with a constitution | Free |
| **Forgejo + Woodpecker** | Self-hosted forge and CI, fully owned | Free, hosting cost |

Start with the repo-only loop. Add OpenHands or Forgejo only when a concrete bottleneck appears.
