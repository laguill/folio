import json
from pathlib import Path

from folio_ocr.bench import run_bench
from folio_ocr.cli import main
from folio_ocr.engines import ENGINES, make_engine

FIXTURE = Path(__file__).parent / "fixtures" / "corpus"


def test_dry_bench_end_to_end(tmp_path):
    out = tmp_path / "result.json"
    result = run_bench(
        corpus_root=FIXTURE,
        engine_id="dry",
        out_path=out,
        warmup=True,
    )
    written = json.loads(out.read_text(encoding="utf-8"))
    assert written == result
    assert result["schema"] == "folio.ocr-spike/1"
    assert result["engine"]["engine_id"] == "dry"
    assert result["engine"]["license"] == "n/a"
    assert result["page_count"] == 1
    assert result["load_ms"] >= 0
    assert result["warmup_latency_ms"] is not None
    assert result["warmup_error"] is None
    assert result["hardware"]["cpu"]
    assert result["hardware"]["ram_bytes"] > 0
    page = result["pages"][0]
    assert page["id"] == "smoke-001"
    assert page["status"] == "ok"
    assert page["raw_output"] == "[dry-run]"
    assert page["cer"] > 0
    assert page["wer"] == 1.0
    assert page["latency_ms"] >= 0
    assert result["aggregate"]["pages"] == 1
    assert result["aggregate"]["cer"] == page["cer"]


def test_dry_bench_without_warmup(tmp_path):
    out = tmp_path / "result.json"
    result = run_bench(
        corpus_root=FIXTURE,
        engine_id="dry",
        out_path=out,
        warmup=False,
    )
    assert result["warmup_latency_ms"] is None
    assert result["warmup_error"] is None


def test_cli_bench_and_list_engines(tmp_path, capsys):
    out = tmp_path / "cli-result.json"
    assert main([
        "bench",
        "--corpus",
        str(FIXTURE),
        "--engine",
        "dry",
        "--out",
        str(out),
        "--no-warmup",
    ]) == 0
    stdout = capsys.readouterr().out
    assert "dry: 1 pages, CER " in stdout
    assert "WER 1.0000" in stdout
    assert out.is_file()

    assert main(["list-engines"]) == 0
    listed = capsys.readouterr().out
    for engine_id in ENGINES:
        assert engine_id in listed


def test_registry_metadata_has_licenses():
    expected = {
        "dry": "n/a",
        "trocr-french": "MIT",
        "trocr-base": "MIT",
        "glm-ocr": "MIT",
        "paddleocr-vl": "Apache-2.0",
        "lightonocr": "Apache-2.0",
    }
    for engine_id, license_id in expected.items():
        info = make_engine(engine_id).info()
        assert info.engine_id == engine_id
        assert info.license == license_id
        assert info.runtime
