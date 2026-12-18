# Proposal

## Why

Folio promises to turn handwritten pages into searchable Markdown, but the OCR stage is unmeasured:
there is no corpus, no metric protocol, no candidate model comparison and no ADR. The roadmap forbids
integrating OCR before that decision, and the constitution requires local-first operation with no
remote model call without an explicit user action.

Hugging Face now hosts several permissively licensed handwriting models that fit a local-first desktop
app, from line-level French TrOCR specialists to compact OCR vision-language models. The risk is no
longer model availability, it is choosing one on marketing scores instead of the owner's real pages.

## What Changes

- Define the OCR evaluation protocol: a private corpus of real handwritten pages with ground-truth
  transcriptions, metrics, hardware conditions and validity rules, in `docs/ocr.md`.
- Add a reproducible spike harness under `spikes/ocr/` that runs candidate models on the corpus and
  reports character error rate, word error rate, per-page latency, peak memory, model size and license.
- Evaluate a short list of local candidates on CPU: a French line-level TrOCR model with a line
  detector, and compact page-level OCR VLMs such as GLM-OCR, PaddleOCR-VL and LightOnOCR, plus a
  baseline. Remote services stay out of the harness unless the owner explicitly runs a reference pass.
- Record the model, runtime, packaging and privacy decision in ADR 0005. The roadmap mentions ADR 0003,
  which already belongs to latency budgets; 0005 is the first free number.
- Keep OCR out of the application binary, the Rust core and the desktop shell in this change.

## Capabilities

### New Capabilities

- `ocr-evaluation`: rules for the private handwriting corpus, error and performance metrics, local-first
  candidate comparison and the evidence required before an OCR model is integrated.

### Modified Capabilities

None.

## Impact

- New `docs/ocr.md`, `docs/adr/0005-ocr-model.md` and an isolated `spikes/ocr/` harness.
- Private corpus files live outside the public repository; no real page or transcription is committed.
- No change to `folio-core`, `folio-cli`, the desktop app, the page format, dependencies or CI gates.
- Python is used only for the evaluation spike and is not an application runtime dependency.
