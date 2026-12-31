# Verification

- [x] 1.1 Check desktop and document tests: `pnpm --dir apps/desktop exec vitest run --maxWorkers=2`, `pnpm exec playwright test e2e/markdown.spec.ts`
- [x] 1.2 Build brand assets and package metadata: `pnpm build`, `openspec validate velka-branding --strict`
- [x] 1.3 Verify Linux and Windows debug builds and native tests: `gh pr checks 55` ([CI run](https://github.com/laguill/velka/actions/runs/52913508272)).
- [ ] 1.4 Before release, test installers, updater and library transfer following `docs/velka-migration.md`, including `flatpak run com.laguill.velka`.
