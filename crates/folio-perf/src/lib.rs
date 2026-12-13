//! Trace analysis for Folio's pointer-to-paint measurements.
//!
//! A recorder runs inside a webview, drives the fixed 4K scenario and writes a
//! JSON trace. This crate validates that trace and turns it into p50, p95,
//! dropped-frame percentage and a verdict against the two latency budgets of
//! ADR 0003: perceived pointer-to-paint p95 at or under 40 ms, and internal draw
//! p95 strictly under 30 ms, both mandatory.
//!
//! The crate is UI-agnostic and shell-agnostic: it reads a versioned trace and
//! never touches a window, a canvas or the filesystem.

use std::fmt;

use serde::{Deserialize, Serialize};

/// Version of the trace format produced by `perf/probe.js`.
pub const TRACE_SCHEMA: &str = "folio.perf.trace/1";
/// Reference width from the constitution.
pub const REFERENCE_WIDTH: u32 = 3840;
/// Reference height from the constitution.
pub const REFERENCE_HEIGHT: u32 = 2160;
/// Minimum sample count a comparable run must hold.
pub const MIN_SAMPLES: usize = 2000;
/// Product budget: perceived p95 must stay at or under this value, in milliseconds.
///
/// Perceived means the pointer sample to the pixels displayed on screen, measured
/// as the draw timestamp plus one refresh interval (ADR 0003).
pub const PERCEIVED_MAX_P95_MS: f64 = 40.0;
/// Internal budget: draw p95 must stay strictly under this value, in milliseconds.
///
/// Draw means the pointer sample to the animation frame submitted to the
/// compositor, the constitution's engineering gate (ADR 0003).
pub const DRAW_MAX_P95_MS: f64 = 30.0;
/// Gate: dropped frames must stay at or under this percentage.
pub const GATE_DROPPED_PERCENT: f64 = 1.0;

/// The machine and shell a trace was recorded on.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Host {
    pub os: String,
    pub machine: String,
    pub cpu: String,
    pub shell: String,
    pub app_version: String,
    /// Synthetic traces exercise the analyzer and must never be read as a measurement.
    #[serde(default)]
    pub synthetic: bool,
}

/// Display conditions of the run.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Display {
    pub width: u32,
    pub height: u32,
    pub device_pixel_ratio: f64,
    pub refresh_hz: f64,
}

/// Input scenario of the run.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Scenario {
    pub name: String,
    pub seed: u64,
    pub samples: usize,
    pub stroke_width_px: f64,
}

/// Frame counters recorded by the recorder.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Frames {
    pub painted: u64,
    pub expected: u64,
}

/// One input sample and the animation frame that drew it.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Sample {
    pub index: u32,
    /// Timestamp of the pointer event, in integer microseconds on the trace clock.
    pub input_us: u64,
    /// Timestamp of the animation frame that drew this sample, in microseconds.
    pub draw_us: u64,
}

/// A complete measurement trace.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Trace {
    pub schema: String,
    pub started_at: String,
    pub host: Host,
    pub display: Display,
    pub scenario: Scenario,
    pub frames: Frames,
    pub samples: Vec<Sample>,
}

/// Why a trace cannot be compared with the reference protocol.
#[derive(Debug, Clone, PartialEq)]
pub enum TraceError {
    /// The JSON payload does not match the trace schema.
    Malformed(String),
    /// The trace was written by another format version.
    WrongSchema(String),
    /// The run was not recorded at the reference resolution.
    WrongResolution(u32, u32),
    /// The refresh rate is not usable for a presentation offset.
    WrongRefresh(f64),
    /// The run holds fewer samples than the protocol minimum.
    TooFewSamples(usize),
    /// The run holds no sample at all.
    EmptySamples,
    /// Sample indices are not the expected sequence.
    UnexpectedIndex { position: usize, index: u32 },
    /// A sample was drawn before its input timestamp.
    DrawBeforeInput { index: u32 },
    /// Frame counters cannot describe a run.
    ImpossibleFrames { painted: u64, expected: u64 },
}

