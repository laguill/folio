"""Hugging Face cache helpers used by the spike engines."""

from __future__ import annotations

from pathlib import Path

WEIGHT_FILES = (
    "model.safetensors",
    "model.safetensors.index.json",
    "pytorch_model.bin",
    "pytorch_model.bin.index.json",
)


def cached_revision(repo_id: str) -> str | None:
    """Return a locally cached snapshot commit hash for a Hugging Face repository."""
    try:
        from huggingface_hub import scan_cache_dir
    except ImportError:
        return None
    try:
        cache = scan_cache_dir()
    except Exception:
        return None
    for repo in cache.repos:
        if repo.repo_id != repo_id:
            continue
        revisions = sorted(repo.revisions, key=lambda item: item.last_modified, reverse=True)
        if revisions:
            return revisions[0].commit_hash
    return None


def cached_weights_bytes(repo_id: str, revision: str | None = None) -> int:
    """Best-effort disk size of cached weights for a Hugging Face repository."""
    try:
        from huggingface_hub import try_to_load_from_cache
    except ImportError:
        return 0
    for filename in WEIGHT_FILES:
        try:
            path = try_to_load_from_cache(repo_id, filename, revision=revision)
        except Exception:
            return 0
        if isinstance(path, str):
            candidate = Path(path)
            if candidate.is_file():
                return candidate.stat().st_size
            if filename.endswith(".json") and candidate.is_file():
                # Sharded index: sum the shard files listed in the index.
                import json

                try:
                    index = json.loads(candidate.read_text(encoding="utf-8"))
                except (OSError, ValueError):
                    return 0
                total = 0
                for shard in index.get("weight_map", {}).values():
                    shard_path = candidate.parent / shard
                    if shard_path.is_file():
                        total += shard_path.stat().st_size
                if total:
                    return total
    return 0
