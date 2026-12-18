# Folio OCR spike

Disposable evaluation harness for the OCR model decision. Read `docs/ocr.md` at the repository root
for the protocol, metrics, candidate matrix and privacy rules.

The harness uses only the Python standard library by default. Real engines install optional extras:

```bash
uv sync --directory spikes/ocr --extra trocr --extra vlm
```

## Commands

```bash
uv run --directory spikes/ocr pytest
uv run --directory spikes/ocr folio-ocr list-engines
uv run --directory spikes/ocr folio-ocr check-corpus --corpus "$FOLIO_OCR_CORPUS"
uv run --directory spikes/ocr folio-ocr bench --corpus spikes/ocr/tests/fixtures/corpus --engine dry --out /tmp/ocr-dry.json
```

A real run never calls the network unless `--download` is passed. Private pages and results stay
outside the public repository; the fixture here is synthetic.

## Layout

- `folio_ocr/corpus.py`: corpus discovery and validation.
- `folio_ocr/metrics.py`: CER, WER, folded view and aggregation.
- `folio_ocr/engines/`: dry, TrOCR line-level and page-level VLM adapters.
- `folio_ocr/bench.py`: timed run and JSON result writer.
- `tests/fixtures/corpus/`: synthetic smoke corpus, never an evaluation result.
