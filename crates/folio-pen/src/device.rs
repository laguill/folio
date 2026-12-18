//! Linux side: find the pen, read its ranges, pump events into the decoder.

use std::io;
use std::path::{Path, PathBuf};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use evdev::raw_stream::RawDevice;
use evdev::{AbsInfo, AbsoluteAxisCode, BusType};

use crate::{AxisRange, Calibration, Decoder, PRODUCT, PenSample, PenState, RawEvent, VENDOR};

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
            "no readable pen node; install packaging/udev/99-folio-pen.rules if the pen is connected",
        )
    } else {
        io::Error::new(
            io::ErrorKind::NotFound,
            format!("no pen {VENDOR:04x}:{PRODUCT:04x} in {INPUT_DIR}"),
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
    let id = device.input_id();
    let axes = device.supported_absolute_axes().is_some_and(|axes| {
        axes.contains(AbsoluteAxisCode::ABS_PRESSURE)
            && axes.contains(AbsoluteAxisCode::ABS_TILT_X)
            && axes.contains(AbsoluteAxisCode::ABS_TILT_Y)
    });
    matches_pen(
        id.bus_type(),
        id.vendor(),
        id.product(),
        device.name(),
        axes,
    )
}

/// The reference stylus over USB, or its uhid/Bluetooth node where `input_id` reports zero
/// vendor and product. Both expose pressure and the two tilt axes and carry `Pen` in the name.
fn matches_pen(
    bus: BusType,
    vendor: u16,
    product: u16,
    name: Option<&str>,
    has_axes: bool,
) -> bool {
    let named_pen = name.is_some_and(|name| name.contains("Pen"));
    if !named_pen || !has_axes {
        return false;
    }
    (vendor == VENDOR && product == PRODUCT)
        || (bus == BusType::BUS_BLUETOOTH && vendor == 0 && product == 0)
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
    let (Some(pressure), Some(tilt_x), Some(tilt_y)) = (pressure, tilt_x, tilt_y) else {
        return Err(io::Error::new(
            io::ErrorKind::InvalidData,
            "pen device does not expose pressure and both tilt axes",
        ));
    };
    Ok(Calibration {
        pressure,
        tilt_x,
        tilt_y,
    })
}

fn range(info: AbsInfo) -> AxisRange {
    AxisRange::new(info.minimum(), info.maximum())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn matches_the_reference_pen_over_usb() {
        assert!(matches_pen(
            BusType::BUS_USB,
            VENDOR,
            PRODUCT,
            Some("Deco LW Pen"),
            true,
        ));
    }

    #[test]
    fn matches_the_reference_pen_over_bluetooth_without_ids() {
        assert!(matches_pen(
            BusType::BUS_BLUETOOTH,
            0,
            0,
            Some("Deco LW Pen"),
            true,
        ));
    }

    #[test]
    fn rejects_other_devices_and_pen_nodes_without_axes() {
        assert!(!matches_pen(
            BusType::BUS_BLUETOOTH,
            0,
            0,
            Some("Deco LW Mouse"),
            true,
        ));
        assert!(!matches_pen(
            BusType::BUS_USB,
            0,
            0,
            Some("Deco LW Pen"),
            true,
        ));
        assert!(!matches_pen(
            BusType::BUS_USB,
            VENDOR,
            PRODUCT,
            Some("Deco LW Pen"),
            false,
        ));
        assert!(!matches_pen(
            BusType::BUS_USB,
            0x1234,
            0x5678,
            Some("Deco LW Pen"),
            true,
        ));
    }
}
