from folio_ocr.metrics import (
    aggregate_scores,
    levenshtein,
    normalize_folded,
    normalize_primary,
    score_text,
)


def test_normalize_primary_nfc_and_whitespace():
    assert normalize_primary("  e\u0301te\u0301  \n  chaud ") == "été chaud"


def test_normalize_folded_strips_accents_and_case():
    assert normalize_folded("Été  CHAUD") == "ete chaud"


def test_exact_match_scores_zero():
    score = score_text("Bonjour le monde", "Bonjour le monde")
    assert score["cer"] == 0.0
    assert score["wer"] == 0.0
    assert score["cer_folded"] == 0.0


def test_one_character_error():
    score = score_text("bonjour", "bonjouf")
    assert score["cer"] == 1 / 7
    assert score["wer"] == 1.0
    assert score["cer_edits"] == 1


def test_empty_output_scores_one():
    score = score_text("bonjour", "")
    assert score["cer"] == 1.0
    assert score["wer"] == 1.0
    assert score["empty_output"] is True


def test_folded_view_ignores_case_and_accents():
    score = score_text("Été", "ete")
    assert score["cer"] > 0
    assert score["cer_folded"] == 0.0
    assert score["wer_folded"] == 0.0


def test_whitespace_collapse_does_not_cost_errors():
    score = score_text("a  b\nc", "a b c")
    assert score["cer"] == 0.0
    assert score["wer"] == 0.0


def test_levenshtein():
    assert levenshtein("kitten", "sitting") == 3
    assert levenshtein("", "abc") == 3
    assert levenshtein("abc", "") == 3


def test_aggregate_is_micro_averaged():
    first = score_text("abcd", "abcd")
    second = score_text("abcd", "abxd")
    pages = [
        {
            "cer_edits": first["cer_edits"],
            "wer_edits": first["wer_edits"],
            "reference_length": first["cer_reference_length"],
            "reference_words": first["wer_reference_words"],
            "cer_folded_edits": first["cer_folded_edits"],
            "wer_folded_edits": first["wer_folded_edits"],
            "cer_folded_reference_length": first["cer_folded_reference_length"],
            "wer_folded_reference_words": first["wer_folded_reference_words"],
            "latency_ms": 10.0,
        },
        {
            "cer_edits": second["cer_edits"],
            "wer_edits": second["wer_edits"],
            "reference_length": second["cer_reference_length"],
            "reference_words": second["wer_reference_words"],
            "cer_folded_edits": second["cer_folded_edits"],
            "wer_folded_edits": second["wer_folded_edits"],
            "cer_folded_reference_length": second["cer_folded_reference_length"],
            "wer_folded_reference_words": second["wer_folded_reference_words"],
            "latency_ms": 30.0,
        },
    ]
    aggregate = aggregate_scores(pages)
    assert aggregate["pages"] == 2
    assert aggregate["cer"] == 1 / 8
    assert aggregate["wer"] == 1 / 2
    assert aggregate["median_latency_ms"] == 20.0
    assert aggregate["p95_latency_ms"] == 30.0
