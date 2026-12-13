//! UI-agnostic core for Folio: page model, bounds and versioned serialization.
//!
//! The canvas owns rendering and input. This crate owns the document model so
//! the page format, hit-testing and exports stay stable across shells. It has no
//! Tauri, React or filesystem dependency.

use serde::{Deserialize, Serialize};

/// Value of [`Page::format`] for every page this build writes.
pub const PAGE_FORMAT: &str = "folio.page/1";

/// The only page version this build reads and writes.
pub const PAGE_VERSION: u32 = 1;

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

/// An ordered set of points, split on pen-up.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct Stroke {
    pub points: Vec<Point>,
}

impl Stroke {
    pub fn new(points: Vec<Point>) -> Self {
        Self { points }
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

/// One page, as stored in a single `.folio.json` file.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Page {
    /// Always `folio.page/1` for this version; see `docs/format.md`.
    pub format: String,
    /// Integer format version; unknown values are refused, never guessed.
    pub version: u32,
    /// Page width in CSS pixels at 100% zoom.
    pub width: f32,
    /// Page height in CSS pixels at 100% zoom.
    pub height: f32,
    /// Strokes in drawing order.
    pub strokes: Vec<Stroke>,
}

impl Page {
    pub fn new(width: f32, height: f32) -> Self {
        Self {
            format: PAGE_FORMAT.to_owned(),
            version: PAGE_VERSION,
            width,
            height,
            strokes: Vec::new(),
        }
    }

    /// Parse a page file, refusing an unknown format or version with a clear error.
    ///
    /// The header is read first so a future file is reported as unsupported even
    /// when its body no longer matches this version's shape.
    pub fn from_json(json: &str) -> Result<Self, PageError> {
        #[derive(Deserialize)]
        struct Header {
            format: String,
            version: u32,
        }

        let header: Header = serde_json::from_str(json)?;
        if header.format != PAGE_FORMAT {
            return Err(PageError::UnsupportedFormat(header.format));
        }
        if header.version != PAGE_VERSION {
            return Err(PageError::UnsupportedVersion(header.version));
        }

        let page: Self = serde_json::from_str(json)?;
        page.validate()?;
        Ok(page)
    }

    /// Serialize to readable, stable JSON. Values round-trip exactly.
    pub fn to_json(&self) -> Result<String, PageError> {
        self.validate()?;
        Ok(serde_json::to_string_pretty(self)?)
    }

    fn validate(&self) -> Result<(), PageError> {
        if self.format != PAGE_FORMAT {
            return Err(PageError::UnsupportedFormat(self.format.clone()));
        }
        if self.version != PAGE_VERSION {
            return Err(PageError::UnsupportedVersion(self.version));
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

        for point in self.strokes.iter().flat_map(|stroke| &stroke.points) {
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
        }

        Ok(())
    }
}

/// Why a page file was refused.
#[derive(Debug)]
pub enum PageError {
    Malformed(serde_json::Error),
    UnsupportedFormat(String),
    UnsupportedVersion(u32),
    Invalid(String),
}

impl std::fmt::Display for PageError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Self::Malformed(error) => write!(f, "malformed page file: {error}"),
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
            _ => None,
        }
    }
}

impl From<serde_json::Error> for PageError {
    fn from(error: serde_json::Error) -> Self {
        Self::Malformed(error)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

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
        assert!(json.contains("\"format\": \"folio.page/1\""));
        assert!(json.contains("\"version\": 1"));
        assert_eq!(Page::from_json(&json).expect("deserialize"), page);
    }

    #[test]
    fn unknown_version_is_refused_before_the_body() {
        // The body is not a valid version 1 page: only a header-first reader can
        // report the version instead of a parse error.
        let json =
            r#"{"format":"folio.page/1","version":2,"width":1280.0,"height":900.0,"layers":[]}"#;
        assert!(matches!(
            Page::from_json(json),
            Err(PageError::UnsupportedVersion(2))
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
}
