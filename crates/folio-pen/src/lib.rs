//! Stylus pressure, tilt and position from Linux evdev, outside the portable core.
//!
//! WebKitGTK reports a constant `PointerEvent.pressure` and samples positions at about half the
//! tablet rate, so the desktop shell reads the pen device directly. Positions stay in raw device
//! units: the compositor's mapping to the screen is recovered in the frontend, which keeps this
//! crate free of screen geometry.
//!
//! The decoder is pure: it takes raw `(kind, code, value, time_us)` events, so it is tested
//! without a device or a file descriptor. [`start`] is the thin Linux layer that reads one.

use std::sync::{Arc, Mutex};

use serde::Serialize;

/// XP-Pen Deco LW, the reference stylus.
pub const VENDOR: u16 = 0x28bd;
/// XP-Pen Deco LW, the reference stylus.
pub const PRODUCT: u16 = 0x0935;

const EV_SYN: u16 = 0x00;
const EV_KEY: u16 = 0x01;
const EV_ABS: u16 = 0x03;
const SYN_REPORT: u16 = 0x00;
const ABS_X: u16 = 0x00;
const ABS_Y: u16 = 0x01;
const ABS_PRESSURE: u16 = 0x18;
const ABS_TILT_X: u16 = 0x1a;
const ABS_TILT_Y: u16 = 0x1b;
const BTN_STYLUS: u16 = 0x14b;
const BTN_STYLUS2: u16 = 0x14c;
const STYLUS_BUTTON: u8 = 0b01;
const STYLUS_BUTTON2: u8 = 0b10;

/// One decoded stylus sample. Tilt is normalized by the device range, not in degrees, and the
/// position stays in raw device units.
#[derive(Clone, Copy, Debug, PartialEq, Serialize)]
pub struct PenSample {
    /// Raw X from `absinfo`, in device units.
    pub x: i32,
    /// Raw Y from `absinfo`, in device units.
    pub y: i32,
    /// Pressure in `[0, 1]`.
    pub pressure: f32,
    /// Tilt along X in `[-1, 1]`, zero at the neutral position.
    pub tilt_x: f32,
    /// Tilt along Y in `[-1, 1]`, zero at the neutral position.
    pub tilt_y: f32,
    /// True while either side button of the stylus is held down.
    pub stylus_button: bool,
    /// Kernel timestamp, microseconds since the Unix epoch.
    pub time_us: u64,
}

/// One raw evdev event, already separated from its binary `input_event` wrapper.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct RawEvent {
    pub kind: u16,
    pub code: u16,
    pub value: i32,
    pub time_us: u64,
}

/// One axis range, as reported by the device `absinfo`.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct AxisRange {
    pub min: i32,
    pub max: i32,
}

impl AxisRange {
    #[must_use]
    pub fn new(min: i32, max: i32) -> Self {
        Self { min, max }
    }

    /// Maps `value` to `[0, 1]`; a degenerate range reports the middle of the scale.
    #[must_use]
    pub fn unit(self, value: i32) -> f32 {
        if self.max <= self.min {
            return 0.5;
        }
        let scale = (self.max - self.min) as f32;
        ((value - self.min) as f32 / scale).clamp(0.0, 1.0)
    }

    /// Maps `value` to `[-1, 1]` around zero; a degenerate range reports neutral.
    #[must_use]
    pub fn signed(self, value: i32) -> f32 {
        let scale = self.min.unsigned_abs().max(self.max.unsigned_abs());
        if scale == 0 {
            return 0.0;
        }
        (value as f32 / scale as f32).clamp(-1.0, 1.0)
    }
}

/// The three ranges read from one device's `absinfo`.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Calibration {
    pub pressure: AxisRange,
    pub tilt_x: AxisRange,
    pub tilt_y: AxisRange,
}

/// Accumulates raw axis events and emits one sample per completed report.
#[derive(Clone, Copy, Debug)]
pub struct Decoder {
    calibration: Calibration,
    x: i32,
    y: i32,
    pressure: i32,
    tilt_x: i32,
    tilt_y: i32,
    buttons: u8,
    time_us: u64,
    changed: bool,
}

