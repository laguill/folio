"""Benchmark runner: corpus in, per-page scores and JSON result out."""

from __future__ import annotations

import json
import time
from dataclasses import asdict
from datetime import datetime, timezone
from pathlib import Path

from folio_ocr.corpus import load_corpus
from folio_ocr.engines import make_engine
from folio_ocr.hardware import hardware_info, peak_rss_bytes
from folio_ocr.metrics import aggregate_scores, score_text


def _page_record(page_id: str, reference: str, output: str, latency_ms: float, error: str | None) -> dict[str, object]:
    score = score_text(reference, output)
    return {
        "id": page_id,
        "status": "error" if error else "ok",
        "error": error,
        "raw_output": score["raw_output"],
        "normalized_reference": score["normalized_reference"],
        "normalized_output": score["normalized_output"],
        "cer": score["cer"],
        "wer": score["wer"],
        "cer_folded": score["cer_folded"],
        "wer_folded": score["wer_folded"],
        "cer_edits": score["cer_edits"],
        "wer_edits": score["wer_edits"],
        "reference_length": score["cer_reference_length"],
        "reference_words": score["wer_reference_words"],
        "cer_folded_edits": score["cer_folded_edits"],
        "wer_folded_edits": score["wer_folded_edits"],
        "cer_folded_reference_length": score["cer_folded_reference_length"],
        "wer_folded_reference_words": score["wer_folded_reference_words"],
        "latency_ms": round(latency_ms, 3),
        "peak_rss_bytes": peak_rss_bytes(),
    }


def run_bench(
    *,
    corpus_root: str | Path,
    engine_id: str,
    out_path: str | Path,
    limit: int | None = None,
    warmup: bool = True,
    download: bool = False,
    revision: str | None = None,
) -> dict[str, object]:
    pages = load_corpus(corpus_root)
    if limit is not None:
        pages = pages[:limit]
    engine = make_engine(engine_id, download=download, revision=revision)

    started_at = datetime.now(timezone.utc).isoformat()
    load_start = time.perf_counter()
    engine.load()
    load_ms = (time.perf_counter() - load_start) * 1000.0

    warmup_latency_ms: float | None = None
    warmup_error: str | None = None
    if warmup and pages:
        warmup_start = time.perf_counter()
        try:
            engine.recognize(pages[0].page_path)
        except Exception as error:  # noqa: BLE001 - recorded as evidence, not hidden
            warmup_error = f"{type(error).__name__}: {error}"
        warmup_latency_ms = (time.perf_counter() - warmup_start) * 1000.0

    records: list[dict[str, object]] = []
    try:
        for page in pages:
            assert page.page_path is not None
            assert page.transcription_path is not None
            reference = page.transcription_path.read_text(encoding="utf-8")
            error: str | None = None
            output = ""
            page_start = time.perf_counter()
            try:
                output = engine.recognize(page.page_path)
            except Exception as exc:  # noqa: BLE001 - score failed pages as empty
                error = f"{type(exc).__name__}: {exc}"
            latency_ms = (time.perf_counter() - page_start) * 1000.0
            records.append(_page_record(page.id, reference, output, latency_ms, error))
    finally:
        engine.close()

    info = engine.info()
    result: dict[str, object] = {
        "schema": "folio.ocr-spike/1",
        "started_at": started_at,
        "engine": asdict(info),
        "hardware": hardware_info(),
        "corpus": str(Path(corpus_root).expanduser().resolve()),
        "page_count": len(pages),
        "load_ms": round(load_ms, 3),
        "warmup_latency_ms": round(warmup_latency_ms, 3) if warmup_latency_ms is not None else None,
        "warmup_error": warmup_error,
        "pages": records,
        "aggregate": aggregate_scores(records),
        "peak_rss_bytes": peak_rss_bytes(),
    }

    destination = Path(out_path).expanduser()
    destination.parent.mkdir(parents=True, exist_ok=True)
    destination.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return result
