# Tasks

Run commands from `apps/desktop`.

- [x] 1.1 A4, A5 and infinite dimensions, with recognition of a saved page.
  - Verify: `pnpm exec vitest run src/page-size.test.ts`
- [x] 1.2 The canvas follows the chosen size and centres a sheet for A4 and A5.
  - Verify: `grep -q 'setPageSize' src/paper.ts && grep -q 'folio.page.size' src/App.tsx`
- [x] 1.3 Gates.
  - Verify: `pnpm lint && pnpm test && pnpm build`