impl Decoder {
    #[must_use]
    pub fn new(calibration: Calibration) -> Self {
        Self {
            calibration,
            x: 0,
            y: 0,
            pressure: 0,
            tilt_x: 0,
            tilt_y: 0,
            buttons: 0,
            time_us: 0,
            changed: false,
        }
    }

    /// Applies one raw event and returns the sample completed by `SYN_REPORT`, if any.
    pub fn apply(&mut self, event: RawEvent) -> Option<PenSample> {
        match (event.kind, event.code) {
            (EV_ABS, ABS_X | ABS_Y | ABS_PRESSURE | ABS_TILT_X | ABS_TILT_Y) => {
                match event.code {
                    ABS_X => self.x = event.value,
                    ABS_Y => self.y = event.value,
                    ABS_PRESSURE => self.pressure = event.value,
                    ABS_TILT_X => self.tilt_x = event.value,
                    _ => self.tilt_y = event.value,
                }
                self.time_us = event.time_us;
                self.changed = true;
                None
            }
            (EV_KEY, BTN_STYLUS | BTN_STYLUS2) => {
                let bit = if event.code == BTN_STYLUS {
                    STYLUS_BUTTON
                } else {
                    STYLUS_BUTTON2
                };
                if event.value == 0 {
                    self.buttons &= !bit;
                } else {
                    self.buttons |= bit;
                }
                self.time_us = event.time_us;
                self.changed = true;
                None
            }
            (EV_SYN, SYN_REPORT) if self.changed => {
                self.changed = false;
                Some(PenSample {
                    x: self.x,
                    y: self.y,
                    pressure: self.calibration.pressure.unit(self.pressure),
                    tilt_x: self.calibration.tilt_x.signed(self.tilt_x),
                    tilt_y: self.calibration.tilt_y.signed(self.tilt_y),
                    stylus_button: self.buttons != 0,
                    time_us: self.time_us,
                })
            }
            _ => None,
        }
    }
}

/// Last sample, shared between the reader thread and anyone asking for it.
#[derive(Clone, Debug, Default)]
pub struct PenState(Arc<Mutex<Option<PenSample>>>);

impl PenState {
    #[must_use]
    pub fn latest(&self) -> Option<PenSample> {
        *self.0.lock().unwrap_or_else(|error| error.into_inner())
    }

    #[cfg(target_os = "linux")]
    pub(crate) fn store(&self, sample: PenSample) {
        *self.0.lock().unwrap_or_else(|error| error.into_inner()) = Some(sample);
    }
}

/// Starts the reader on a named thread and returns the shared last sample.
///
/// The sink runs on the reader thread. A missing, unreadable or disconnected device is logged
/// once and retried every two seconds, so the app keeps drawing with pointer values and a
/// hot-plugged pen is picked up.
pub fn start(on_sample: impl Fn(PenSample) + Send + 'static) -> PenState {
    let state = PenState::default();

    #[cfg(target_os = "linux")]
    {
        let shared = state.clone();
        let spawned = std::thread::Builder::new()
            .name("folio-pen".to_owned())
            .spawn(move || device::run(shared, on_sample));
        if let Err(error) = spawned {
            eprintln!("folio-pen: cannot start the reader: {error}");
        }
    }

    #[cfg(not(target_os = "linux"))]
    {
        let _ = on_sample;
        eprintln!("folio-pen: evdev is Linux only; pointer values stay in use");
    }

    state
}

#[cfg(target_os = "linux")]
mod device;

#[cfg(test)]
mod tests {
    use super::*;

    fn calibration() -> Calibration {
        Calibration {
            pressure: AxisRange::new(0, 2047),
            tilt_x: AxisRange::new(-9000, 9000),
            tilt_y: AxisRange::new(-9000, 9000),
        }
    }

    fn axis(code: u16, value: i32, time_us: u64) -> RawEvent {
        RawEvent {
            kind: EV_ABS,
            code,
            value,
            time_us,
        }
    }

