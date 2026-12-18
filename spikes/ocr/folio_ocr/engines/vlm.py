"""Page-level OCR vision-language model adapter running locally on CPU."""

from __future__ import annotations

from pathlib import Path

from folio_ocr.engines.base import EngineInfo, OcrEngine
from folio_ocr.engines.hf_cache import cached_revision, cached_weights_bytes


class VlmEngine(OcrEngine):
    def __init__(
        self,
        *,
        engine_id: str,
        model_id: str,
        license: str,
        prompt: str,
        download: bool = False,
        revision: str | None = None,
        max_new_tokens: int = 2048,
    ) -> None:
        self.engine_id = engine_id
        self.model_id = model_id
        self.license = license
        self.prompt = prompt
        self.download = download
        self.revision = revision
        self.max_new_tokens = max_new_tokens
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
        from transformers import AutoModelForImageTextToText, AutoProcessor

        self._torch = torch
        kwargs: dict[str, object] = {
            "local_files_only": not self.download,
            "trust_remote_code": True,
        }
        if self.revision:
            kwargs["revision"] = self.revision
        self._processor = AutoProcessor.from_pretrained(self.model_id, **kwargs)
        self._model = AutoModelForImageTextToText.from_pretrained(
            self.model_id,
            torch_dtype="auto",
            **kwargs,
        )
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

    def recognize(self, image_path: Path) -> str:
        from PIL import Image

        if self._model is None:
            self.load()
        processor = self._processor
        model = self._model
        torch = self._torch

        with Image.open(image_path) as opened:
            rgb = opened.convert("RGB")
            content: list[dict[str, object]] = [{"type": "image"}]
            if self.prompt:
                content.append({"type": "text", "text": self.prompt})
            messages = [{"role": "user", "content": content}]
            inputs = processor.apply_chat_template(
                messages,
                add_generation_prompt=True,
                tokenize=True,
                return_dict=True,
                return_tensors="pt",
                images=[rgb],
            )
            inputs = inputs.to("cpu")
            with torch.inference_mode():
                generated = model.generate(**inputs, max_new_tokens=self.max_new_tokens)
            input_ids = inputs.get("input_ids")
            prefix = input_ids.shape[1] if input_ids is not None else 0
            text = processor.batch_decode(
                generated[:, prefix:],
                skip_special_tokens=True,
            )[0]
        return text.strip()
