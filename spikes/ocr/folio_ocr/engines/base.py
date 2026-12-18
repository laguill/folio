"""Engine protocol shared by all OCR candidates."""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path


@dataclass(frozen=True)
class EngineInfo:
    engine_id: str
    model_id: str
    model_revision: str
    license: str
    runtime: str
    weights_bytes: int = 0


class OcrEngine:
    """One candidate model. `load` runs before scoring and is timed separately."""

    def info(self) -> EngineInfo:
        raise NotImplementedError

    def load(self) -> None:
        """Load model weights from local cache, or fail with a clear message."""

    def recognize(self, image_path: Path) -> str:
        raise NotImplementedError

    def close(self) -> None:
        """Release resources if the backend needs it."""
