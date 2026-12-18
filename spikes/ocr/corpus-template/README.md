# Private corpus template

Copy this directory outside the public repository and fill it with real pages:

```text
<corpus>/
  metadata.jsonl
  pages/page-001.png
  transcriptions/page-001.md
```

`metadata.example.jsonl` shows the expected row shape. Each line of the real `metadata.jsonl` must
match one page file and one non-empty transcription. Validate with:

```bash
uv run --directory spikes/ocr folio-ocr check-corpus --corpus <corpus>
```

Do not commit real pages or transcriptions here.
