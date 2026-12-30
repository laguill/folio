## 1. Run the experiment

- [x] 1.1 Run the browser and disk checks: `pnpm exec playwright test -c playwright.preservation.config.ts`
- [x] 1.2 Document scope and limitations: `openspec validate document-preservation-spike --strict`
- [x] 1.3 Add the experiment to the desktop CI matrix: `bash scripts/check-workflows.sh`
