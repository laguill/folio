"""Engine registry for the OCR spike."""

from __future__ import annotations

from typing import Callable

from folio_ocr.engines.base import EngineInfo, OcrEngine
from folio_ocr.engines.dry import DryEngine
from folio_ocr.engines.trocr import TrocrEngine
from folio_ocr.engines.vlm import VlmEngine

ENGINES: dict[str, Callable[..., OcrEngine]] = {
    "dry": DryEngine,
    "trocr-french": lambda **kwargs: TrocrEngine(
        engine_id="trocr-french",
        model_id="dj0w/trocr-french-handwriting-v5",
        license="MIT",
        **kwargs,
    ),
    "trocr-base": lambda **kwargs: TrocrEngine(
        engine_id="trocr-base",
        model_id="microsoft/trocr-base-handwritten",
        license="MIT",
        **kwargs,
    ),
    "glm-ocr": lambda **kwargs: VlmEngine(
        engine_id="glm-ocr",
        model_id="zai-org/GLM-OCR",
        license="MIT",
        prompt="Transcribe the handwritten text in this image. Output only the transcription.",
        **kwargs,
    ),
    "paddleocr-vl": lambda **kwargs: VlmEngine(
        engine_id="paddleocr-vl",
        model_id="PaddlePaddle/PaddleOCR-VL-1.6",
        license="Apache-2.0",
        prompt="Transcribe the handwritten text in this image to Markdown. Output only the transcription.",
        **kwargs,
    ),
    "lightonocr": lambda **kwargs: VlmEngine(
        engine_id="lightonocr",
        model_id="lightonai/LightOnOCR-3-1B",
        license="Apache-2.0",
        prompt="",
        **kwargs,
    ),
}


def make_engine(engine_id: str, **kwargs: object) -> OcrEngine:
    try:
        factory = ENGINES[engine_id]
    except KeyError as error:
        known = ", ".join(sorted(ENGINES))
        raise ValueError(f"unknown engine {engine_id!r}; known: {known}") from error
    return factory(**kwargs)


__all__ = ["ENGINES", "DryEngine", "EngineInfo", "OcrEngine", "TrocrEngine", "VlmEngine", "make_engine"]
