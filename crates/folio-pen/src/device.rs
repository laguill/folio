//! Linux side: find the pen and the tablet pad, read their ranges, pump events into the decoder.

use std::io;
use std::path::{Path, PathBuf};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use evdev::raw_stream::RawDevice;
use evdev::{AbsInfo, AbsoluteAxisCode, KeyCode};

use crate::{
    AxisRange, BTN_0, BTN_9, Calibration, Decoder, PenSample, PenState, RawEvent, TabletButton,
    decode_button,
};

const INPUT_DIR: &str = "/dev/input";
const RETRY: Duration = Duration::from_secs(2);

/// Scans until a pen is found, then reads it until it disappears, and repeats.
pub(crate) fn run_pen(
    state: PenState,
    on_sample: impl Fn(PenSample),
    on_button: impl Fn(TabletButton),
) {
    let mut reported = false;
    loop {
        match open_pen() {
            Ok((path, mut device, calibration)) => {
                if !reported {
                    eprintln!("folio-pen: reading {}", path.display());
                }
                if let Err(error) = pump(&mut device, calibration, &state, &on_sample, &on_button) {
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

/// Reads the tablet pad's express keys on its own thread, retrying until one is readable.
pub(crate) fn run_buttons(on_button: impl Fn(TabletButton)) {
    let mut reported = false;
    loop {
        match open_pad() {
            Ok((path, mut device)) => {
                if !reported {
                    eprintln!("folio-pen: reading buttons from {}", path.display());
                }
                if let Err(error) = pump_buttons(&mut device, &on_button) {
                    if !reported {
                        eprintln!("folio-pen: buttons {} stopped: {error}", path.display());
                        reported = true;
                    }
                    std::thread::sleep(RETRY);
                }
            }
            Err(error) => {
                if !reported {
                    eprintln!("folio-pen: {error}; tablet buttons unavailable");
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
    on_button: &impl Fn(TabletButton),
) -> io::Result<()> {
    let mut decoder = Decoder::new(calibration);
    let mut held = Vec::new();
    loop {
        let events = match device.fetch_events() {
            Ok(events) => events,
            Err(error) => {
                release_buttons(&mut held, on_button);
                return Err(error);
            }
        };
        for event in events {
            let raw = raw_event(&event);
            if let Some(button) = decode_button(raw) {
                deliver_button(button, &mut held, on_button);
            }
            if let Some(sample) = decoder.apply(raw) {
                state.store(sample);
                on_sample(sample);
            }
        }
    }
}

fn pump_buttons(device: &mut RawDevice, on_button: &impl Fn(TabletButton)) -> io::Result<()> {
    let mut held = Vec::new();
    loop {
        let events = match device.fetch_events() {
            Ok(events) => events,
            Err(error) => {
                release_buttons(&mut held, on_button);
                return Err(error);
            }
        };
        for event in events {
            if let Some(button) = decode_button(raw_event(&event)) {
                deliver_button(button, &mut held, on_button);
            }
        }
    }
}

fn deliver_button(button: TabletButton, held: &mut Vec<u16>, on_button: &impl Fn(TabletButton)) {
    if button.pressed {
        if !held.contains(&button.code) {
            held.push(button.code);
        }
    } else {
        held.retain(|code| *code != button.code);
    }
    on_button(button);
}

fn release_buttons(held: &mut Vec<u16>, on_button: &impl Fn(TabletButton)) {
    let time_us = micros(SystemTime::now());
    for code in held.drain(..) {
        on_button(TabletButton {
            code,
            pressed: false,
            time_us,
        });
    }
}

fn raw_event(event: &evdev::InputEvent) -> RawEvent {
    RawEvent {
        kind: event.event_type().0,
        code: event.code(),
        value: event.value(),
        time_us: micros(event.timestamp()),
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

/// Opens the first event node that is a tablet pad exposing express-key buttons.
fn open_pad() -> io::Result<(PathBuf, RawDevice)> {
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
        if !is_pad(&device) {
            continue;
        }
        return Ok((path, device));
    }

    let error = if denied {
        io::Error::new(
            io::ErrorKind::PermissionDenied,
            "no readable tablet pad device; install packaging/udev/99-folio-pen.rules and reconnect the tablet",
        )
    } else {
        io::Error::new(
            io::ErrorKind::NotFound,
            format!("no tablet pad device with express keys in {INPUT_DIR}"),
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

fn is_pad(device: &RawDevice) -> bool {
    let id = device.input_id();
    let has_buttons = device
        .supported_keys()
        .is_some_and(|keys| (BTN_0..=BTN_9).any(|code| keys.contains(KeyCode(code))));
    matches_pad(device.name(), id.vendor(), id.product(), has_buttons)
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

/// Accepts the tablet pad that carries express keys. Over USB and the bundled dongle it shares the
/// reference vendor and product; over Bluetooth uhid those identifiers are zero, so the pad name
/// keeps the tablet family name and the button capability does the rest.
fn matches_pad(name: Option<&str>, vendor: u16, product: u16, has_buttons: bool) -> bool {
    if !has_buttons {
        return false;
    }
    if vendor == 0x28bd && product == 0x0935 {
        return true;
    }
    name.is_some_and(|name| name.contains("Pad") && (name.contains("Deco") || name.contains("Pen")))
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
    use std::cell::RefCell;

    #[test]
    fn releases_held_buttons_when_reader_stops() {
        let emitted = RefCell::new(Vec::new());
        let sink = |button| emitted.borrow_mut().push(button);
        let mut held = Vec::new();
        for code in [0x100, 0x14b] {
            deliver_button(
                TabletButton {
                    code,
                    pressed: true,
                    time_us: 10,
                },
                &mut held,
                &sink,
            );
        }
        release_buttons(&mut held, &sink);
        let buttons = emitted.borrow();
        let releases: Vec<u16> = buttons
            .iter()
            .filter(|button| !button.pressed)
            .map(|button| button.code)
            .collect();
        assert_eq!(releases, vec![0x100, 0x14b]);
        assert!(held.is_empty());
    }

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

    #[test]
    fn matches_the_deco_pad_over_usb_and_bluetooth() {
        assert!(matches_pad(
            Some("Hanvon Ugee Technology Co.,Ltd Deco LW Pad"),
            0x28bd,
            0x0935,
            true,
        ));
        assert!(matches_pad(Some("Hanvon Ugee Deco LW Pad"), 0, 0, true));
    }

    #[test]
    fn rejects_devices_without_express_keys_or_pad_identity() {
        assert!(!matches_pad(
            Some("Hanvon Ugee Deco LW Pad"),
            0x28bd,
            0x0935,
            false
        ));
        assert!(!matches_pad(Some("SynPS/2 Synaptics TouchPad"), 2, 1, true));
        assert!(!matches_pad(Some("Deco LW Mouse"), 0, 0, true));
        assert!(!matches_pad(None, 0, 0, true));
    }
}
