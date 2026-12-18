//! Linux side: find the pen, read its ranges, pump events into the decoder.

use std::io;
use std::path::{Path, PathBuf};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use evdev::raw_stream::RawDevice;
use evdev::{AbsInfo, AbsoluteAxisCode};

use crate::{AxisRange, Calibration, Decoder, PenSample, PenState, RawEvent};

const INPUT_DIR: &str = "/dev/input";
const RETRY: Duration = Duration::from_secs(2);

/// Scans until a pen is found, then reads it until it disappears, and repeats.
pub(crate) fn run(state: PenState, on_sample: impl Fn(PenSample)) {
    let mut reported = false;
    loop {
        match open_pen() {
            Ok((path, mut device, calibration)) => {
                if !reported {
                    eprintln!("folio-pen: reading {}", path.display());
                }
                if let Err(error) = pump(&mut device, calibration, &state, &on_sample) {
                    if !reported {
                        eprintln!("folio-pen: {} stopped: {error}", path.display());
                        reported = true;
                    }
                    std::thread::sleep(RETRY);
                }
            }
            Err(error) => {
                if !reported {
                    eprintln!("folio-pen: {error}; falling back to pointer pressure");
                    reported = true;
                }
                std::thread::sleep(RETRY);
            }
        }
    }
}

fn pump(
    device: &mut RawDevice,
    calibration: Calibration,
    state: &PenState,
    on_sample: &impl Fn(PenSample),
) -> io::Result<()> {
    let mut decoder = Decoder::new(calibration);
    loop {
        for event in device.fetch_events()? {
            let sample = decoder.apply(RawEvent {
                kind: event.event_type().0,
                code: event.code(),
                value: event.value(),
                time_us: micros(event.timestamp()),
            });
            if let Some(sample) = sample {
                state.store(sample);
                on_sample(sample);
            }
        }
    }
}

fn micros(time: SystemTime) -> u64 {
    time.duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_micros()
        .try_into()
        .unwrap_or(u64::MAX)
}

/// Opens the first event node that is the reference pen and supports all three axes.
fn open_pen() -> io::Result<(PathBuf, RawDevice, Calibration)> {
    let mut denied = false;
    for entry in std::fs::read_dir(INPUT_DIR)? {
        let path = entry?.path();
        if !is_event_node(&path) {
            continue;
        }
        let device = match RawDevice::open(&path) {
            Ok(device) => device,
            Err(error) if error.kind() == io::ErrorKind::PermissionDenied => {
                denied = true;
                continue;
            }
            Err(_) => continue,
        };
        if !is_pen(&device) {
            continue;
        }
        let calibration = calibration(&device)?;
        return Ok((path, device, calibration));
    }

    let error = if denied {
        io::Error::new(
            io::ErrorKind::PermissionDenied,
            "no readable pen device; install packaging/udev/99-folio-pen.rules and reconnect the tablet",
        )
    } else {
        io::Error::new(
            io::ErrorKind::NotFound,
            format!("no pen device with absolute pressure in {INPUT_DIR}"),
        )
    };
    Err(error)
}

fn is_event_node(path: &Path) -> bool {
    path.file_name()
        .and_then(|name| name.to_str())
        .is_some_and(|name| name.starts_with("event"))
}

fn is_pen(device: &RawDevice) -> bool {
    let axes = device.supported_absolute_axes().unwrap_or_default();
    let has_pressure = axes.contains(AbsoluteAxisCode::ABS_PRESSURE);
    let has_tilt =
        axes.contains(AbsoluteAxisCode::ABS_TILT_X) && axes.contains(AbsoluteAxisCode::ABS_TILT_Y);
    matches_pen(device.name(), has_pressure, has_tilt)
}

/// Accepts any Linux stylus node exposing absolute pressure, over USB, Bluetooth or another
/// transport. A node named `Pen` only needs pressure; an unnamed or differently named pen node
/// also needs both tilt axes, which separates it from a touchscreen. Vendor and product IDs are
/// deliberately not required: Bluetooth/uhid nodes report zero and third-party tablets differ.
fn matches_pen(name: Option<&str>, has_pressure: bool, has_tilt: bool) -> bool {
    if !has_pressure {
        return false;
    }
    name.is_some_and(|name| name.contains("Pen")) || has_tilt
}

fn calibration(device: &RawDevice) -> io::Result<Calibration> {
    let mut pressure = None;
    let mut tilt_x = None;
    let mut tilt_y = None;
    for (axis, info) in device.get_absinfo()? {
        let bounds = Some(range(info));
        match axis {
            AbsoluteAxisCode::ABS_PRESSURE => pressure = bounds,
            AbsoluteAxisCode::ABS_TILT_X => tilt_x = bounds,
            AbsoluteAxisCode::ABS_TILT_Y => tilt_y = bounds,
            _ => {}
        }
    }
    let Some(pressure) = pressure else {
        return Err(io::Error::new(
            io::ErrorKind::InvalidData,
            "pen device does not expose absolute pressure",
        ));
    };
    Ok(Calibration {
        pressure,
        // Tilt is optional: a tablet without tilt axes keeps a neutral range.
        tilt_x: tilt_x.unwrap_or(AxisRange::new(-1, 1)),
        tilt_y: tilt_y.unwrap_or(AxisRange::new(-1, 1)),
    })
}

fn range(info: AbsInfo) -> AxisRange {
    AxisRange::new(info.minimum(), info.maximum())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn matches_a_named_pen_with_pressure_on_any_transport() {
        assert!(matches_pen(Some("Deco LW Pen"), true, true));
        assert!(matches_pen(Some("XP-Pen Deco LW Pen"), true, false));
        assert!(matches_pen(Some("Deco LW Pen"), true, false));
    }

    #[test]
    fn matches_an_unnamed_tablet_pen_with_tilt() {
        assert!(matches_pen(Some("XP-Pen Tablet"), true, true));
        assert!(matches_pen(None, true, true));
    }

    #[test]
    fn rejects_devices_without_pressure_or_pen_shape() {
        assert!(!matches_pen(Some("Deco LW Pen"), false, true));
        assert!(!matches_pen(Some("Synaptics TouchScreen"), true, false));
        assert!(!matches_pen(Some("Deco LW Mouse"), true, false));
    }
}
