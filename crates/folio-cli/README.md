# folio-cli

The debugging and verification tool for the `.folio` page format. It runs
without a window, so an agent or CI can see a stroke and measure a cadence.

```bash
cargo run -p folio-cli -- <command>
```

## Commands

| Command | What it does |
|---|---|
| `inspect <page.folio> [--json]` | Prints stroke and point counts, duration, effective cadence, pressure and tilt spread, page bounds. `--json` prints the same numbers as one object for a script. |
| `render <page.folio> --out <page.svg>` | Writes a standalone SVG: one `<path>` per non-empty stroke, `viewBox` at the page size. |
| `validate <page.folio>` | Exits `0` and prints `"<path>: valid"` when the file parses; otherwise prints the reason on stderr and exits non-zero. |
| `synth --out <page.folio>` | Writes a deterministic two-stroke page, byte-identical on every run, for tests and demos. |

## Example

```console
$ cargo run -q -p folio-cli -- synth --out page.folio
wrote page.folio

$ cargo run -q -p folio-cli -- inspect page.folio
page     1280.00 x 900.00
strokes  2
points   7
time     0.056 s (56000 us)
cadence  125.0 points/s
pressure min 0.20  max 0.80  mean 0.479  distinct 7
tilt x   0.00 .. 0.00
tilt y   0.00 .. 0.00

$ cargo run -q -p folio-cli -- render page.folio --out page.svg
wrote page.svg

$ cargo run -q -p folio-cli -- inspect page.folio --json
{
  "page_width": 1280.0,
  "page_height": 900.0,
  "strokes": 2,
  "points": 7,
  ...
}
```

The SVG stroke width follows the mean pressure of each stroke; it does not vary
along the stroke. That limit is documented on `folio_core::render_svg`.

## Exit codes

`0` on success. `1` on a bad argument, an unreadable file, a file the format
refuses, or a write error; the reason goes to stderr.
