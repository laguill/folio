# OCR evaluation protocol

This protocol measures whether a local handwriting OCR model turns Folio pages into Markdown well
enough to integrate. It follows phase P4 of the roadmap: corpus and protocol first, then a local and
remote spike, then ADR 0005, then only after the ADR any application code.

The harness lives in `spikes/ocr/` and is disposable. It is Python, because the candidate model
ecosystems are Python-first; it is not an application dependency and does not touch `folio-core` or the
desktop shell.

## Private corpus

The corpus is not committed. The harness reads the directory named by the `FOLIO_OCR_CORPUS`
environment variable, or by `--corpus` on the command line.

```text
<corpus>/
  metadata.jsonl
  pages/<id>.png            # or .jpg / .jpeg
  transcriptions/<id>.md
```

Each line of `metadata.jsonl` is one JSON object:

| Field | Type | Meaning |
|---|---|---|
| `id` | string | Unique page identifier, matching the page and transcription file names. |
| `source` | string | `folio-export`, `scan` or `photo`. |
| `width` | integer | Page width in pixels, greater than zero. |
| `height` | integer | Page height in pixels, greater than zero. |
| `language` | string | Main language code, for example `fr` or `en`. |
| `layout` | array of strings | Features present on the page, for example `lines`, `grid`, `diagram`, `math`, `multi-column`. |
| `notes` | string | Optional free text, such as ink colour or lighting. |

`transcriptions/<id>.md` holds the ground truth for the page: what a careful human reads, with real
line breaks, accents, punctuation and original spelling. Do not correct the writer's spelling. A blank
page is not in the corpus; a page with a single word is.

The corpus must contain real pages from the owner. A public sample or a synthetic fixture is a smoke
test only and is never reported as the evaluation result.

## Metrics

The reference and the candidate output are normalized before scoring:

1. Unicode NFC normalization.
2. Every run of whitespace replaced by one ASCII space and the ends trimmed.

The primary score keeps accents and case. The folded view applies `casefold()` and strips combining
marks (NFD, remove category `Mn`, NFC) before whitespace collapsing.

- **CER** is the Levenshtein edit distance between reference and output characters, divided by the
  number of reference characters.
- **WER** is the Levenshtein edit distance between reference and output words, divided by the number
  of reference words.
- An empty output scores 1.0 (100 percent) for both metrics rather than being skipped.
- The aggregate CER and WER are micro-averaged: total edit distance divided by total reference length
  over all scored pages.
- The harness keeps the raw output text and the normalized reference next to each score so every number
  can be checked. Private text stays in the local result JSON and never appears in `docs/`.

A run also records, per page, wall-clock inference latency in milliseconds and the process peak
resident set size; per run it records model load time, weights size, model identifier and revision,
license, CPU, RAM, OS and Python version. The first page is run once as an untimed warm-up; its latency
is reported as `warmup_latency_ms` and not included in the latency percentiles. Latency excludes model
download and model load.

All numbers are labelled with the hardware that produced them. Numbers from a machine other than
the reference Lenovo X1 are not presented as reference-laptop latency.

## Run validity

A run is valid when:

- every page in the corpus has a page file, a non-empty transcription and metadata accepted by
  `check-corpus`;
- the engine identifier, model revision, license and hardware fields are present in the result;
- every page in the corpus is scored, including empty or failed outputs;
- no remote model call happened during a default run.

A failed or slow candidate is a valid result and is reported. A skipped page, a missing hardware field
or a remote call without the explicit flag invalidates the run.

## Local-first rule

Default runs execute locally from cached weights. The harness does not contact a model provider unless
the owner passes the explicit download option for model weights (`--download`) or a remote reference
mode that requires confirmation. A remote reference pass is never part of the default matrix and never
uploads a page silently.

## Candidate matrix

All candidates are permissively licensed at the weights level and run offline once cached:

| Engine id | Model | Role | Weights license | Notes |
|---|---|---|---|---|
| `dry` | none | Harness smoke test | n/a | Returns a fixed marker; never a real score. |
| `trocr-french` | `dj0w/trocr-french-handwriting-v5` | French line specialist | MIT | Fine-tuned TrOCR on RIMES and custom data; check RIMES training terms before shipping. |
| `trocr-base` | `microsoft/trocr-base-handwritten` | Line baseline | MIT | English IAM base, useful as a floor. |
| `pylaia-rimes` | `Teklia/pylaia-rimes` | French line alternative | MIT | PyLaia runtime; check RIMES training terms before shipping. |
| `glm-ocr` | `zai-org/GLM-OCR` | Compact page VLM | MIT | 1.3B parameters; full page, no separate detector. |
| `paddleocr-vl` | `PaddlePaddle/PaddleOCR-VL-1.6` | Compact page VLM | Apache-2.0 | 0.96B parameters. |
| `lightonocr` | `lightonai/LightOnOCR-3-1B` | Compact page VLM | Apache-2.0 | 1.0B parameters. |

Line-level candidates use a projection-profile text-line detector on dark ink before recognition; the
result records whether a line crop failed at detection or at recognition. The detector is part of the
spike and may be replaced by a learned detector if the private pages need it. Page-level VLMs read the
full page directly. The harness records which runtime path ran (Transformers on CPU, Ollama on CPU, or
another local backend).

## Commands

```bash
# Validate the corpus shape
uv run --directory spikes/ocr folio-ocr check-corpus --corpus "$FOLIO_OCR_CORPUS"

# Smoke test without downloading weights
uv run --directory spikes/ocr folio-ocr bench --corpus spikes/ocr/tests/fixtures/corpus --engine dry --out /tmp/ocr-dry.json

# Real candidate run (weights must already be cached unless --download is passed)
uv run --directory spikes/ocr folio-ocr bench --corpus "$FOLIO_OCR_CORPUS" --engine trocr-french --out spikes/ocr/results/run.json
```

## Results

Filled after the owner's private corpus is run. Only aggregates and hardware are published here; no
page transcription is copied.

| Date | Engine | Model revision | License | Pages | CER | WER | Median latency | p95 latency | Peak RSS | Weights | Hardware | Verdict |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
