//! Versioned annotation sessions for the screen overlay.
//!
//! An annotation session is one plain UTF-8 JSON document. It is intentionally
//! not gzip-compressed: exports are small, human-inspectable, and meant to be
//! read without Folio. The canvas owns rendering and input; this module owns the
//! format contract only.

use serde::{Deserialize, Serialize};

use crate::{MAX_TIME_US, Stroke, is_hex_color};

/// Value of [`AnnotationSession::format`] for every session this build writes.
pub const ANNOTATION_FORMAT: &str = "folio.annotations/1";

/// The annotation session version this build writes.
pub const ANNOTATION_VERSION: u32 = 1;

/// One overlay session: the transparent canvas size and its strokes in drawing order.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct AnnotationSession {
    /// Always `folio.annotations/1` for this version; see `docs/format.md`.
    pub format: String,
    /// Integer format version; unknown values are refused, never guessed.
    pub version: u32,
    /// Overlay width in CSS pixels at 100% zoom.
    pub width: f32,
    /// Overlay height in CSS pixels at 100% zoom.
    pub height: f32,
    /// Strokes in drawing order.
    pub strokes: Vec<Stroke>,
}

impl AnnotationSession {
    pub fn new(width: f32, height: f32) -> Self {
        Self {
            format: ANNOTATION_FORMAT.to_owned(),
            version: ANNOTATION_VERSION,
            width,
            height,
            strokes: Vec::new(),
        }
    }

    /// Parse an annotation session, checking the header before the body so a
    /// future version is reported as unsupported even when its body differs.
    pub fn from_json(json: &str) -> Result<Self, AnnotationError> {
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
        }

        let header: Header = serde_json::from_str(json)?;
        if header.version != ANNOTATION_VERSION {
            return Err(AnnotationError::UnsupportedVersion(header.version));
        }
        if header.format != ANNOTATION_FORMAT {
            return Err(AnnotationError::UnsupportedFormat(header.format));
        }

        let body: Body = serde_json::from_str(json)?;
        let session = Self {
            format: ANNOTATION_FORMAT.to_owned(),
            version: ANNOTATION_VERSION,
            width: body.width,
            height: body.height,
            strokes: body.strokes,
        };
        session.validate()?;
        Ok(session)
    }

    /// Serialize to readable, stable JSON after validation.
    pub fn to_json(&self) -> Result<String, AnnotationError> {
        self.validate()?;
        Ok(serde_json::to_string_pretty(self)?)
    }

    fn validate(&self) -> Result<(), AnnotationError> {
        if self.format != ANNOTATION_FORMAT {
            return Err(AnnotationError::UnsupportedFormat(self.format.clone()));
        }
        if self.version != ANNOTATION_VERSION {
            return Err(AnnotationError::UnsupportedVersion(self.version));
        }
        if !(self.width.is_finite() && self.height.is_finite())
            || self.width <= 0.0
            || self.height <= 0.0
        {
            return Err(AnnotationError::Invalid(
                "annotation dimensions must be finite and positive".to_owned(),
            ));
        }

        let mut previous_time: Option<i64> = None;
        for stroke in &self.strokes {
            if !is_hex_color(&stroke.color) {
                return Err(AnnotationError::Invalid(
                    "stroke color must be a #RRGGBB value".to_owned(),
                ));
            }
            for point in &stroke.points {
                if !point.x.is_finite() || !point.y.is_finite() {
                    return Err(AnnotationError::Invalid(
                        "coordinates must be finite".to_owned(),
                    ));
                }
                if !point.pressure.is_finite() || !(0.0..=1.0).contains(&point.pressure) {
                    return Err(AnnotationError::Invalid(
                        "pressure must be within [0, 1]".to_owned(),
                    ));
                }
                if !point.tilt_x.is_finite() || !point.tilt_y.is_finite() {
                    return Err(AnnotationError::Invalid("tilt must be finite".to_owned()));
                }
                if point.time_us < 0 || point.time_us > MAX_TIME_US {
                    return Err(AnnotationError::Invalid(
                        "time_us must be within 0..=2^53-1 to stay exact in JavaScript".to_owned(),
                    ));
                }
                if let Some(previous) = previous_time {
                    if point.time_us < previous {
                        return Err(AnnotationError::Invalid(
                            "time_us must be non-decreasing across the session".to_owned(),
                        ));
                    }
                }
                previous_time = Some(point.time_us);
            }
        }
        Ok(())
    }
}

/// Why an annotation session was refused.
#[derive(Debug)]
pub enum AnnotationError {
    Malformed(serde_json::Error),
    UnsupportedFormat(String),
    UnsupportedVersion(u32),
    Invalid(String),
}

