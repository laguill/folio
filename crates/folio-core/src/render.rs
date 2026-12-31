//! Deterministic SVG rendering and page statistics.
//!
//! Both functions are pure: they take a [`Page`] and return data, with no disk,
//! clock or randomness. They exist so an agent can see a stroke and measure a
//! cadence without a window; the desktop shell still owns the real canvas.

use serde::Serialize;

use crate::{Brush, DEFAULT_INK, Page, Stroke, is_hex_color};

/// Stroke width in CSS pixels at mean pressure `0.0`.
const MIN_WIDTH: f32 = 1.0;
/// Extra width at mean pressure `1.0`.
const PRESSURE_WIDTH: f32 = 5.0;

/// Aggregate measurements for one page, as printed by `velka-cli inspect`.
///
/// On a page with no points, every numeric field is `0`; `points_per_second` is
/// `0` when the page spans no time, so fewer than two samples cannot fake a
/// cadence. `median_points_per_second` is the median over the strokes that span
/// time, which excludes the pauses between them.
#[derive(Debug, Clone, Copy, PartialEq, Serialize)]
pub struct Stats {
    pub page_width: f32,
    pub page_height: f32,
    pub strokes: usize,
    pub points: usize,
    pub duration_us: i64,
    pub points_per_second: f32,
    pub median_points_per_second: f32,
    pub pressure_min: f32,
    pub pressure_max: f32,
    pub pressure_mean: f32,
    pub pressure_distinct: usize,
    pub tilt_x_min: f32,
    pub tilt_x_max: f32,
    pub tilt_y_min: f32,
    pub tilt_y_max: f32,
}

/// Measure a page: stroke and point counts, duration, effective cadence,
/// pressure spread and per-axis tilt bounds.
///
/// The cadence is the point count divided by the time between the first and the
/// last sample; it is what the page actually recorded, not a target rate.
pub fn stats(page: &Page) -> Stats {
    let mut result = Stats {
        page_width: page.width,
        page_height: page.height,
        strokes: page.strokes.len(),
        points: 0,
        duration_us: 0,
        points_per_second: 0.0,
        median_points_per_second: 0.0,
        pressure_min: 0.0,
        pressure_max: 0.0,
        pressure_mean: 0.0,
        pressure_distinct: 0,
        tilt_x_min: 0.0,
        tilt_x_max: 0.0,
        tilt_y_min: 0.0,
        tilt_y_max: 0.0,
    };

    let mut first_us: Option<i64> = None;
    let mut last_us = 0i64;
    let mut pressure_min = f32::INFINITY;
    let mut pressure_max = f32::NEG_INFINITY;
    let mut pressure_sum = 0.0f64;
    let mut pressure_bits: Vec<u32> = Vec::new();
    let mut tilt_x: Option<(f32, f32)> = None;
    let mut tilt_y: Option<(f32, f32)> = None;

    for point in page.strokes.iter().flat_map(|stroke| &stroke.points) {
        result.points += 1;
        first_us.get_or_insert(point.time_us);
        last_us = last_us.max(point.time_us);

        pressure_min = pressure_min.min(point.pressure);
        pressure_max = pressure_max.max(point.pressure);
        pressure_sum += f64::from(point.pressure);
        if !pressure_bits.contains(&point.pressure.to_bits()) {
            pressure_bits.push(point.pressure.to_bits());
        }

        tilt_x = Some(match tilt_x {
            Some((min, max)) => (min.min(point.tilt_x), max.max(point.tilt_x)),
            None => (point.tilt_x, point.tilt_x),
        });
        tilt_y = Some(match tilt_y {
            Some((min, max)) => (min.min(point.tilt_y), max.max(point.tilt_y)),
            None => (point.tilt_y, point.tilt_y),
        });
    }

    if result.points > 0 {
        result.pressure_min = pressure_min;
        result.pressure_max = pressure_max;
        result.pressure_mean = (pressure_sum / result.points as f64) as f32;
        result.pressure_distinct = pressure_bits.len();
        result.tilt_x_min = tilt_x.map_or(0.0, |(min, _)| min);
        result.tilt_x_max = tilt_x.map_or(0.0, |(_, max)| max);
        result.tilt_y_min = tilt_y.map_or(0.0, |(min, _)| min);
        result.tilt_y_max = tilt_y.map_or(0.0, |(_, max)| max);
        result.duration_us = first_us.map_or(0, |first| last_us - first);
        if result.duration_us > 0 {
            result.points_per_second =
                result.points as f32 / (result.duration_us as f32 / 1_000_000.0);
        }
    }

    result.median_points_per_second = median_cadence(page);
    result
}