impl fmt::Display for TraceError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Malformed(message) => {
                write!(f, "trace is not valid JSON for the schema: {message}")
            }
            Self::WrongSchema(found) => {
                write!(f, "trace schema is {found}, expected {TRACE_SCHEMA}")
            }
            Self::WrongResolution(width, height) => write!(
                f,
                "trace resolution is {width}x{height}, expected {REFERENCE_WIDTH}x{REFERENCE_HEIGHT}"
            ),
            Self::WrongRefresh(hz) => write!(f, "refresh rate {hz} is outside 50-240 Hz"),
            Self::TooFewSamples(found) => {
                write!(
                    f,
                    "trace holds {found} samples, expected at least {MIN_SAMPLES}"
                )
            }
            Self::EmptySamples => write!(f, "trace holds no sample"),
            Self::UnexpectedIndex { position, index } => {
                write!(f, "sample at position {position} has index {index}")
            }
            Self::DrawBeforeInput { index } => {
                write!(f, "sample {index} was drawn before its input timestamp")
            }
            Self::ImpossibleFrames { painted, expected } => write!(
                f,
                "frame counters are impossible: {painted} painted for {expected} expected"
            ),
        }
    }
}

impl std::error::Error for TraceError {}

/// Latency distribution of one run.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct Stats {
    pub samples: usize,
    pub min_ms: f64,
    pub p50_ms: f64,
    pub p95_ms: f64,
    pub max_ms: f64,
}

impl Stats {
    fn from_values(values: &mut [f64]) -> Option<Self> {
        if values.is_empty() {
            return None;
        }
        values.sort_by(f64::total_cmp);
        Some(Self {
            samples: values.len(),
            min_ms: values[0],
            p50_ms: percentile(values, 50.0)?,
            p95_ms: percentile(values, 95.0)?,
            max_ms: values[values.len() - 1],
        })
    }
}

/// Nearest-rank percentile of an ascending slice.
///
/// The rank is `ceil(p/100 * n)`, clamped to `[1, n]`, so the result is always
/// one of the recorded values and can be checked by hand.
pub fn percentile(sorted: &[f64], p: f64) -> Option<f64> {
    if sorted.is_empty() || !(p > 0.0 && p <= 100.0) {
        return None;
    }
    let rank = (p / 100.0 * sorted.len() as f64).ceil();
    let index = (rank as usize).clamp(1, sorted.len()) - 1;
    sorted.get(index).copied()
}

/// Outcome of the gate comparison.
#[derive(Debug, Clone, PartialEq)]
pub enum Verdict {
    /// The run meets both latency budgets and the dropped-frame limit.
    Pass,
    /// The run misses at least one threshold.
    Fail { reasons: Vec<String> },
    /// The trace is synthetic, so there is nothing to rule on.
    NotAMeasurement,
}

/// Thresholds applied by [`analyze`]. Both latency budgets are always applied.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Options {
    /// Product budget: perceived p95 at or under this value, in milliseconds.
    pub max_p95_perceived_ms: f64,
    /// Internal budget: draw p95 strictly under this value, in milliseconds.
    pub max_p95_draw_ms: f64,
    pub max_dropped_percent: f64,
}

impl Default for Options {
    fn default() -> Self {
        Self {
            max_p95_perceived_ms: PERCEIVED_MAX_P95_MS,
            max_p95_draw_ms: DRAW_MAX_P95_MS,
            max_dropped_percent: GATE_DROPPED_PERCENT,
        }
    }
}

/// Statistics and verdict produced from a validated trace.
#[derive(Debug, Clone, PartialEq)]
pub struct Analysis {
    pub samples: usize,
    /// Input timestamp to the pixels displayed: draw plus one refresh interval.
    pub perceived: Stats,
    /// Input timestamp to the frame submitted to the compositor, a diagnostic and the internal budget.
    pub draw: Stats,
    pub dropped_percent: f64,
    pub verdict: Verdict,
}

impl Analysis {
    /// Product budget outcome: perceived p95 at or under the limit.
    pub fn perceived_pass(&self, options: &Options) -> bool {
        self.perceived.p95_ms <= options.max_p95_perceived_ms
    }

    /// Internal budget outcome: draw p95 strictly under the limit.
    pub fn draw_pass(&self, options: &Options) -> bool {
        self.draw.p95_ms < options.max_p95_draw_ms
    }

    /// Frame outcome: dropped frames at or under the limit.
    pub fn dropped_pass(&self, options: &Options) -> bool {
        self.dropped_percent <= options.max_dropped_percent
    }
}

impl Trace {
    /// Reads a trace from JSON.
    pub fn from_json(json: &str) -> Result<Self, TraceError> {
        serde_json::from_str(json).map_err(|error| TraceError::Malformed(error.to_string()))
    }

