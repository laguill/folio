"""Smoke-test engine that returns a fixed marker without any model."""

from __future__ import annotations

from pathlib import Path

from folio_ocr.engines.base import EngineInfo, OcrEngine


class DryEngine(OcrEngine):
    def __init__(self, **_kwargs: object) -> None:
        pass

    def info(self) -> EngineInfo:
        return EngineInfo(
            engine_id="dry",
            model_id="dry-run",
            model_revision="local",
            license="n/a",
            runtime="stdlib",
            weights_bytes=0,
        )

    def recognize(self, image_path: Path) -> str:
        return "[dry-run]"