/// Median cadence over the strokes that span time, in points per second.
///
/// The page-wide average includes the pauses between strokes. This median measures the
/// density of the drawn line itself, which is what the tablet delivered while the pen was
/// down, and it is how a denser input path shows up as evidence.
fn median_cadence(page: &Page) -> f32 {
    let mut rates: Vec<f32> = page
        .strokes
        .iter()
        .filter_map(|stroke| {
            let first = stroke.points.first()?;
            let last = stroke.points.last()?;
            let span_us = last.time_us - first.time_us;
            let intervals = stroke.points.len().checked_sub(1)?;
            (span_us > 0 && intervals > 0)
                .then_some(intervals as f32 / (span_us as f32 / 1_000_000.0))
        })
        .collect();
    if rates.is_empty() {
        return 0.0;
    }
    rates.sort_by(|left, right| left.total_cmp(right));
    let middle = rates.len() / 2;
    if rates.len() % 2 == 0 {
        (rates[middle - 1] + rates[middle]) / 2.0
    } else {
        rates[middle]
    }
}

/// Render a page as a standalone SVG document.
///
/// The `viewBox` is `0 0 width height`. Every non-empty stroke becomes one
/// `<path>` with its stroke colour and a `stroke-width` derived from its mean
/// pressure. An invalid in-memory colour falls back to the default ink, so a
/// caller that skips validation cannot inject SVG attributes. Numbers use two
/// decimal places and negative zero is normalized, so the same page always
/// renders to the same bytes.
///
/// Limitation: the width is constant along a stroke. A pressure-varying outline
/// needs a filled polygon per stroke, which is a later change; this renderer is
/// a debugging view, not the final export.
///
/// A page that was constructed in memory can carry non-finite values; call
/// [`Page::to_json`] or [`Page::to_bytes`] first to get the validity check.
pub fn render_svg(page: &Page) -> String {
    let width = num(page.width);
    let height = num(page.height);
    let mut svg = format!(
        "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"{width}\" height=\"{height}\" \
         viewBox=\"0 0 {width} {height}\">\n  \
         <g fill=\"none\" stroke=\"#1b1725\" stroke-linecap=\"round\" stroke-linejoin=\"round\">\n"
    );

    for stroke in &page.strokes {
        if stroke.points.is_empty() {
            continue;
        }
        let stroke_width = match stroke.brush {
            Some(Brush::Highlighter) => 18.0,
            Some(Brush::Pencil) => 0.6 + 1.8 * mean_pressure(stroke),
            None => MIN_WIDTH + PRESSURE_WIDTH * mean_pressure(stroke),
        };
        svg.push_str("    <path stroke=\"");
        svg.push_str(stroke_color(stroke));
        if stroke.brush == Some(Brush::Highlighter) {
            svg.push_str("\" stroke-opacity=\"0.35");
        }
        svg.push_str("\" stroke-width=\"");
        svg.push_str(&num(stroke_width));
        svg.push_str("\" d=\"");
        for (index, point) in stroke.points.iter().enumerate() {
            if index > 0 {
                svg.push(' ');
            }
            svg.push_str(if index == 0 { "M " } else { "L " });
            svg.push_str(&num(point.x));
            svg.push(' ');
            svg.push_str(&num(point.y));
        }
        svg.push_str("\" />\n");
    }

    svg.push_str("  </g>\n</svg>\n");
    svg
}

fn mean_pressure(stroke: &Stroke) -> f32 {
    let sum: f64 = stroke.points.iter().map(|p| f64::from(p.pressure)).sum();
    (sum / stroke.points.len() as f64) as f32
}

fn stroke_color(stroke: &Stroke) -> &str {
    if is_hex_color(&stroke.color) {
        &stroke.color
    } else {
        DEFAULT_INK
    }
}