    /// Rejects a trace that cannot be compared with the reference protocol.
    pub fn validate(&self) -> Result<(), TraceError> {
        if self.schema != TRACE_SCHEMA {
            return Err(TraceError::WrongSchema(self.schema.clone()));
        }
        if self.display.width != REFERENCE_WIDTH || self.display.height != REFERENCE_HEIGHT {
            return Err(TraceError::WrongResolution(
                self.display.width,
                self.display.height,
            ));
        }
        if !self.display.refresh_hz.is_finite()
            || self.display.refresh_hz < 50.0
            || self.display.refresh_hz > 240.0
        {
            return Err(TraceError::WrongRefresh(self.display.refresh_hz));
        }
        if self.samples.is_empty() {
            return Err(TraceError::EmptySamples);
        }
        if self.samples.len() < MIN_SAMPLES {
            return Err(TraceError::TooFewSamples(self.samples.len()));
        }
        if self.frames.expected == 0 || self.frames.painted > self.frames.expected {
            return Err(TraceError::ImpossibleFrames {
                painted: self.frames.painted,
                expected: self.frames.expected,
            });
        }
        for (position, sample) in self.samples.iter().enumerate() {
            if sample.index as usize != position {
                return Err(TraceError::UnexpectedIndex {
                    position,
                    index: sample.index,
                });
            }
            if sample.draw_us < sample.input_us {
                return Err(TraceError::DrawBeforeInput {
                    index: sample.index,
                });
            }
        }
        Ok(())
    }
}

/// Validates a trace, computes its statistics and compares them with both budgets.
pub fn analyze(trace: &Trace, options: &Options) -> Result<Analysis, TraceError> {
    trace.validate()?;

    let offset_ms = 1000.0 / trace.display.refresh_hz;

    let mut draw: Vec<f64> = trace
        .samples
        .iter()
        .map(|sample| (sample.draw_us - sample.input_us) as f64 / 1000.0)
        .collect();
    let mut perceived: Vec<f64> = draw.iter().map(|value| value + offset_ms).collect();

    let draw = Stats::from_values(&mut draw).ok_or(TraceError::EmptySamples)?;
    let perceived = Stats::from_values(&mut perceived).ok_or(TraceError::EmptySamples)?;

    let dropped_percent = 100.0 * (trace.frames.expected - trace.frames.painted) as f64
        / trace.frames.expected as f64;

    let verdict = if trace.host.synthetic {
        Verdict::NotAMeasurement
    } else {
        gate(perceived.p95_ms, draw.p95_ms, dropped_percent, options)
    };

    Ok(Analysis {
        samples: trace.samples.len(),
        perceived,
        draw,
        dropped_percent,
        verdict,
    })
}

fn gate(
    perceived_p95_ms: f64,
    draw_p95_ms: f64,
    dropped_percent: f64,
    options: &Options,
) -> Verdict {
    let mut reasons = Vec::new();
    if perceived_p95_ms > options.max_p95_perceived_ms {
        reasons.push(format!(
            "perceived p95 {perceived_p95_ms:.2} ms is above {:.2} ms",
            options.max_p95_perceived_ms
        ));
    }
    if draw_p95_ms >= options.max_p95_draw_ms {
        reasons.push(format!(
            "draw p95 {draw_p95_ms:.2} ms is not below {:.2} ms",
            options.max_p95_draw_ms
        ));
    }
    if dropped_percent > options.max_dropped_percent {
        reasons.push(format!(
            "dropped frames {dropped_percent:.2}% exceed {:.2}%",
            options.max_dropped_percent
        ));
    }
    if reasons.is_empty() {
        Verdict::Pass
    } else {
        Verdict::Fail { reasons }
    }
}

