# Tasks

## 1. Protocol and corpus

- [x] 1.1 Write `docs/ocr.md` with the private corpus layout, ground-truth rules, CER/WER formulas, hardware recording, run validity and the candidate matrix.
  - Verify: `test -f docs/ocr.md && grep -q 'FOLIO_OCR_CORPUS' docs/ocr.md && grep -q 'CER' docs/ocr.md`
- [x] 1.2 Add a corpus template and a `check-corpus` command that reports missing pages, transcriptions or metadata.
  - Verify: `uv run --directory spikes/ocr folio-ocr check-corpus --corpus tests/fixtures/corpus` exits 0 on the complete fixture and non-zero when a transcription is removed.

## 2. Evaluation harness

- [x] 2.1 Create the isolated `spikes/ocr/` Python project with a `folio-ocr bench` command that reads a corpus, runs one engine and writes raw per-page output plus a JSON result.
  - Verify: `uv run --directory spikes/ocr pytest` passes the metric unit tests (CER, WER, NFC, empty output, folded view).
- [x] 2.2 Add a synthetic or public smoke fixture and a dry-run engine so the end-to-end command works without downloading weights.
  - Verify: `uv run --directory spikes/ocr folio-ocr bench --corpus tests/fixtures/corpus --engine dry --out /tmp/ocr-result.json && python3 -c 'import json; d=json.load(open("/tmp/ocr-result.json")); assert "pages" in d'`
- [x] 2.3 Add the line-level TrOCR adapter with the line detector and record model revision, license, load time and per-page latency and memory.
  - Verify: the adapter runs on the smoke fixture and writes a JSON result with model id, revision, license and timing fields.
- [ ] 2.4 Add at least two compact page-level VLM adapters (GLM-OCR and PaddleOCR-VL or LightOnOCR) through a local CPU path, with no network call when weights are cached.
  - Verify: each adapter runs on the smoke fixture with network disabled after the first cache and writes the same result schema.

## 3. Corpus run and decision

- [ ] 3.1 Run the candidate matrix on the owner's private corpus on the evaluation machine and store raw results outside the public repository; fill the aggregate table in `docs/ocr.md` without private text.
  - Verify: every row names hardware, model revision, license, page count, CER, WER, median and p95 latency, peak memory and weights size.
- [ ] 3.2 Write `docs/adr/0005-ocr-model.md` with status, selected model or no-pass verdict, license and training-data note, runtime, offline behavior, packaging and fallback.
  - Verify: `test -f docs/adr/0005-ocr-model.md && grep -Eq 'Status: (accepted|rejected)' docs/adr/0005-ocr-model.md`
- [ ] 3.3 Update the roadmap and project notes to point OCR ADR references to 0005 and record the spike outcome.
  - Verify: `grep -R 'ADR 0005' docs/ocr.md docs/adr/0005-ocr-model.md` is non-empty and no OCR doc points to ADR 0003.

## 4. Gates

- [x] 4.1 Run the repository gates and confirm the spike adds no Rust or frontend dependency and no private file is staged.
  - Verify: `git status --short` shows only docs, the spike project and its fixtures; `pnpm lint && pnpm test` passes.

## Workflow follow-up

- Review the proposal, design and ADR before applying OCR integration to the application.
- Archive the change after the decision is recorded and the owner accepts it.
