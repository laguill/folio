"""Command line entry point for the OCR evaluation spike."""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

from folio_ocr.bench import run_bench
from folio_ocr.corpus import CorpusError, check_corpus
from folio_ocr.engines import ENGINES, make_engine


def _build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="folio-ocr", description=__doc__)
    sub = parser.add_subparsers(dest="command", required=True)

    check = sub.add_parser("check-corpus", help="validate the private corpus layout")
    check.add_argument("--corpus", required=True, help="corpus directory")

    bench = sub.add_parser("bench", help="run one engine on a corpus")
    bench.add_argument("--corpus", required=True, help="corpus directory")
    bench.add_argument("--engine", required=True, choices=sorted(ENGINES))
    bench.add_argument("--out", required=True, help="result JSON path")
    bench.add_argument("--limit", type=int, default=None, help="only score the first N pages")
    bench.add_argument("--no-warmup", action="store_true", help="skip the untimed warm-up pass")
    bench.add_argument(
        "--download",
        action="store_true",
        help="allow downloading cached model weights from Hugging Face",
    )
    bench.add_argument("--revision", default=None, help="model revision or commit to load")

    sub.add_parser("list-engines", help="list candidate engine ids")
    return parser


def _cmd_check_corpus(args: argparse.Namespace) -> int:
    result = check_corpus(args.corpus)
    if result.errors:
        for error in result.errors:
            print(f"error: {error}", file=sys.stderr)
        return 1
    print(f"corpus ok: {len(result.pages)} pages in {result.root}")
    return 0


def _cmd_bench(args: argparse.Namespace) -> int:
    try:
        result = run_bench(
            corpus_root=args.corpus,
            engine_id=args.engine,
            out_path=args.out,
            limit=args.limit,
            warmup=not args.no_warmup,
            download=args.download,
            revision=args.revision,
        )
    except CorpusError as error:
        print(f"corpus error: {error}", file=sys.stderr)
        return 1
    except ModuleNotFoundError as error:
        print(
            f"missing dependency: {error}. Install the optional engine group, for example "
            "`uv sync --extra trocr` or `uv sync --extra vlm`.",
            file=sys.stderr,
        )
        return 1
    except Exception as error:  # noqa: BLE001 - CLI reports a clean message
        print(f"bench error: {type(error).__name__}: {error}", file=sys.stderr)
        if not args.download:
            print("hint: weights must be cached; pass --download once to fetch them.", file=sys.stderr)
        return 1

    aggregate = result["aggregate"]
    print(
        f"{args.engine}: {aggregate['pages']} pages, "
        f"CER {aggregate['cer']:.4f}, WER {aggregate['wer']:.4f}"
        if aggregate["cer"] is not None
        else f"{args.engine}: {aggregate['pages']} pages"
    )
    print(f"result: {Path(args.out).expanduser()}")
    return 0


def _cmd_list_engines(_args: argparse.Namespace) -> int:
    for engine_id in sorted(ENGINES):
        info = make_engine(engine_id).info()
        print(f"{engine_id:14} {info.model_id:38} {info.license}")
    return 0


def main(argv: list[str] | None = None) -> int:
    parser = _build_parser()
    args = parser.parse_args(argv)
    if args.command == "check-corpus":
        return _cmd_check_corpus(args)
    if args.command == "bench":
        return _cmd_bench(args)
    if args.command == "list-engines":
        return _cmd_list_engines(args)
    parser.error(f"unknown command: {args.command}")
    return 2
