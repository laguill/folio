"""OCR accuracy metrics: CER and WER with a normalized and a folded view."""

from __future__ import annotations

import math
import statistics
import unicodedata
from typing import Iterable, Sequence


def normalize_primary(text: str) -> str:
    """Unicode NFC, collapse every whitespace run to one space, trim."""
    return " ".join(unicodedata.normalize("NFC", text).split())


def normalize_folded(text: str) -> str:
    """Case and accent folded, then whitespace collapsed."""
    decomposed = unicodedata.normalize("NFD", text.casefold())
    without_marks = "".join(ch for ch in decomposed if unicodedata.category(ch) != "Mn")
    return normalize_primary(without_marks)


def levenshtein(reference: Sequence[str], hypothesis: Sequence[str]) -> int:
    """Edit distance between two sequences of characters or tokens."""
    if reference == hypothesis:
        return 0
    if not reference:
        return len(hypothesis)
    if not hypothesis:
        return len(reference)
    previous = list(range(len(hypothesis) + 1))
    for i, ref_item in enumerate(reference, start=1):
        current = [i]
        for j, hyp_item in enumerate(hypothesis, start=1):
            cost = 0 if ref_item == hyp_item else 1
            current.append(
                min(
                    previous[j] + 1,
                    current[j - 1] + 1,
                    previous[j - 1] + cost,
                )
            )
        previous = current
    return previous[-1]


def _rate(reference: str, hypothesis: str, split_words: bool) -> tuple[float, int, int]:
    ref_seq = reference.split(" ") if split_words and reference else (
        list(reference) if reference else []
    )
    hyp_seq = hypothesis.split(" ") if split_words and hypothesis else (
        list(hypothesis) if hypothesis else []
    )
    if not ref_seq:
        return 0.0, 0, 0
    distance = levenshtein(ref_seq, hyp_seq)
    return distance / len(ref_seq), distance, len(ref_seq)


def score_text(reference: str, hypothesis: str) -> dict[str, object]:
    """Score one page. Empty hypothesis scores 1.0 on every rate."""
    ref = normalize_primary(reference)
    hyp = normalize_primary(hypothesis)
    ref_folded = normalize_folded(reference)
    hyp_folded = normalize_folded(hypothesis)

    cer, cer_edits, cer_ref = _rate(ref, hyp, split_words=False)
    wer, wer_edits, wer_ref = _rate(ref, hyp, split_words=True)
    cer_folded, cer_folded_edits, cer_folded_ref = _rate(
        ref_folded, hyp_folded, split_words=False
    )
    wer_folded, wer_folded_edits, wer_folded_ref = _rate(
        ref_folded, hyp_folded, split_words=True
    )

    return {
        "raw_output": hypothesis,
        "normalized_reference": ref,
        "normalized_output": hyp,
        "cer": cer,
        "wer": wer,
        "cer_edits": cer_edits,
        "cer_reference_length": cer_ref,
        "wer_edits": wer_edits,
        "wer_reference_words": wer_ref,
        "cer_folded": cer_folded,
        "wer_folded": wer_folded,
        "cer_folded_edits": cer_folded_edits,
        "cer_folded_reference_length": cer_folded_ref,
        "wer_folded_edits": wer_folded_edits,
        "wer_folded_reference_words": wer_folded_ref,
        "empty_output": hyp == "",
    }


def aggregate_scores(pages: Iterable[dict[str, object]]) -> dict[str, object]:
    """Micro-average CER/WER and compute latency percentiles from scored pages."""
    pages = list(pages)
    scored = [page for page in pages if page.get("reference_length", 0) > 0]
    # The bench passes metric fields; fall back to percentage points only when a caller
    # provides precomputed rates. The canonical bench records edit counts and lengths.
    total_chars = sum(int(p.get("reference_length", 0)) for p in scored)
    total_words = sum(int(p.get("reference_words", 0)) for p in scored)
    total_folded_chars = sum(int(p.get("cer_folded_reference_length", 0)) for p in scored)
    total_folded_words = sum(int(p.get("wer_folded_reference_words", 0)) for p in scored)
    total_cer_edits = sum(int(p.get("cer_edits", 0)) for p in scored)
    total_wer_edits = sum(int(p.get("wer_edits", 0)) for p in scored)
    total_cer_folded_edits = sum(int(p.get("cer_folded_edits", 0)) for p in scored)
    total_wer_folded_edits = sum(int(p.get("wer_folded_edits", 0)) for p in scored)

    latencies = [float(p["latency_ms"]) for p in pages if "latency_ms" in p]
    aggregate: dict[str, object] = {
        "pages": len(pages),
        "cer": (total_cer_edits / total_chars) if total_chars else None,
        "wer": (total_wer_edits / total_words) if total_words else None,
        "cer_folded": (total_cer_folded_edits / total_folded_chars) if total_folded_chars else None,
        "wer_folded": (total_wer_folded_edits / total_folded_words) if total_folded_words else None,
        "reference_characters": total_chars,
        "reference_words": total_words,
    }
    if latencies:
        ordered = sorted(latencies)
        aggregate["median_latency_ms"] = float(statistics.median(ordered))
        index = max(0, math.ceil(0.95 * len(ordered)) - 1)
        aggregate["p95_latency_ms"] = ordered[index]
        aggregate["max_latency_ms"] = ordered[-1]
    return aggregate
