import shutil
from pathlib import Path

import pytest

from folio_ocr.cli import main
from folio_ocr.corpus import CorpusError, check_corpus, load_corpus

FIXTURE = Path(__file__).parent / "fixtures" / "corpus"


def _copy_fixture(tmp_path: Path) -> Path:
    destination = tmp_path / "corpus"
    shutil.copytree(FIXTURE, destination)
    return destination


def test_fixture_corpus_is_valid():
    check = check_corpus(FIXTURE)
    assert check.ok
    assert len(check.pages) == 1
    page = check.pages[0]
    assert page.id == "smoke-001"
    assert page.page_path is not None and page.page_path.name == "smoke-001.png"
    assert page.transcription_path is not None


def test_missing_transcription_is_reported(tmp_path):
    corpus = _copy_fixture(tmp_path)
    (corpus / "transcriptions" / "smoke-001.md").unlink()
    check = check_corpus(corpus)
    assert not check.ok
    assert any("missing transcriptions/smoke-001.md" in error for error in check.errors)
    with pytest.raises(CorpusError):
        load_corpus(corpus)


def test_empty_transcription_is_refused(tmp_path):
    corpus = _copy_fixture(tmp_path)
    (corpus / "transcriptions" / "smoke-001.md").write_text("  \n", encoding="utf-8")
    check = check_corpus(corpus)
    assert not check.ok
    assert any("transcription is empty" in error for error in check.errors)


def test_missing_page_is_reported(tmp_path):
    corpus = _copy_fixture(tmp_path)
    (corpus / "pages" / "smoke-001.png").unlink()
    check = check_corpus(corpus)
    assert not check.ok
    assert any("missing pages/smoke-001.png" in error for error in check.errors)


def test_invalid_metadata_is_reported(tmp_path):
    corpus = _copy_fixture(tmp_path)
    (corpus / "metadata.jsonl").write_text(
        '{"id":"smoke-001","source":"photo","width":0,"height":40,"language":"fr"}\n',
        encoding="utf-8",
    )
    check = check_corpus(corpus)
    assert not check.ok
    assert any("width must be a positive integer" in error for error in check.errors)


def test_duplicate_id_is_reported(tmp_path):
    corpus = _copy_fixture(tmp_path)
    row = (corpus / "metadata.jsonl").read_text(encoding="utf-8").strip()
    (corpus / "metadata.jsonl").write_text(row + "\n" + row + "\n", encoding="utf-8")
    check = check_corpus(corpus)
    assert not check.ok
    assert any("duplicate id" in error for error in check.errors)


def test_cli_check_corpus_exit_codes(tmp_path, capsys):
    assert main(["check-corpus", "--corpus", str(FIXTURE)]) == 0
    assert "corpus ok: 1 pages" in capsys.readouterr().out

    corpus = _copy_fixture(tmp_path)
    (corpus / "pages" / "smoke-001.png").unlink()
    assert main(["check-corpus", "--corpus", str(corpus)]) == 1
    assert "missing pages/smoke-001.png" in capsys.readouterr().err
