"""Line-level TrOCR adapter with a projection-profile line detector."""

from __future__ import annotations

from pathlib import Path

from folio_ocr.engines.base import EngineInfo, OcrEngine
from folio_ocr.engines.hf_cache import cached_revision, cached_weights_bytes


def detect_line_boxes(image_path: Path) -> list[tuple[int, int, int, int]]:
    """Find horizontal ink bands and return clamped (left, top, right, bottom) boxes.

    Ruled paper lines are light and excluded by the darkness threshold; dark ink forms
    horizontal runs that are merged across small gaps. A page with no detectable band
    falls back to the whole image, so recognition still runs and the failure can be scored.
    """
    from PIL import Image, ImageOps
    import numpy as np

    with Image.open(image_path) as opened:
        rgb = opened.convert("RGB")
        gray = ImageOps.grayscale(rgb)
        width, height = gray.size
        array = np.asarray(gray, dtype=np.float32)

    mask = array < 140.0
    row_counts = mask.sum(axis=1)
    min_ink = max(2, int(width * 0.002))
    active = row_counts >= min_ink

    runs: list[list[int]] = []
    start: int | None = None
    for y in range(height):
        if active[y] and start is None:
            start = y
        elif not active[y] and start is not None:
            runs.append([start, y])
            start = None
    if start is not None:
        runs.append([start, height])

    if not runs:
        return [(0, 0, width, height)]

    # Merge runs separated by a small gap, which happens inside tall glyphs or dots.
    merged: list[list[int]] = []
    for run in runs:
        if merged and run[0] - merged[-1][1] <= 4:
            merged[-1][1] = run[1]
        else:
            merged.append(run)

    boxes: list[tuple[int, int, int, int]] = []
    for top, bottom in merged:
        if bottom - top < 3:
            continue
        band = mask[top:bottom, :]
        columns = np.flatnonzero(band.any(axis=0))
        if columns.size == 0:
            continue
        left = int(columns[0])
        right = int(columns[-1]) + 1
        pad_y = max(2, int((bottom - top) * 0.25))
        pad_x = max(4, int(width * 0.02))
        boxes.append(
            (
                max(0, left - pad_x),
                max(0, top - pad_y),
                min(width, right + pad_x),
                min(height, bottom + pad_y),
            )
        )
    return boxes or [(0, 0, width, height)]


class TrocrEngine(OcrEngine):
    def __init__(
        self,
        *,
        engine_id: str,
        model_id: str,
        license: str,
        download: bool = False,
        revision: str | None = None,
        max_new_tokens: int = 128,
        beams: int = 4,
    ) -> None:
        self.engine_id = engine_id
        self.model_id = model_id
        self.license = license
        self.download = download
        self.revision = revision
        self.max_new_tokens = max_new_tokens
        self.beams = beams
        self._processor = None
        self._model = None
        self._torch = None
        self._weights_bytes = 0
        self._resolved_revision = revision or "main"

    def info(self) -> EngineInfo:
        return EngineInfo(
            engine_id=self.engine_id,
            model_id=self.model_id,
            model_revision=self._resolved_revision,
            license=self.license,
            runtime="transformers-cpu",
            weights_bytes=self._weights_bytes,
        )

    def load(self) -> None:
        import torch
        from transformers import TrOCRProcessor, VisionEncoderDecoderModel

        self._torch = torch
        kwargs: dict[str, object] = {
            "local_files_only": not self.download,
        }
        if self.revision:
            kwargs["revision"] = self.revision
        self._processor = TrOCRProcessor.from_pretrained(self.model_id, **kwargs)
        self._model = VisionEncoderDecoderModel.from_pretrained(self.model_id, **kwargs)
        self._model.to("cpu")
        self._model.eval()
        commit = getattr(self._model.config, "_commit_hash", None)
        local = cached_revision(self.model_id)
        if isinstance(local, str) and local:
            self._resolved_revision = local
        elif isinstance(commit, str) and commit:
            self._resolved_revision = commit
        size = cached_weights_bytes(self.model_id, self.revision)
        if not size:
            try:
                size = int(self._model.get_memory_footprint())
            except Exception:
                size = 0
        self._weights_bytes = size

    def _recognize_crop(self, crop) -> str:
        processor = self._processor
        model = self._model
        torch = self._torch
        pixel_values = processor(images=crop, return_tensors="pt").pixel_values
        with torch.inference_mode():
            generated = model.generate(
                pixel_values,
                max_new_tokens=self.max_new_tokens,
                num_beams=max(1, self.beams),
            )
        return processor.batch_decode(generated, skip_special_tokens=True)[0].strip()

    def recognize(self, image_path: Path) -> str:
        from PIL import Image

        if self._model is None:
            self.load()
        boxes = detect_line_boxes(image_path)
        lines: list[str] = []
        with Image.open(image_path) as opened:
            rgb = opened.convert("RGB")
            for left, top, right, bottom in boxes:
                crop = rgb.crop((left, top, right, bottom))
                lines.append(self._recognize_crop(crop))
        return "\n".join(line for line in lines if line)
