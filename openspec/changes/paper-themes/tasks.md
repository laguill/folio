# Tasks

Run commands from `apps/desktop`.

## 1. Geometry

- [x] 1.1 Five themes with their spacing, and a pure function that says where the marks fall.
  - Verify: `pnpm exec vitest run src/paper-theme.test.ts`

## 2. Rendering

- [x] 2.1 Paint the sheet under the ink on every full redraw.
  - Verify: `grep -q 'paintPaper' src/paper.ts`
- [x] 2.2 Keep the marks inside the page and off its last pixel row.
  - Verify: `pnpm exec vitest run src/paper-theme.test.ts`

## 3. Choice

- [x] 3.1 Toolbar selector and sheet colour, remembered across launches.
  - Verify: `grep -q 'PAPER_STORAGE' src/App.tsx`
- [x] 3.2 English and French labels.
  - Verify: `grep -q 'bullet journal' src/locales/en.ts && grep -q 'Petits carreaux' src/locales/fr.ts`

## 4. Gates

- [x] 4.1 Lint, tests, bundle.
  - Verify: `pnpm lint && pnpm test && pnpm build`
