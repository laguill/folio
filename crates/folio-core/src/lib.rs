//! UI-agnostic core for Folio: page model, bounds and versioned serialization.
//!
//! The canvas owns rendering and input. This crate owns the document model so
//! the page format, hit-testing and exports stay stable across shells. It has no
//! Tauri, React or filesystem dependency: a `.folio` file is encoded and decoded
//! in memory.
//!
//! A page file is a gzip stream whose payload is one UTF-8 JSON document. The
//! JSON payload keeps the `format` and `version` fields, so a reader can still
//! refuse a future version before parsing the body. Version 2 adds a colour to
//! each stroke; version 1 pages stay readable with the original dark ink.

use std::io::{Read, Write};

use flate2::Compression;
use flate2::read::GzDecoder;
use flate2::write::GzEncoder;
use serde::{Deserialize, Serialize};

mod annotations;
mod render;

pub use annotations::{ANNOTATION_FORMAT, ANNOTATION_VERSION, AnnotationError, AnnotationSession};
pub use render::{Stats, render_svg, stats};

/// Value of [`Page::format`] for every page this build writes.
pub const PAGE_FORMAT: &str = "folio.page/2";

/// The page version this build writes.
pub const PAGE_VERSION: u32 = 2;

/// Format of pages written before stroke colours existed.
pub const LEGACY_PAGE_FORMAT: &str = "folio.page/1";

/// Version of pages written before stroke colours existed.
pub const LEGACY_PAGE_VERSION: u32 = 1;

/// Default stroke colour, and the colour given to a version 1 stroke.
pub const DEFAULT_INK: &str = "#1b1725";

/// Largest timestamp a JavaScript reader can hold exactly, 2^53 - 1.
pub const MAX_TIME_US: i64 = 9_007_199_254_740_991;

/// A single sample from a stylus or pointer.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct Point {
    /// X in CSS pixels at 100% zoom, origin at the page's top-left corner.
    pub x: f32,
    /// Y in CSS pixels at 100% zoom, origin at the page's top-left corner.
    pub y: f32,
    /// Normalized pressure in `[0, 1]`; devices without pressure report `0.5`.
    pub pressure: f32,
    /// Tilt from the vertical, in degrees; `0` when the device reports none.
    pub tilt_x: f32,
    /// Tilt from the vertical, in degrees; `0` when the device reports none.
    pub tilt_y: f32,
    /// Sample time on the device clock, in whole microseconds.
    pub time_us: i64,
}

