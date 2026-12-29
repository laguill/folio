## 1. Document boundaries

- [x] 1.1 Record the format decision and constitutional constraints. Verify: `git grep -n 'ADR 0006' -- docs/constitution.md docs/adr/0006-document-architecture.md`

## 2. Delivery gates

- [x] 2.1 Publish the preservation experiment and link the roadmap from the product documents. Verify: `git grep -n 'roadmap.md' -- README.md docs/prd.md docs/constitution.md`
- [x] 2.2 Check the documentation-only change. Verify: `openspec validate document-architecture --strict` and `git diff --check origin/main`
