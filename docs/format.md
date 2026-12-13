# Page format, version 1

A Folio page is one plain-text JSON file, `.folio.json`, containing one page. It stays readable
without Folio: any text editor and any JSON parser can open it. The Rust core owns the shape in
`crates/folio-core/src/lib.rs`; this document is the contract for that code and for external tools.

## Encoding

- UTF-8, LF line endings, pretty-printed JSON with two-space indentation.
- One page per file. No index, no database, no sidecar file.
- Floating-point values are written in the shortest form that round-trips the `f32` exactly.

## Top level

| Field | Type | Meaning |
|---|---|---|
| `format` | string | Always `folio.page/1`. Identifies the format family. |
| `version` | integer | Always `1` for this document. Unknown values are refused. |
| `width` | number | Page width in CSS pixels at 100% zoom. Positive and finite. |
| `height` | number | Page height in CSS pixels at 100% zoom. Positive and finite. |
| `strokes` | array | Strokes in drawing order. May be empty. |

## Strokes and points

A stroke is `{ "points": [...] }`: an ordered set of samples, split on pen-up. A point has:

| Field | Type | Meaning |
|---|---|---|
| `x` | number | Horizontal position in CSS pixels, origin at the page's top-left, y down. |
| `y` | number | Vertical position in CSS pixels, origin at the page's top-left, y down. |
| `pressure` | number | Normalized pressure in `[0, 1]`. Devices without pressure report `0.5`. |
| `tilt_x` | number | Tilt in degrees from the vertical. `0` when the device reports none. |
| `tilt_y` | number | Tilt in degrees from the vertical. `0` when the device reports none. |
| `time_us` | integer | Sample time in whole microseconds, non-decreasing within a page. |

Coordinates are not scaled, snapped or rounded on save or load: 100% zoom means one CSS pixel in the
file is one CSS pixel on screen. `time_us` uses the device clock, so its origin is arbitrary; only the
differences between samples are meaningful.

## Complete example

```json
{
  "format": "folio.page/1",
  "version": 1,
  "width": 1280.0,
  "height": 900.0,
  "strokes": [
    {
      "points": [
        { "x": 10.5, "y": 20.25, "pressure": 0.31, "tilt_x": 12.5, "tilt_y": -3.25, "time_us": 1700000000123 },
        { "x": 14.75, "y": 24.0, "pressure": 0.62, "tilt_x": 11.0, "tilt_y": -2.5, "time_us": 1700000000888 }
      ]
    },
    {
      "points": [
        { "x": 200.0, "y": 120.0, "pressure": 0.5, "tilt_x": 0.0, "tilt_y": 0.0, "time_us": 1700000004000 }
      ]
    }
  ]
}
```

## Reader rules

A reader MUST:

1. parse the header first and refuse an unknown `format` or `version` with a clear error;
2. refuse malformed JSON, a missing required field, a non-finite coordinate, or a pressure outside
   `[0, 1]`;
3. ignore fields it does not know, so an additive field does not break older readers;
4. never overwrite a file it could not read.

A refused file is left untouched. Folio does not repair, migrate or partially load it.

## Evolution rules

- **Additive, optional field, meaning unchanged:** stays in `folio.page/1`. Older readers ignore it,
  and a page that loses the field when rewritten must render identically without it.
- **Additive field that changes rendering:** bumps `version` and `format` to `folio.page/2`.
- **Changed meaning, unit, coordinate system, required field, or removed field:** bumps `version` and
  `format` to `folio.page/2`. There is no in-place migration inside version 1.
- **New version:** readers refuse it by version number, even when the body happens to parse. Writers
  only write the version their code implements.
- The number in `format` and the integer `version` always move together, so a human can see at a glance
  which contract the file follows.