impl std::fmt::Display for AnnotationError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Self::Malformed(error) => write!(f, "malformed annotation session: {error}"),
            Self::UnsupportedFormat(format) => {
                write!(f, "unsupported annotation format: {format}")
            }
            Self::UnsupportedVersion(version) => {
                write!(f, "unsupported annotation version: {version}")
            }
            Self::Invalid(reason) => write!(f, "invalid annotation session: {reason}"),
        }
    }
}

impl std::error::Error for AnnotationError {
    fn source(&self) -> Option<&(dyn std::error::Error + 'static)> {
        match self {
            Self::Malformed(error) => Some(error),
            _ => None,
        }
    }
}

impl From<serde_json::Error> for AnnotationError {
    fn from(error: serde_json::Error) -> Self {
        Self::Malformed(error)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::Point;

    fn point(x: f32, y: f32, time_us: i64) -> Point {
        Point {
            time_us,
            ..Point::new(x, y, 0.5)
        }
    }

    #[test]
    fn session_round_trips_without_loss() {
        let mut session = AnnotationSession::new(1920.0, 1080.0);
        session.strokes.push(Stroke::with_color(
            vec![point(10.5, 20.25, 1), point(30.0, 40.5, 2)],
            "#e11d48",
        ));

        let json = session.to_json().expect("serialize");

        assert!(json.contains("\"format\": \"folio.annotations/1\""));
        assert!(json.contains("\"version\": 1"));
        assert_eq!(
            AnnotationSession::from_json(&json).expect("deserialize"),
            session
        );
    }

    #[test]
    fn unknown_fields_are_ignored() {
        let json = r##"{
            "format": "folio.annotations/1",
            "version": 1,
            "width": 100.0,
            "height": 80.0,
            "monitor": "primary",
            "strokes": [{
                "points": [{
                    "x": 1.0, "y": 2.0, "pressure": 0.5,
                    "tilt_x": 0.0, "tilt_y": 0.0, "time_us": 0,
                    "future": true
                }],
                "color": "#000000"
            }]
        }"##;

        let session = AnnotationSession::from_json(json).expect("unknown fields are ignored");
        assert_eq!(session.strokes.len(), 1);
        assert_eq!(session.strokes[0].color, "#000000");
    }

    #[test]
    fn unknown_version_is_refused_before_the_body() {
        let json = r#"{"format":"folio.annotations/2","version":2,"width":10.0,"height":10.0}"#;
        assert!(matches!(
            AnnotationSession::from_json(json),
            Err(AnnotationError::UnsupportedVersion(2))
        ));
    }

    #[test]
    fn unknown_format_is_refused() {
        let json =
            r#"{"format":"folio.page/2","version":1,"width":10.0,"height":10.0,"strokes":[]}"#;
        assert!(matches!(
            AnnotationSession::from_json(json),
            Err(AnnotationError::UnsupportedFormat(_))
        ));
    }

    #[test]
    fn malformed_session_is_refused() {
        assert!(matches!(
            AnnotationSession::from_json("{\"format\": \"folio.annotations/1\""),
            Err(AnnotationError::Malformed(_))
        ));
        assert!(matches!(
            AnnotationSession::from_json("null"),
            Err(AnnotationError::Malformed(_))
        ));
    }

    #[test]
    fn invalid_colors_are_refused() {
        for color in ["red", "#12345", "#1234567", "#gggggg", ""] {
            let mut session = AnnotationSession::new(10.0, 10.0);
            session
                .strokes
                .push(Stroke::with_color(vec![point(0.0, 0.0, 0)], color));

            assert!(
                matches!(session.to_json(), Err(AnnotationError::Invalid(_))),
                "accepted {color:?}"
            );
        }
    }

    #[test]
    fn invalid_dimensions_are_refused() {
        for (width, height) in [(0.0, 10.0), (10.0, -1.0), (f32::NAN, 10.0)] {
            let session = AnnotationSession::new(width, height);
            assert!(matches!(
                session.to_json(),
                Err(AnnotationError::Invalid(_))
            ));
        }
    }

    #[test]
    fn decreasing_timestamps_are_refused_across_strokes() {
        let mut session = AnnotationSession::new(10.0, 10.0);
        session.strokes.push(Stroke::new(vec![point(0.0, 0.0, 20)]));
        session.strokes.push(Stroke::new(vec![point(1.0, 1.0, 19)]));

        assert!(matches!(
            session.to_json(),
            Err(AnnotationError::Invalid(_))
        ));
    }

    #[test]
    fn empty_session_has_no_strokes() {
        let session = AnnotationSession::new(1920.0, 1080.0);
        let json = session.to_json().expect("serialize");
        let reloaded = AnnotationSession::from_json(&json).expect("deserialize");

        assert_eq!(reloaded, session);
        assert!(reloaded.strokes.is_empty());
    }
}
