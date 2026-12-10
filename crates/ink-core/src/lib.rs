//! UI-agnostic core for Inkstone: points, strokes, bounds and serialization.
//!
//! The canvas frontend owns rendering and input. This crate owns the document
//! model so that the format, hit-testing and exports stay stable across shells.

use serde::{Deserialize, Serialize};

/// A single sample from a stylus or pointer.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct Point {
    pub x: f32,
    pub y: f32,
    /// Normalized pressure in `[0, 1]`. Devices that do not report pressure
    /// should pass `0.5`.
    pub pressure: f32,
}

impl Point {
    pub fn new(x: f32, y: f32, pressure: f32) -> Self {
        Self {
            x,
            y,
            pressure: pressure.clamp(0.0, 1.0),
        }
    }
}

/// An ordered set of points, optionally split into a new stroke on pen-up.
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
    fn stroke_round_trips_through_json() {
        let stroke = Stroke::new(vec![Point::new(0.5, 0.25, 0.75)]);
        let json = serde_json::to_string(&stroke).expect("serialize");
        let decoded: Stroke = serde_json::from_str(&json).expect("deserialize");
        assert_eq!(stroke, decoded);
    }
}