/// Builds a synthetic trace for analyzer tests and for exercising the CLI.
///
/// The result is marked `synthetic`, so [`analyze`] never issues a verdict on it.
pub fn synthetic(p50_ms: f64, p95_ms: f64, dropped_percent: f64) -> Trace {
    let samples = MIN_SAMPLES;
    let refresh_hz = 60.0;
    let frame_ms = 1000.0 / refresh_hz;
    let expected: u64 = 900;
    let dropped = dropped_percent.clamp(0.0, 100.0);
    let painted = (expected as f64 * (1.0 - dropped / 100.0)).round() as u64;
    let step_ms = expected as f64 * frame_ms / samples as f64;

    let mut state: u64 = 0x5DEE_CE66_D1CE_4E5B;
    let mut trace_samples = Vec::with_capacity(samples);
    for index in 0..samples {
        state = state
            .wrapping_mul(6_364_136_223_846_793_005)
            .wrapping_add(1_442_695_040_888_963_407);
        let jitter_us = ((state >> 33) as f64 / u32::MAX as f64 - 0.5) * 400.0;
        let target = if index % 19 == 0 { p95_ms } else { p50_ms };
        let latency_us = (target * 1000.0 + jitter_us).round().max(0.0) as u64;
        let input_us = (index as f64 * step_ms * 1000.0).round() as u64;
        trace_samples.push(Sample {
            index: index as u32,
            input_us,
            draw_us: input_us + latency_us,
        });
    }

    Trace {
        schema: TRACE_SCHEMA.to_string(),
        started_at: "1970-01-01T00:00:00Z".to_string(),
        host: Host {
            os: "synthetic".to_string(),
            machine: "synthetic".to_string(),
            cpu: "synthetic".to_string(),
            shell: "synthetic".to_string(),
            app_version: env!("CARGO_PKG_VERSION").to_string(),
            synthetic: true,
        },
        display: Display {
            width: REFERENCE_WIDTH,
            height: REFERENCE_HEIGHT,
            device_pixel_ratio: 1.0,
            refresh_hz,
        },
        scenario: Scenario {
            name: "diagonal-scribble-4k".to_string(),
            seed: 20_261_213,
            samples,
            stroke_width_px: 4.0,
        },
        frames: Frames { painted, expected },
        samples: trace_samples,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn measured(p50_ms: f64, p95_ms: f64, dropped_percent: f64) -> Trace {
        let mut trace = synthetic(p50_ms, p95_ms, dropped_percent);
        trace.host.synthetic = false;
        trace
    }

    /// A measured trace whose every draw latency is exactly `draw_ms`, so the
    /// budget boundaries can be tested without the synthetic jitter.
    fn exact(draw_ms: f64, dropped_percent: f64) -> Trace {
        let mut trace = synthetic(draw_ms, draw_ms, dropped_percent);
        trace.host.synthetic = false;
        let latency_us = (draw_ms * 1000.0).round() as u64;
        for sample in &mut trace.samples {
            sample.draw_us = sample.input_us + latency_us;
        }
        trace
    }

    #[test]
    fn percentiles_use_nearest_rank() {
        let values: Vec<f64> = (1..=100).map(f64::from).collect();
        assert_eq!(percentile(&values, 50.0), Some(50.0));
        assert_eq!(percentile(&values, 95.0), Some(95.0));
        assert_eq!(percentile(&values, 100.0), Some(100.0));
        assert_eq!(percentile(&values, 1.0), Some(1.0));
    }

    #[test]
    fn percentile_rejects_empty_and_out_of_range() {
        assert_eq!(percentile(&[], 50.0), None);
        assert_eq!(percentile(&[1.0], 0.0), None);
        assert_eq!(percentile(&[1.0], 101.0), None);
    }

    #[test]
    fn synthetic_trace_is_valid_but_has_no_verdict() {
        let trace = synthetic(6.0, 10.0, 0.0);
        assert!(trace.validate().is_ok());
        let analysis = analyze(&trace, &Options::default()).expect("analysis");
        assert_eq!(analysis.verdict, Verdict::NotAMeasurement);
        assert_eq!(analysis.samples, MIN_SAMPLES);
    }

    #[test]
    fn gate_passes_under_both_budgets() {
        let analysis = analyze(&measured(6.0, 10.0, 0.0), &Options::default()).expect("analysis");
        assert_eq!(analysis.verdict, Verdict::Pass);
        assert!((analysis.draw.p95_ms - 10.0).abs() < 0.5);
        assert!((analysis.perceived.p95_ms - 26.667).abs() < 1.0);
    }

    #[test]
    fn gate_fails_when_perceived_p95_exceeds_the_product_budget() {
        // 23.5 ms draw passes the internal budget, but plus one 60 Hz frame it
        // reaches 40.17 ms, above the 40 ms product budget.
        let analysis = analyze(&exact(23.5, 0.0), &Options::default()).expect("analysis");
        assert!(analysis.draw_pass(&Options::default()));
        assert!(!analysis.perceived_pass(&Options::default()));
        match analysis.verdict {
            Verdict::Fail { reasons } => {
                assert!(reasons.iter().any(|reason| reason.contains("perceived")));
                assert!(!reasons.iter().any(|reason| reason.contains("draw")));
            }
            other => panic!("expected a failure, got {other:?}"),
        }
    }

    #[test]
    fn gate_fails_when_draw_p95_reaches_the_internal_budget() {
        let analysis = analyze(&exact(30.0, 0.0), &Options::default()).expect("analysis");
        assert!((analysis.draw.p95_ms - 30.0).abs() < 0.001);
        match analysis.verdict {
            Verdict::Fail { reasons } => {
                assert!(reasons.iter().any(|reason| reason.contains("draw")));
            }
            other => panic!("expected a failure, got {other:?}"),
        }
    }

    #[test]
    fn perceived_budget_is_inclusive() {
        // At 50 Hz one frame is exactly 20 ms, so a 20 ms draw gives a
        // perceived p95 of exactly 40.00 ms, which must pass.
        let mut trace = exact(20.0, 0.0);
        trace.display.refresh_hz = 50.0;
        let analysis = analyze(&trace, &Options::default()).expect("analysis");
        assert!((analysis.perceived.p95_ms - PERCEIVED_MAX_P95_MS).abs() < 1e-9);
        assert_eq!(analysis.verdict, Verdict::Pass);
    }

    #[test]
    fn both_budgets_are_applied_to_the_same_run() {
        let analysis = analyze(&exact(35.0, 0.0), &Options::default()).expect("analysis");
        match analysis.verdict {
            Verdict::Fail { reasons } => {
                assert!(reasons.iter().any(|reason| reason.contains("perceived")));
                assert!(reasons.iter().any(|reason| reason.contains("draw")));
            }
            other => panic!("expected a failure, got {other:?}"),
        }
    }

    #[test]
    fn perceived_always_adds_one_refresh() {
        let analysis = analyze(&measured(6.0, 10.0, 0.0), &Options::default()).expect("analysis");
        let offset = analysis.perceived.p50_ms - analysis.draw.p50_ms;
        assert!((offset - 16.667).abs() < 0.01);
    }

    #[test]
    fn gate_fails_on_dropped_frames() {
        let analysis = analyze(&measured(6.0, 10.0, 3.0), &Options::default()).expect("analysis");
        assert!((analysis.dropped_percent - 3.0).abs() < 0.01);
        match analysis.verdict {
            Verdict::Fail { reasons } => {
                assert!(reasons.iter().any(|reason| reason.contains("dropped")));
            }
            other => panic!("expected a failure, got {other:?}"),
        }
    }

    #[test]
    fn validation_rejects_other_resolution() {
        let mut trace = synthetic(6.0, 10.0, 0.0);
        trace.display.width = 2560;
        trace.display.height = 1440;
        assert_eq!(
            trace.validate(),
            Err(TraceError::WrongResolution(2560, 1440))
        );
    }

    #[test]
    fn validation_rejects_short_trace() {
        let mut trace = synthetic(6.0, 10.0, 0.0);
        trace.samples.truncate(MIN_SAMPLES - 1);
        trace.scenario.samples = trace.samples.len();
        assert_eq!(
            trace.validate(),
            Err(TraceError::TooFewSamples(MIN_SAMPLES - 1))
        );
    }

    #[test]
    fn validation_rejects_draw_before_input() {
        let mut trace = synthetic(6.0, 10.0, 0.0);
        trace.samples[7].draw_us = trace.samples[7].input_us - 1;
        assert_eq!(
            trace.validate(),
            Err(TraceError::DrawBeforeInput { index: 7 })
        );
    }

    #[test]
    fn validation_rejects_wrong_schema() {
        let mut trace = synthetic(6.0, 10.0, 0.0);
        trace.schema = "folio.perf.trace/0".to_string();
        assert_eq!(
            trace.validate(),
            Err(TraceError::WrongSchema("folio.perf.trace/0".to_string()))
        );
    }

    #[test]
    fn validation_rejects_impossible_frames() {
        let mut trace = synthetic(6.0, 10.0, 0.0);
        trace.frames.painted = trace.frames.expected + 1;
        assert_eq!(
            trace.validate(),
            Err(TraceError::ImpossibleFrames {
                painted: trace.frames.painted,
                expected: trace.frames.expected,
            })
        );
    }

    #[test]
    fn trace_round_trips_through_json() {
        let trace = synthetic(6.0, 10.0, 0.0);
        let json = serde_json::to_string(&trace).expect("serialize");
        let decoded = Trace::from_json(&json).expect("parse");
        assert_eq!(trace, decoded);
    }

    #[test]
    fn malformed_json_is_reported() {
        match Trace::from_json("{") {
            Err(TraceError::Malformed(_)) => {}
            other => panic!("expected a malformed trace, got {other:?}"),
        }
    }
}
