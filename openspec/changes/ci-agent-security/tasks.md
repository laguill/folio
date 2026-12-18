# Tasks

Run commands from the repository root.

## 1. Rules and references

- [x] 1.1 Write `docs/best-practices.md` from the TanStack Source post, adapted to Folio: workflow
  invariants, repository settings checklist, agent boundaries and the source link.
  - Verify: `test -f docs/best-practices.md && grep -q 'pull_request_target' docs/best-practices.md && grep -q 'tanstack.com/blog/tanstack-source-private-beta' docs/best-practices.md`
- [x] 1.2 Add the agent rules and the link to `docs/best-practices.md` in `AGENTS.md`, and reference
  the document from `README.md`, `docs/factory.md` and `docs/agent-hosting.md`.
  - Verify: `grep -q 'docs/best-practices.md' AGENTS.md README.md docs/factory.md docs/agent-hosting.md`

## 2. Workflow hardening

- [x] 2.1 Add `scripts/check-workflows.sh` rejecting dangerous triggers, unpinned actions, missing
  default permissions and workflow-level write permissions; make it executable.
  - Verify: `bash scripts/check-workflows.sh && bad=$(mktemp -d) && printf 'on: pull_request_target\njobs:\n  t:\n    steps:\n      - uses: actions/checkout@v4\n' > "$bad/bad.yml" && ! bash scripts/check-workflows.sh "$bad"`
- [x] 2.2 Pin every `uses:` in `.github/workflows/ci.yml` and `.github/workflows/release.yml` to a
  full commit SHA with a version comment.
  - Verify: `bash scripts/check-workflows.sh`
- [x] 2.3 Add explicit read-only default permissions to both workflows, narrow `release.yml` write
  permission to the `bundle` and `publish` jobs, and bind the bundle job to the `release`
  environment.
  - Verify: `grep -A1 -q '^permissions:' .github/workflows/ci.yml && grep -A1 -q '^permissions:' .github/workflows/release.yml && grep -q 'contents: read' .github/workflows/ci.yml .github/workflows/release.yml && grep -q 'environment: release' .github/workflows/release.yml`
- [x] 2.4 Run `scripts/check-workflows.sh` in CI on every push and pull request.
  - Verify: `grep -q 'scripts/check-workflows.sh' .github/workflows/ci.yml`

## 3. Gates

- [x] 3.1 Validate the OpenSpec change.
  - Verify: `openspec validate ci-agent-security --strict`
- [x] 3.2 Run the repository gates.
  - Verify: `cargo fmt --all --check && cargo clippy --workspace --all-targets -- -D warnings && cargo nextest run --workspace --profile ci`
  - Verify: `pnpm lint && pnpm test && pnpm build`
  - Verify: `bash scripts/check-workflows.sh`
