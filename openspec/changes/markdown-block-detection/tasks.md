# Verification

- [x] 1.1 Detect and test source ranges: `pnpm test`
- [x] 1.2 Exercise browser edits: `pnpm exec playwright test -c playwright.preservation.config.ts`
- [x] 1.3 Check the change: `openspec validate markdown-block-detection --strict`, `pnpm lint`, `pnpm build`