impl Point {
    /// A point with no tilt and no timestamp; set the fields for a real sample.
    pub fn new(x: f32, y: f32, pressure: f32) -> Self {
        Self {
            x,
            y,
            pressure: pressure.clamp(0.0, 1.0),
            tilt_x: 0.0,
            tilt_y: 0.0,
            time_us: 0,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Brush {
    Highlighter,
    Pencil,
}

/// An ordered set of points, split on pen-up, with its ink colour.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Stroke {
    pub points: Vec<Point>,
    /// Six-digit `#RRGGBB` ink colour. Version 1 files omit it and get
    /// [`DEFAULT_INK`] when read.
    #[serde(default = "default_ink")]
    pub color: String,
    /// Omitted for ordinary pen ink, including all v1 to v3 strokes.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub brush: Option<Brush>,
}

fn default_ink() -> String {
    DEFAULT_INK.to_owned()
}

impl Default for Stroke {
    fn default() -> Self {
        Self {
            points: Vec::new(),
            color: default_ink(),
            brush: None,
        }
    }
}

impl Stroke {
    pub fn new(points: Vec<Point>) -> Self {
        Self {
            points,
            color: default_ink(),
            brush: None,
        }
    }

    /// A stroke with an explicit colour. The caller validates it before save;
    /// `Page::to_json` and `Page::to_bytes` reject an invalid value.
    pub fn with_color(points: Vec<Point>, color: impl Into<String>) -> Self {
        Self {
            points,
            color: color.into(),
            brush: None,
        }
    }

    pub fn is_empty(&self) -> bool {
        self.points.is_empty()
    }

    /// Axis-aligned bounds, or `None` for an empty stroke.
    pub fn bounds(&self) -> Option<Bounds> {
        let first = self.points.first()?;
        let mut bounds = Bounds {
            min_x: first.x,
            min_y: first.y,
            max_x: first.x,
            max_y: first.y,
        };

        for point in &self.points[1..] {
            bounds.min_x = bounds.min_x.min(point.x);
            bounds.min_y = bounds.min_y.min(point.y);
            bounds.max_x = bounds.max_x.max(point.x);
            bounds.max_y = bounds.max_y.max(point.y);
        }

        Some(bounds)
    }
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Bounds {
    pub min_x: f32,
    pub min_y: f32,
    pub max_x: f32,
    pub max_y: f32,
}

impl Bounds {
    pub fn width(&self) -> f32 {
        self.max_x - self.min_x
    }

    pub fn height(&self) -> f32 {
        self.max_y - self.min_y
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct StickyNote {
    pub id: String,
    pub x: f32,
    pub y: f32,
    pub text: String,
    pub color: String,
}

/// One page, as stored in a single `.folio` file.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Page {
    /// See `docs/format.md` for the supported page headers.
    pub format: String,
    /// Integer format version; unknown values are refused, never guessed.
    pub version: u32,
    /// Page width in CSS pixels at 100% zoom.
    pub width: f32,
    /// Page height in CSS pixels at 100% zoom.
    pub height: f32,
    /// Strokes in drawing order.
    pub strokes: Vec<Stroke>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub notes: Vec<StickyNote>,
}

impl Page {
    pub fn new(width: f32, height: f32) -> Self {
        Self {
            format: PAGE_FORMAT.to_owned(),
            version: PAGE_VERSION,
            width,
            height,
            strokes: Vec::new(),
            notes: Vec::new(),
        }
    }

    /// Parse a page JSON payload, refusing an unknown format or version with a
    /// clear error.
    ///
    /// The header is read first so a future file is reported as unsupported even
    /// when its body no longer matches this version's shape.
    pub fn from_json(json: &str) -> Result<Self, PageError> {
        Self::from_json_slice(json.as_bytes())
    }

    /// Parse a `.folio` file: check the gzip magic, decompress the payload, then
    /// parse it. A file that is not valid gzip or whose payload is not readable
    /// JSON is refused.
    ///
    /// `to_json` and `from_json` stay public so the decompressed payload can be
    /// inspected without this envelope, but production readers should call this
    /// function and get the gzip check for free.
    pub fn from_bytes(bytes: &[u8]) -> Result<Self, PageError> {
        if !bytes.starts_with(&[0x1f, 0x8b]) {
            return Err(PageError::NotGzip);
        }

        let mut decoder = GzDecoder::new(bytes);
        let mut payload = Vec::new();
        decoder
            .read_to_end(&mut payload)
            .map_err(|_| PageError::NotGzip)?;
        Self::from_json_slice(&payload)
    }

    fn from_json_slice(json: &[u8]) -> Result<Self, PageError> {
        #[derive(Deserialize)]
        struct Header {
            format: String,
            version: u32,
        }

        #[derive(Deserialize)]
        struct Body {
            width: f32,
            height: f32,
            strokes: Vec<Stroke>,
            #[serde(default)]
            notes: Vec<StickyNote>,
        }

        let header: Header = serde_json::from_slice(json)?;
        let supported = matches!(
            (header.format.as_str(), header.version),
            (PAGE_FORMAT, PAGE_VERSION)
                | (LEGACY_PAGE_FORMAT, LEGACY_PAGE_VERSION)
                | ("folio.page/3", 3)
                | ("folio.page/4", 4)
        );
        if !supported {
            if header.version != PAGE_VERSION && header.version != LEGACY_PAGE_VERSION {
                return Err(PageError::UnsupportedVersion(header.version));
            }
            return Err(PageError::UnsupportedFormat(header.format));
        }

        let body: Body = serde_json::from_slice(json)?;
        let annotated = header.version >= 3;
        let page = Self {
            format: if annotated {
                header.format
            } else {
                PAGE_FORMAT.to_owned()
            },
            version: header.version.max(PAGE_VERSION),
            width: body.width,
            height: body.height,
            strokes: body.strokes,
            notes: body.notes,
        };
        page.validate()?;
        Ok(page)
    }

    /// Serialize the JSON payload to readable, stable JSON. Values round-trip
    /// exactly. Kept public so a page can be inspected without the gzip layer.
    pub fn to_json(&self) -> Result<String, PageError> {
        self.validate()?;
        Ok(serde_json::to_string_pretty(self)?)
    }

    /// Encode a page as a `.folio` file: a gzip stream containing the JSON
    /// payload. The output is deterministic for a given page.
    pub fn to_bytes(&self) -> Result<Vec<u8>, PageError> {
        let json = self.to_json()?;
        let mut encoder = GzEncoder::new(Vec::new(), Compression::default());
        encoder.write_all(json.as_bytes())?;
        Ok(encoder.finish()?)
    }

    fn validate(&self) -> Result<(), PageError> {
        let styled = self.format == "folio.page/4" && self.version == 4;
        let annotated = styled || (self.format == "folio.page/3" && self.version == 3);
        if !annotated && self.format != PAGE_FORMAT {
            return Err(PageError::UnsupportedFormat(self.format.clone()));
        }
        if !annotated && self.version != PAGE_VERSION {
            return Err(PageError::UnsupportedVersion(self.version));
        }
        let mut ids = std::collections::HashSet::new();
        for note in &self.notes {
            if !annotated
                || note.id.is_empty()
                || !ids.insert(&note.id)
                || !note.x.is_finite()
                || !note.y.is_finite()
                || note.x < 0.0
                || note.y < 0.0
                || !is_hex_color(&note.color)
            {
                return Err(PageError::Invalid("invalid sticky note".to_owned()));
            }
        }
        if !(self.width.is_finite()
            && self.height.is_finite()
            && self.width > 0.0
            && self.height > 0.0)
        {
            return Err(PageError::Invalid(
                "page dimensions must be finite and positive".to_owned(),
            ));
        }

        let mut previous_time: Option<i64> = None;
        for stroke in &self.strokes {
            if stroke.brush.is_some() && !styled {
                return Err(PageError::Invalid(
                    "brush requires page version 4".to_owned(),
                ));
            }
            if !is_hex_color(&stroke.color) {
                return Err(PageError::Invalid(
                    "stroke color must be a #RRGGBB value".to_owned(),
                ));
            }
            for point in &stroke.points {
                if !point.x.is_finite() || !point.y.is_finite() {
                    return Err(PageError::Invalid("coordinates must be finite".to_owned()));
                }
                if !point.pressure.is_finite() || !(0.0..=1.0).contains(&point.pressure) {
                    return Err(PageError::Invalid(
                        "pressure must be within [0, 1]".to_owned(),
                    ));
                }
                if !point.tilt_x.is_finite() || !point.tilt_y.is_finite() {
                    return Err(PageError::Invalid("tilt must be finite".to_owned()));
                }
                if point.time_us < 0 || point.time_us > MAX_TIME_US {
                    return Err(PageError::Invalid(
                        "time_us must be within 0..=2^53-1 to stay exact in JavaScript".to_owned(),
                    ));
                }
                if let Some(previous) = previous_time {
                    if point.time_us < previous {
                        return Err(PageError::Invalid(
                            "time_us must be non-decreasing across the page".to_owned(),
                        ));
                    }
                }
                previous_time = Some(point.time_us);
            }
        }

        Ok(())
    }
}

/// True for exactly `#` followed by six ASCII hexadecimal digits.
pub(crate) fn is_hex_color(color: &str) -> bool {
    color.len() == 7
        && color.starts_with('#')
        && color.as_bytes()[1..]
            .iter()
            .all(|byte| byte.is_ascii_hexdigit())
}

/// Why a page file was refused.
#[derive(Debug)]
pub enum PageError {
    Malformed(serde_json::Error),
    NotGzip,
    Io(std::io::Error),
    UnsupportedFormat(String),
    UnsupportedVersion(u32),
    Invalid(String),
}

impl std::fmt::Display for PageError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Self::Malformed(error) => write!(f, "malformed page file: {error}"),
            Self::NotGzip => write!(f, "not a gzip-compressed page file"),
            Self::Io(error) => write!(f, "could not encode the page file: {error}"),
            Self::UnsupportedFormat(format) => write!(f, "unsupported page format: {format}"),
            Self::UnsupportedVersion(version) => write!(f, "unsupported page version: {version}"),
            Self::Invalid(reason) => write!(f, "invalid page: {reason}"),
        }
    }
}

impl std::error::Error for PageError {
    fn source(&self) -> Option<&(dyn std::error::Error + 'static)> {
        match self {
            Self::Malformed(error) => Some(error),
            Self::Io(error) => Some(error),
            _ => None,
        }
    }
}

impl From<serde_json::Error> for PageError {
    fn from(error: serde_json::Error) -> Self {
        Self::Malformed(error)
    }
}

impl From<std::io::Error> for PageError {
    fn from(error: std::io::Error) -> Self {
        Self::Io(error)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn point(x: f32, y: f32, time_us: i64) -> Point {
        Point {
            time_us,
            ..Point::new(x, y, 0.5)
        }
    }

    fn gzip(payload: &[u8]) -> Vec<u8> {
        let mut encoder = GzEncoder::new(Vec::new(), Compression::default());
        encoder.write_all(payload).expect("write payload");
        encoder.finish().expect("finish gzip stream")
    }

    #[test]
    fn pressure_is_clamped() {
        assert_eq!(Point::new(0.0, 0.0, -1.0).pressure, 0.0);
        assert_eq!(Point::new(0.0, 0.0, 2.0).pressure, 1.0);
    }

    #[test]
    fn empty_stroke_has_no_bounds() {
        assert_eq!(Stroke::default().bounds(), None);
    }

    #[test]
    fn bounds_cover_every_point() {
        let stroke = Stroke::new(vec![
            Point::new(1.0, 2.0, 0.5),
            Point::new(-3.0, 4.0, 0.5),
            Point::new(2.0, -1.0, 0.5),
        ]);

        let bounds = stroke.bounds().expect("bounds");
        assert_eq!(bounds.min_x, -3.0);
        assert_eq!(bounds.min_y, -1.0);
        assert_eq!(bounds.max_x, 2.0);
        assert_eq!(bounds.max_y, 4.0);
        assert_eq!(bounds.width(), 5.0);
        assert_eq!(bounds.height(), 5.0);
    }

    #[test]
    fn page_round_trips_without_loss() {
        let mut page = Page::new(1280.0, 900.0);
        page.strokes.push(Stroke::new(vec![
            Point {
                tilt_x: 12.5,
                tilt_y: -3.25,
                time_us: 1_700_000_000_123,
                ..Point::new(10.5, 20.25, 0.312_345_67)
            },
            Point {
                tilt_x: -45.0,
                tilt_y: 1.75,
                time_us: 1_700_000_000_456,
                ..Point::new(-7.125, 3.5, 1.0)
            },
        ]));

        let json = page.to_json().expect("serialize");
        assert!(json.contains("\"format\": \"folio.page/2\""));
        assert!(json.contains("\"version\": 2"));
        assert!(json.contains("\"color\": \"#1b1725\""));
        assert_eq!(Page::from_json(&json).expect("deserialize"), page);
    }

    #[test]
    fn annotated_page_preserves_notes_and_rejects_duplicate_ids() {
        let mut page = Page::from_json(r##"{"format":"folio.page/3","version":3,"width":500,"height":600,"strokes":[],"notes":[{"id":"a","x":20,"y":30,"text":"Idée\nx²","color":"#fff1a8"}]}"##).unwrap();
        assert_eq!(page.notes[0].text, "Idée\nx²");
        assert_eq!(Page::from_bytes(&page.to_bytes().unwrap()).unwrap(), page);
        page.notes.push(page.notes[0].clone());
        assert!(page.to_bytes().is_err());
    }

    #[test]
    fn page_round_trips_through_the_gzip_envelope() {
        let mut page = Page::new(1280.0, 900.0);
        page.strokes.push(Stroke::new(vec![point(10.5, 20.25, 1)]));

        let bytes = page.to_bytes().expect("encode");
        assert_eq!(&bytes[..2], [0x1f, 0x8b], "gzip magic");
        assert_eq!(Page::from_bytes(&bytes).expect("decode"), page);
        assert_eq!(bytes, page.to_bytes().expect("encode"), "deterministic");
    }

    #[test]
    fn version_one_pages_open_with_the_default_ink() {
        let json = r##"{
            "format": "folio.page/1",
            "version": 1,
            "width": 1280.0,
            "height": 900.0,
            "strokes": [{
                "points": [
                    { "x": 1.0, "y": 2.0, "pressure": 0.5, "tilt_x": 0.0, "tilt_y": 0.0, "time_us": 1 }
                ]
            }]
        }"##;

        let page = Page::from_json(json).expect("version 1 stays readable");
        assert_eq!(page.format, PAGE_FORMAT);
        assert_eq!(page.version, PAGE_VERSION);
        assert_eq!(page.strokes[0].color, DEFAULT_INK);

        let written = page.to_json().expect("rewrite as version 2");
        assert!(written.contains("\"format\": \"folio.page/2\""));
        assert_eq!(Page::from_json(&written).expect("read v2"), page);
    }

    #[test]
    fn stroke_colors_round_trip_independently() {
        let mut page = Page::new(100.0, 100.0);
        page.strokes
            .push(Stroke::with_color(vec![point(1.0, 2.0, 1)], "#e11d48"));
        page.strokes
            .push(Stroke::with_color(vec![point(3.0, 4.0, 2)], "#2563eb"));

        let bytes = page.to_bytes().expect("encode");
        let reloaded = Page::from_bytes(&bytes).expect("decode");

        assert_eq!(reloaded, page);
        assert_eq!(reloaded.strokes[0].color, "#e11d48");
        assert_eq!(reloaded.strokes[1].color, "#2563eb");
    }

    #[test]
    fn invalid_stroke_colors_are_refused() {
        for color in ["red", "#12345", "#1234567", "#gggggg", ""] {
            let mut page = Page::new(10.0, 10.0);
            page.strokes
                .push(Stroke::with_color(vec![point(0.0, 0.0, 0)], color));

            assert!(
                matches!(page.to_json(), Err(PageError::Invalid(_))),
                "accepted {color:?}"
            );
        }
    }

    #[test]
    fn two_stroke_page_keeps_stroke_order() {
        let mut page = Page::new(1280.0, 900.0);
        page.strokes.push(Stroke::new(vec![point(1.0, 2.0, 10)]));
        page.strokes.push(Stroke::new(vec![point(3.0, 4.0, 20)]));

        let bytes = page.to_bytes().expect("encode");
        let reloaded = Page::from_bytes(&bytes).expect("decode");

        assert_eq!(reloaded, page);
        assert_eq!(reloaded.strokes.len(), 2);
        assert_eq!(reloaded.strokes[0].points[0].x, 1.0);
        assert_eq!(reloaded.strokes[1].points[0].x, 3.0);
    }

    #[test]
    fn empty_page_round_trips_through_the_envelope() {
        let page = Page::new(1280.0, 900.0);

        let bytes = page.to_bytes().expect("encode");
        let reloaded = Page::from_bytes(&bytes).expect("decode");

        assert_eq!(reloaded, page);
        assert_eq!(reloaded.width, 1280.0);
        assert_eq!(reloaded.height, 900.0);
        assert!(reloaded.strokes.is_empty());
    }

    #[test]
    fn unknown_fields_are_ignored_on_read() {
        let json = r##"{
            "format": "folio.page/2",
            "version": 2,
            "width": 10.0,
            "height": 10.0,
            "title": "a field from a later build",
            "strokes": [{
                "points": [{
                    "x": 0.0, "y": 0.0, "pressure": 0.5,
                    "tilt_x": 0.0, "tilt_y": 0.0, "time_us": 0,
                    "azimuth": 12.0
                }],
                "color": "#000000",
                "future_style": "marker"
            }]
        }"##;

        let page = Page::from_json(json).expect("unknown fields are ignored");
        assert_eq!(page.strokes.len(), 1);
        assert_eq!(page.strokes[0].points.len(), 1);
        assert_eq!(page.strokes[0].color, "#000000");
    }