/// Fixed two-decimal formatting; `-0.0` prints as `0.00`.
fn num(value: f32) -> String {
    let value = if value == 0.0 { 0.0 } else { value };
    format!("{value:.2}")
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{Point, Stroke};

    fn point(x: f32, y: f32, pressure: f32, tilt_x: f32, time_us: i64) -> Point {
        Point {
            time_us,
            tilt_x,
            ..Point::new(x, y, pressure)
        }
    }

    #[test]
    fn svg_of_a_known_stroke_is_deterministic() {
        let mut page = Page::new(1280.0, 900.0);
        page.strokes.push(Stroke::new(vec![
            Point::new(10.0, 20.0, 0.5),
            Point::new(14.75, 24.0, 0.5),
        ]));

        let svg = render_svg(&page);

        assert!(svg.contains("viewBox=\"0 0 1280.00 900.00\""), "{svg}");
        assert!(svg.contains("d=\"M 10.00 20.00 L 14.75 24.00\""), "{svg}");
        assert!(
            svg.contains("stroke=\"#1b1725\" stroke-width=\"3.50\""),
            "{svg}"
        );
        assert!(svg.contains("fill=\"none\""), "{svg}");
        assert_eq!(svg.matches("<path").count(), 1);
        assert_eq!(svg, render_svg(&page), "same page, same bytes");
    }

    #[test]
    fn svg_uses_each_stroke_color() {
        let mut page = Page::new(100.0, 100.0);
        page.strokes.push(Stroke::with_color(
            vec![Point::new(0.0, 0.0, 0.5)],
            "#e11d48",
        ));

        assert!(render_svg(&page).contains("stroke=\"#e11d48\""));
    }

    #[test]
    fn svg_never_emits_an_unvalidated_color() {
        let mut page = Page::new(100.0, 100.0);
        page.strokes.push(Stroke::with_color(
            vec![Point::new(0.0, 0.0, 0.5)],
            "\"><script>alert(1)</script>",
        ));

        let svg = render_svg(&page);
        assert!(svg.contains("stroke=\"#1b1725\""));
        assert!(!svg.contains("<script>"));
    }

    #[test]
    fn empty_strokes_get_no_path() {
        let mut page = Page::new(10.0, 10.0);
        page.strokes.push(Stroke::default());

        assert!(!render_svg(&page).contains("<path"));
    }

    #[test]
    fn stats_measure_a_known_page() {
        let mut page = Page::new(1280.0, 900.0);
        page.strokes.push(Stroke::new(vec![
            point(100.0, 100.0, 0.2, 10.0, 0),
            point(110.0, 100.0, 0.4, 20.0, 100_000),
        ]));
        page.strokes.push(Stroke::new(vec![
            point(200.0, 200.0, 0.6, 0.0, 200_000),
            point(210.0, 210.0, 0.6, -10.0, 300_000),
        ]));

        let stats = stats(&page);

        assert_eq!(stats.strokes, 2);
        assert_eq!(stats.points, 4);
        assert_eq!(stats.duration_us, 300_000);
        assert!((stats.points_per_second - 13.333_333).abs() < 0.001);
        assert_eq!(stats.pressure_min, 0.2);
        assert_eq!(stats.pressure_max, 0.6);
        assert!((stats.pressure_mean - 0.45).abs() < 1e-6);
        assert_eq!(stats.pressure_distinct, 3);
        assert_eq!((stats.tilt_x_min, stats.tilt_x_max), (-10.0, 20.0));
        assert_eq!((stats.tilt_y_min, stats.tilt_y_max), (0.0, 0.0));
        assert_eq!((stats.page_width, stats.page_height), (1280.0, 900.0));
    }

    #[test]
    fn empty_page_has_zero_cadence() {
        let stats = stats(&Page::new(1280.0, 900.0));

        assert_eq!(stats.points, 0);
        assert_eq!(stats.points_per_second, 0.0);
        assert_eq!(stats.duration_us, 0);
        assert_eq!(stats.pressure_distinct, 0);
        assert_eq!(stats.median_points_per_second, 0.0);
    }

    #[test]
    fn median_cadence_ignores_the_pauses_between_strokes() {
        let mut page = Page::new(1280.0, 900.0);
        // Two points in 100 ms: 10 samples per second.
        page.strokes.push(Stroke::new(vec![
            point(0.0, 0.0, 0.5, 0.0, 0),
            point(1.0, 0.0, 0.5, 0.0, 100_000),
        ]));
        // Three points in 20 ms: 100 samples per second, after a long pause.
        page.strokes.push(Stroke::new(vec![
            point(0.0, 0.0, 0.5, 0.0, 5_000_000),
            point(1.0, 0.0, 0.5, 0.0, 5_010_000),
            point(2.0, 0.0, 0.5, 0.0, 5_020_000),
        ]));

        let stats = stats(&page);

        assert!(
            (stats.median_points_per_second - 55.0).abs() < 0.001,
            "{stats:?}"
        );
        assert!(
            stats.points_per_second < 1.0,
            "the page average is dominated by the pause: {stats:?}"
        );
    }
}