    fn report(time_us: u64) -> RawEvent {
        RawEvent {
            kind: EV_SYN,
            code: SYN_REPORT,
            value: 0,
            time_us,
        }
    }

    #[test]
    fn decoder_scales_pressure_with_the_absinfo_range() {
        let mut decoder = Decoder::new(calibration());
        assert_eq!(decoder.apply(axis(ABS_PRESSURE, 1024, 42)), None);
        let sample = decoder.apply(report(42)).expect("a completed report");
        assert!((sample.pressure - 0.5002).abs() < 0.001, "{sample:?}");
        assert_eq!(sample.time_us, 42);
    }

    #[test]
    fn decoder_scales_tilt_around_zero_and_clamps() {
        let mut decoder = Decoder::new(calibration());
        decoder.apply(axis(ABS_TILT_X, -4500, 1));
        decoder.apply(axis(ABS_TILT_Y, 20000, 1));
        let sample = decoder.apply(report(1)).expect("a completed report");
        assert!((sample.tilt_x + 0.5).abs() < 0.001, "{sample:?}");
        assert_eq!(sample.tilt_y, 1.0);
    }

    #[test]
    fn decoder_ignores_a_report_without_an_axis_change() {
        let mut decoder = Decoder::new(calibration());
        assert_eq!(decoder.apply(report(9)), None);
    }

    #[test]
    fn decoder_keeps_raw_positions_and_reports_movement_alone() {
        let mut decoder = Decoder::new(calibration());
        decoder.apply(axis(ABS_X, 1234, 5));
        decoder.apply(axis(ABS_Y, 5678, 5));
        let sample = decoder.apply(report(5)).expect("a completed report");
        assert_eq!((sample.x, sample.y), (1234, 5678));
        assert_eq!(sample.pressure, 0.0);

        assert_eq!(decoder.apply(axis(ABS_X, 1240, 6)), None);
        let moved = decoder
            .apply(report(6))
            .expect("movement alone is a sample");
        assert_eq!((moved.x, moved.y), (1240, 5678));
        assert_eq!(moved.time_us, 6);
    }

    #[test]
    fn decoder_reports_side_buttons_and_clears_them_on_release() {
        let mut decoder = Decoder::new(calibration());
        let pressed = RawEvent {
            kind: EV_KEY,
            code: BTN_STYLUS,
            value: 1,
            time_us: 11,
        };
        decoder.apply(pressed);
        let sample = decoder
            .apply(report(11))
            .expect("button press emits a sample");
        assert!(sample.stylus_button);

        let second = RawEvent {
            kind: EV_KEY,
            code: BTN_STYLUS2,
            value: 1,
            time_us: 12,
        };
        decoder.apply(second);
        let both = decoder
            .apply(report(12))
            .expect("second button emits a sample");
        assert!(both.stylus_button);

        let release = RawEvent {
            kind: EV_KEY,
            code: BTN_STYLUS,
            value: 0,
            time_us: 13,
        };
        decoder.apply(release);
        let one = decoder.apply(report(13)).expect("release emits a sample");
        assert!(one.stylus_button);

        let release_second = RawEvent {
            kind: EV_KEY,
            code: BTN_STYLUS2,
            value: 0,
            time_us: 14,
        };
        decoder.apply(release_second);
        let released = decoder.apply(report(14)).expect("release emits a sample");
        assert!(!released.stylus_button);
    }

    #[test]
    fn degenerate_ranges_stay_finite() {
        let mut decoder = Decoder::new(Calibration {
            pressure: AxisRange::new(5, 5),
            tilt_x: AxisRange::new(0, 0),
            tilt_y: AxisRange::new(0, 0),
        });
        decoder.apply(axis(ABS_PRESSURE, 9, 7));
        decoder.apply(axis(ABS_TILT_X, 9, 7));
        let sample = decoder.apply(report(7)).expect("a completed report");
        assert_eq!(sample.pressure, 0.5);
        assert_eq!(sample.tilt_x, 0.0);
        assert!(sample.tilt_y.is_finite());
    }
}
