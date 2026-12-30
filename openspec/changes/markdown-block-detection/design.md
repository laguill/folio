# Range mapping

## Context

Markdown parsers normalize newlines. The editor must retain exact source bytes.

## Goals / Non-Goals

Support independent single-line prose blocks. Defer rich inline editing, full
Pandoc syntax, file locking and the desktop document UI.

## Decisions

Use markdown-it (MIT) for block line maps and inline tokens. Derive byte offsets
from the original UTF-8 input. Keep unknown regions opaque and rebuild a draft
from original slices in order. Never render document HTML.

## Risks / Trade-offs

Conservative selection leaves some valid prose read-only. Dedicated test cases
cover syntax Markdown alone cannot recognize, including nested fenced divs.
