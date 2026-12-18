"""Private OCR corpus discovery and validation."""

from __future__ import annotations

import json
from dataclasses import dataclass, field
from pathlib import Path

SOURCES = {"folio-export", "scan", "photo"}
PAGE_SUFFIXES = (".png", ".jpg", ".jpeg")


class CorpusError(Exception):
    """Raised when a corpus cannot be used for a benchmark run."""


@dataclass
class PageRecord:
    id: str
    source: str
    width: int
    height: int
    language: str
    layout: list[str] = field(default_factory=list)
    notes: str = ""
    page_path: Path | None = None
    transcription_path: Path | None = None


@dataclass
class CorpusCheck:
    root: Path
    pages: list[PageRecord] = field(default_factory=list)
    errors: list[str] = field(default_factory=list)

    @property
    def ok(self) -> bool:
        return not self.errors


def _find_page_file(pages_dir: Path, page_id: str) -> Path | None:
    for suffix in PAGE_SUFFIXES:
        candidate = pages_dir / f"{page_id}{suffix}"
        if candidate.is_file():
            return candidate
    return None


def _validate_metadata(row: object, index: int) -> tuple[PageRecord | None, list[str]]:
    errors: list[str] = []
    where = f"metadata.jsonl line {index}"
    if not isinstance(row, dict):
        return None, [f"{where}: expected a JSON object"]

    page_id = row.get("id")
    if not isinstance(page_id, str) or not page_id.strip():
        errors.append(f"{where}: missing or invalid id")
        page_id = ""
    elif "/" in page_id or "\\" in page_id or page_id in {".", ".."}:
        errors.append(f"{where}: id must be a plain file stem, got {page_id!r}")

    source = row.get("source")
    if source not in SOURCES:
        errors.append(f"{where}: source must be one of {sorted(SOURCES)}, got {source!r}")

    width = row.get("width")
    if not isinstance(width, int) or isinstance(width, bool) or width <= 0:
        errors.append(f"{where}: width must be a positive integer")
    height = row.get("height")
    if not isinstance(height, int) or isinstance(height, bool) or height <= 0:
        errors.append(f"{where}: height must be a positive integer")

    language = row.get("language")
    if not isinstance(language, str) or not language.strip():
        errors.append(f"{where}: language must be a non-empty string")

    layout = row.get("layout", [])
    if not isinstance(layout, list) or any(not isinstance(item, str) for item in layout):
        errors.append(f"{where}: layout must be an array of strings")

    notes = row.get("notes", "")
    if not isinstance(notes, str):
        errors.append(f"{where}: notes must be a string")

    if errors or not page_id:
        return None, errors

    return (
        PageRecord(
            id=page_id,
            source=source,
            width=width,
            height=height,
            language=language.strip(),
            layout=layout,
            notes=notes,
        ),
        [],
    )


def check_corpus(root: str | Path) -> CorpusCheck:
    root_path = Path(root).expanduser().resolve()
    result = CorpusCheck(root=root_path)
    if not root_path.is_dir():
        result.errors.append(f"corpus directory not found: {root_path}")
        return result

    metadata_path = root_path / "metadata.jsonl"
    if not metadata_path.is_file():
        result.errors.append(f"missing metadata file: {metadata_path}")
        return result

    pages_dir = root_path / "pages"
    transcriptions_dir = root_path / "transcriptions"
    if not pages_dir.is_dir():
        result.errors.append(f"missing pages directory: {pages_dir}")
    if not transcriptions_dir.is_dir():
        result.errors.append(f"missing transcriptions directory: {transcriptions_dir}")
    if result.errors:
        return result

    seen_ids: set[str] = set()
    for index, raw in enumerate(metadata_path.read_text(encoding="utf-8").splitlines(), start=1):
        if not raw.strip():
            continue
        try:
            row = json.loads(raw)
        except json.JSONDecodeError as error:
            result.errors.append(f"metadata.jsonl line {index}: invalid JSON ({error.msg})")
            continue
        record, row_errors = _validate_metadata(row, index)
        if row_errors or record is None:
            result.errors.extend(row_errors)
            continue
        if record.id in seen_ids:
            result.errors.append(f"metadata.jsonl line {index}: duplicate id {record.id!r}")
            continue
        seen_ids.add(record.id)

        page_path = _find_page_file(pages_dir, record.id)
        if page_path is None:
            result.errors.append(
                f"page {record.id}: missing pages/{record.id}.png (or .jpg/.jpeg)"
            )
        transcription_path = transcriptions_dir / f"{record.id}.md"
        if not transcription_path.is_file():
            result.errors.append(f"page {record.id}: missing transcriptions/{record.id}.md")
        elif not transcription_path.read_text(encoding="utf-8").strip():
            result.errors.append(f"page {record.id}: transcription is empty")
        record.page_path = page_path
        record.transcription_path = transcription_path
        result.pages.append(record)

    if not result.pages and not result.errors:
        result.errors.append("corpus has no pages")
    return result


def load_corpus(root: str | Path) -> list[PageRecord]:
    check = check_corpus(root)
    if not check.ok:
        raise CorpusError("; ".join(check.errors))
    return check.pages
