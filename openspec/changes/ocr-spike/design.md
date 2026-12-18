# Design

## Context

See `proposal.md` for motivation. The current repo has page format v2, a Rust core, a CLI and a Tauri
shell, but no OCR code, no corpus and no search index. The constitution requires local-first files, no
remote model call without an explicit action, and an ADR before OCR enters the application.

The evaluation machine has a CPU-only path for the spike; model latency measured on it is not the
reference Lenovo X1 latency and must be labelled with the actual hardware. Candidate weights are
downloaded from Hugging Face by the spike and cached locally, not committed.

## Goals / Non-Goals

**Goals:**

- Produce a checkable protocol and a harness that turn real handwritten pages into CER, WER, latency,
  memory and license evidence.
- Compare line-level French specialists against compact page-level OCR VLMs on the same pages.
- Produce ADR 0005 with an evidence-backed local model recommendation and packaging constraints.

**Non-Goals:**

- No integration into the desktop app, Rust core, CLI or SQLite index in this change.
- No model fine-tuning, no language-model post-correction, no remote OCR provider as default.
- No promise that the first shortlisted model passes; a failed model is a valid result.

## Decisions

### Isolated Python harness under `spikes/ocr/`

The spike uses Python with `uv` because candidate ecosystems (Transformers, PaddleOCR, llama.cpp
bindings) are Python-first and the harness is temporary. The application runtime remains Rust, and the
ADR will decide the production runtime (ONNX Runtime or bundled llama.cpp) after the numbers exist.
Alternative: build the spike in Rust immediately, which would mix runtime selection into model
selection and slow the experiment.

### Private corpus outside the public repository

The harness reads a directory pointed to by `FOLIO_OCR_CORPUS` (no hardcoded path). The directory holds
`pages/<id>.png`, `transcriptions/<id>.md` and `metadata.jsonl`. The repository only contains templates
and synthetic smoke fixtures, never real pages. This respects the public repo rule in the roadmap and
keeps private handwriting out of git history.

### Metrics and run protocol

Primary score is page-level CER and WER after Unicode NFC and whitespace collapsing, preserving accents
and case; a folded view (case and accent folded) is reported alongside. The raw candidate output is
kept in the result JSON. Each run records model id and revision, license, weights size, model load
time, per-page inference time, peak RSS, CPU, RAM, OS and command. The first page is a warm-up and is
reported separately; page latency excludes model load and download. A page with empty output scores
100 percent error rather than being skipped.

### Candidate matrix

All candidates must be permissively licensed and usable offline once cached:

| Candidate | Role | Weights license | Notes |
|---|---|---|---|
| `dj0w/trocr-french-handwriting-v5` | French line specialist | MIT | Fine-tuned TrOCR on RIMES and custom data; RIMES training terms need a shipping check |
| `microsoft/trocr-base-handwritten` | Line baseline | MIT | English IAM base; useful as a floor |
| `Teklia/pylaia-rimes` | French line alternative | MIT | PyLaia runtime; RIMES training terms need a shipping check |
| `zai-org/GLM-OCR` | Compact page VLM | MIT | 1.3B parameters; compares on full pages without a separate line detector |
| `PaddlePaddle/PaddleOCR-VL-1.6` | Compact page VLM | Apache-2.0 | 0.96B parameters; Apache-2.0 weights |
| `lightonai/LightOnOCR-3-1B` | Compact page VLM | Apache-2.0 | 1.0B parameters; Apache-2.0 weights |

Line-level candidates need a text-line detector. The spike uses a projection-profile detector on dark
ink and records whether errors come from detection or recognition; a learned detector can replace it
if the private pages need one. The VLM candidates run through a CPU-compatible transformers path; the
harness records which path was used. Remote reference passes are not part of the default matrix.

### Reproducibility and reporting

Each run writes `spikes/ocr/results/<date>-<engine>.json` with all page outputs and metrics, and a
Markdown summary with only aggregate scores plus hardware and model metadata. `docs/ocr.md` holds the
protocol and the results table; no private transcription appears there. Rollback is deleting the spike
directory and the ADR draft.

## Risks / Trade-offs

- No real corpus pages available yet → the harness can smoke-test on a public or synthetic page, but
  the decision waits for the owner's pages; a smoke test is never reported as the evaluation result.
- RIMES-derived models may carry non-commercial training terms → the ADR compares them against
  permissive-data VLM candidates and records the restriction before any shipping decision.
- CPU inference for page VLMs may be too slow for interactive use → measure seconds per page; line
  TrOCR with ONNX remains the low-latency fallback, and OCR can stay an explicit batch action.
- VLM hallucination on illegible crops → keep raw output, score exact CER, preserve the page image and
  forbid remote or language-model rewriting without user action.
- Line segmentation errors dominate CER → report detection boxes and page-level versus line-level scores,
  and keep a VLM path that does not depend on a detector.
- Model weights bloat the installer → ADR must decide bundled versus explicit download with checksums.

## Migration Plan

No application or format migration. The change adds documentation and a disposable spike harness only;
reverting removes those files.
