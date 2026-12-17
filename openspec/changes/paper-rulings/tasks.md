# Tasks

Run commands from `apps/desktop`.

## 1. Rulings in millimetres

- [x] 1.1 Séyès at 8 mm with 2 mm fines, 8 mm columns and a red margin at 32 mm; petits carreaux at
  5 mm; ruled at 8 mm; dots at 5 mm.
  - Verify: `pnpm exec vitest run src/paper-theme.test.ts`
- [x] 1.2 Skip a fine line that lands on a major line.
  - Verify: `pnpm exec vitest run src/paper-theme.test.ts -t Séyès`

## 2. Cosy tones

- [x] 2.1 Default to warm cream `#f6efe0`; offer cream, ivory, sepia, sage and sand swatches next to
  the picker.
  - Verify: `grep -q '#f6efe0' src/paper-theme.ts && grep -q 'PAPER_TONES' src/App.tsx`

## 3. Gates

- [x] 3.1 Lint, tests and bundle.
  - Verify: `pnpm lint && pnpm test && pnpm build`
