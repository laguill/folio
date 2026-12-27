# Page format, versions 2 to 4

Pages with sticky notes use at least `format: "folio.page/3"`, `version: 3`. All v2 ink rules
below still apply. `notes` is an array in stacking order (absent means empty). Each
entry has a unique nonempty string `id`, finite nonnegative `x` and `y` in page
pixels at 100%, plain Unicode `text` and a `#RRGGBB` background `color`. The anchor
is the top left. Zoom and scroll are view state. Older readers reject this header.
Pages without notes can still use v2.

A Folio page is one `.folio` file: a gzip stream whose payload is a single UTF-8 JSON document.
The envelope keeps pages small on disk and on the wire, the way Rnote, Xournal++ and VectorCraft store
their documents. The payload stays inspectable without Folio: `gunzip -c` returns readable JSON, and
any JSON parser can open it. The Rust core owns the shape in `crates/folio-core/src/lib.rs`; this
document is the contract for that code and for external tools. Version 2 adds a colour per stroke.
Version 1 pages stay readable and are written as version 2 on the next save.

## Encoding

- The file is a gzip stream (RFC 1952). A reader must see the two magic bytes `1f 8b`.
- The gzip payload is one UTF-8 JSON document, pretty-printed with two-space indentation.
- One page per file. No index, no database, no sidecar file.
- Floating-point values are written in the shortest form that round-trips the `f32` exactly.
- The writer is deterministic within a build: the same page encodes to the same bytes with the same
  compressor version.

## Inspecting a file

```bash
file page.folio                        # gzip compressed data
gzip -t page.folio                     # integrity check, no output when valid
gunzip -c page.folio                   # the JSON payload
gunzip -c page.folio | jq .            # the JSON payload, formatted by jq
```

`gunzip -c page.folio > page.json` extracts the payload for a diff or a bug report. Do not edit the
extracted JSON and re-compress it by hand: a writer that skips validation can store a page Folio
refuses to reopen.

## Version history

| Format | Version | Difference |
|---|---|---|
| `folio.page/1` | `1` | Points only; every stroke renders in the default `#1b1725` ink. |
| `folio.page/2` | `2` | Adds a validated `color` to each stroke. |
| `folio.page/3` | `3` | Adds editable sticky notes. |
| `folio.page/4` | `4` | Adds a stroke brush and retains optional sticky notes. |

The reader accepts all four pairs and normalizes version 1 to version 2 in memory.
Adding a note requires at least v3. A pencil or highlighter stroke upgrades the page to v4.
Removing strokes or notes never downgrades the header. The optional v4 stroke field `brush`
is `pencil` (width 0.6 + 1.8 × pressure) or `highlighter` (width 18 page pixels, opacity
0.35 applied once to the whole stroke). Omission means pen. The eraser edits existing strokes.

## Top level

| Field | Type | Meaning |
|---|---|---|
| `format` | string | One of the four formats above. |
| `version` | integer | Must match the format suffix. Unknown values are refused. |
| `width` | number | Page width in CSS pixels at 100% zoom. Positive and finite. |
| `height` | number | Page height in CSS pixels at 100% zoom. Positive and finite. |
| `strokes` | array | Strokes in drawing order. May be empty. |
| `notes` | array | Sticky notes since version 3. Omitted if empty. |

## Strokes and points

A stroke is `{ "points": [...], "color": "#RRGGBB" }`: an ordered set of samples, split on pen-up,
with its ink colour. A version 1 stroke without `color` reads as `#1b1725`. The colour must be
exactly `#` followed by six ASCII hexadecimal digits; another CSS colour syntax is refused. A point
has:

| Field | Type | Meaning |
|---|---|---|
| `x` | number | Horizontal position in CSS pixels, origin at the page's top-left, y down. |
| `y` | number | Vertical position in CSS pixels, origin at the page's top-left, y down. |
| `pressure` | number | Normalized pressure in `[0, 1]`. Devices without pressure report `0.5`. |
| `tilt_x` | number | Tilt in degrees from the vertical. `0` when the device reports none. |
| `tilt_y` | number | Tilt in degrees from the vertical. `0` when the device reports none. |
| `time_us` | integer | Sample time in whole microseconds. Between 0 and 2^53 - 1, so a JavaScript reader keeps it exact. Non-decreasing across the whole page, including between two strokes. |

Coordinates are not scaled, snapped or rounded on save or load: 100% zoom means one CSS pixel in the
file is one CSS pixel on screen. `time_us` uses the device clock, so its origin is arbitrary; only the
differences between samples are meaningful. Two consecutive strokes may share a timestamp, but a page
whose timestamps go backwards is refused: the stroke order and each sample order must survive a reload.

## Complete example

`gunzip -c page.folio` prints:

```json
{
  "format": "folio.page/2",
  "version": 2,
  "width": 1280.0,
  "height": 900.0,
  "strokes": [
    {
      "points": [
        { "x": 10.5, "y": 20.25, "pressure": 0.31, "tilt_x": 12.5, "tilt_y": -3.25, "time_us": 1700000000123 },
        { "x": 14.75, "y": 24.0, "pressure": 0.62, "tilt_x": 11.0, "tilt_y": -2.5, "time_us": 1700000000888 }
      ],
      "color": "#1b1725"
    },
    {
      "points": [
        { "x": 200.0, "y": 120.0, "pressure": 0.5, "tilt_x": 0.0, "tilt_y": 0.0, "time_us": 1700000004000 }
      ],
      "color": "#e11d48"
    }
  ]
}
```

The file itself starts with the gzip magic bytes, not with `{`. Its size depends on the content and on
the compressor version, so a byte-for-byte comparison is only meaningful between files written by the
same build.

## Reader rules

A reader MUST:

1. refuse a file that is not a valid gzip stream, before attempting to read JSON;
2. decompress the payload, then parse the header first and refuse an unsupported `format` or `version`
   with a clear error. Accepted pairs are listed in Version history;
3. refuse malformed JSON, a missing required field, a non-finite coordinate, a pressure outside
   `[0, 1]`, a stroke colour that is not `#RRGGBB`, or a `time_us` that decreases anywhere in the
   page, including between two strokes;
4. give a version 1 stroke without a colour the default `#1b1725` ink, and write version 2
   or later when the page is saved;
5. ignore fields it does not know, so an additive field does not break older readers;
6. never overwrite a file it could not read.

A refused file is left untouched. Folio does not repair, migrate or partially load it.

## Evolution rules

- **Additive, optional field, meaning unchanged:** stays in the current version. Older readers
  ignore it, and a page that loses the field when rewritten must render identically without it.
- **Additive field that changes rendering:** bumps `version` and `format` to the next pair, as the
  stroke colour moved version 1 to version 2.
- **Changed meaning, unit, coordinate system, required field, or removed field:** bumps `version` and
  `format` to the next pair. There is no in-place migration inside a version.
- **New version:** readers refuse it by version number, even when the body happens to parse. Writers
  only write the version their code implements.
- The number in `format` and the integer `version` always move together, so a human can see at a glance
  which contract the file follows.
- **The gzip envelope is stable.** It carries exactly one JSON document; it does not encode a page
  count, a layer list or an offset table. A later multi-page document can keep the same envelope and
  change the JSON root, with a new `format` and `version`, so existing `.folio` files stay readable by
  the build that wrote them.

---

## Screen annotation session, version 1

Screen annotations use a separate, plain JSON document. There is no gzip envelope: an exported
session is meant to be read, diffed and parsed without Folio. The Rust core owns the shape in
`crates/folio-core/src/annotations.rs`; this section is the contract.

An annotation export is a pair of sibling files: a transparent PNG and a JSON session whose name is
the PNG path with a `.json` extension. The PNG carries the pixels; the JSON carries the canvas
geometry and the strokes. The PNG has no background fill, so its alpha channel is zero outside the
ink. The JSON does not embed the PNG or the content of the windows below the overlay.

### Top level

| Field | Type | Meaning |
|---|---|---|
| `format` | string | `folio.annotations/1`. |
| `version` | integer | `1`. Unknown values are refused. |
| `width` | number | Overlay width in CSS pixels at 100% zoom. Positive and finite. |
| `height` | number | Overlay height in CSS pixels at 100% zoom. Positive and finite. |
| `strokes` | array | Strokes in drawing order. May be empty. |

A stroke has the same shape as a page stroke: `{ "points": [...], "color": "#RRGGBB" }`. Points use
the same `x`, `y`, `pressure`, `tilt_x`, `tilt_y` and `time_us` fields and constraints as the page
format, including non-decreasing timestamps across the whole session. Coordinates are relative to
the overlay's top-left corner and are not scaled or rounded on export. The colour must be exactly
`#` followed by six ASCII hexadecimal digits. A stroke without a colour reads as `#1b1725`, the
same compatibility default as a version 1 page stroke.

The JSON `format` and `version` pair is independent from `folio.page/2`. A reader must not treat an
annotation session as a page, and the writer must not wrap it in the page gzip envelope.

### Complete example

```json
{
  "format": "folio.annotations/1",
  "version": 1,
  "width": 1920.0,
  "height": 1080.0,
  "strokes": [
    {
      "points": [
        { "x": 10.5, "y": 20.25, "pressure": 0.5, "tilt_x": 0.0, "tilt_y": 0.0, "time_us": 1700000000123 },
        { "x": 14.75, "y": 24.0, "pressure": 0.5, "tilt_x": 0.0, "tilt_y": 0.0, "time_us": 1700000000888 }
      ],
      "color": "#dc2626"
    }
  ]
}
```

### Reader rules

A reader MUST:

1. parse the plain JSON document and check `format` and `version` before the body;
2. refuse an unsupported format or version, malformed JSON, a missing required field, non-finite or
   non-positive dimensions, a non-finite coordinate, a pressure outside `[0, 1]`, an invalid
   `#RRGGBB` colour, or a `time_us` that decreases anywhere in the session;
3. ignore fields it does not know, so an additive field does not break older readers;
4. never overwrite a session it could not read.

The session is a record of the annotation layer. It is not a screenshot, not a page, and not proof
that an annotation was visible in a recording.