    #[test]
    fn decreasing_timestamps_inside_a_stroke_are_refused() {
        let mut page = Page::new(10.0, 10.0);
        page.strokes
            .push(Stroke::new(vec![point(0.0, 0.0, 20), point(1.0, 1.0, 19)]));

        assert!(matches!(page.to_json(), Err(PageError::Invalid(_))));
    }

    #[test]
    fn decreasing_timestamps_across_strokes_are_refused() {
        let mut page = Page::new(10.0, 10.0);
        page.strokes.push(Stroke::new(vec![point(0.0, 0.0, 20)]));
        page.strokes.push(Stroke::new(vec![point(1.0, 1.0, 19)]));

        assert!(matches!(page.to_json(), Err(PageError::Invalid(_))));
        assert!(matches!(page.to_bytes(), Err(PageError::Invalid(_))));
    }

    #[test]
    fn non_gzip_file_is_refused() {
        assert!(matches!(Page::from_bytes(b""), Err(PageError::NotGzip)));
        assert!(matches!(
            Page::from_bytes(br#"{"format":"folio.page/1","version":1}"#),
            Err(PageError::NotGzip)
        ));
    }

    #[test]
    fn corrupt_gzip_file_is_refused() {
        let mut bytes = Page::new(10.0, 10.0).to_bytes().expect("encode");
        bytes.truncate(bytes.len() / 2);

        assert!(matches!(Page::from_bytes(&bytes), Err(PageError::NotGzip)));
    }

    #[test]
    fn gzip_payload_without_readable_json_is_refused() {
        let bytes = gzip(b"{\"format\": \"folio.page/1\"");

        assert!(matches!(
            Page::from_bytes(&bytes),
            Err(PageError::Malformed(_))
        ));
    }

    #[test]
    fn styled_ink_round_trips_and_requires_v4() {
        let mut page = Page::new(500.0, 400.0);
        for brush in [Brush::Pencil, Brush::Highlighter] {
            let mut stroke = Stroke::new(vec![point(2.0, 3.0, 0), point(5.0, 6.0, 0)]);
            stroke.brush = Some(brush);
            page.strokes.push(stroke);
        }
        assert!(page.to_bytes().is_err());
        page.version = 4;
        page.format = "folio.page/4".into();
        let restored = Page::from_bytes(&page.to_bytes().unwrap()).unwrap();
        assert_eq!(page, restored);
        assert!(render::render_svg(&page).contains("stroke-opacity=\"0.35\""));
    }

    #[test]
    fn unknown_version_is_refused_before_the_body() {
        // The body is not a valid version 5 page: only a header-first reader can
        // report the version instead of a parse error.
        let json =
            r#"{"format":"folio.page/5","version":5,"width":1280.0,"height":900.0,"layers":[]}"#;
        assert!(matches!(
            Page::from_json(json),
            Err(PageError::UnsupportedVersion(5))
        ));
    }

    #[test]
    fn unknown_format_is_refused() {
        let json =
            r#"{"format":"other.page/1","version":1,"width":10.0,"height":10.0,"strokes":[]}"#;
        assert!(matches!(
            Page::from_json(json),
            Err(PageError::UnsupportedFormat(_))
        ));
    }

    #[test]
    fn malformed_file_is_refused() {
        assert!(matches!(
            Page::from_json("{\"format\": \"folio.page/1\""),
            Err(PageError::Malformed(_))
        ));
        assert!(matches!(
            Page::from_json("null"),
            Err(PageError::Malformed(_))
        ));
        assert!(matches!(
            Page::from_json(r#"{"format":"folio.page/1","version":1}"#),
            Err(PageError::Malformed(_))
        ));
    }

    #[test]
    fn out_of_range_pressure_is_refused() {
        let json = r#"{"format":"folio.page/1","version":1,"width":10.0,"height":10.0,"strokes":[{"points":[{"x":0.0,"y":0.0,"pressure":1.5,"tilt_x":0.0,"tilt_y":0.0,"time_us":0}]}]}"#;
        assert!(matches!(Page::from_json(json), Err(PageError::Invalid(_))));
    }

    #[test]
    fn time_beyond_the_javascript_safe_range_is_refused() {
        let json = r#"{"format":"folio.page/1","version":1,"width":10.0,"height":10.0,"strokes":[{"points":[{"x":0.0,"y":0.0,"pressure":0.5,"tilt_x":0.0,"tilt_y":0.0,"time_us":9007199254740993}]}]}"#;
        assert!(matches!(Page::from_json(json), Err(PageError::Invalid(_))));
    }

    #[test]
    fn a_future_version_is_reported_as_unsupported_before_the_format() {
        let json =
            r#"{"format":"folio.page/5","version":5,"width":10.0,"height":10.0,"strokes":[]}"#;
        assert!(matches!(
            Page::from_json(json),
            Err(PageError::UnsupportedVersion(5))
        ));
    }
}
