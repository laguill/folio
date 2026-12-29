//! Flatpak updates are deployments. Never replace or restart the running executable.
use gio::{
    DBusCallFlags, DBusConnection, DBusSignalFlags,
    glib::{self, ToVariant, VariantDict},
};
use std::cell::{Cell, RefCell};
use tauri::{AppHandle, Emitter};

const PORTAL: &str = "org.freedesktop.portal.Flatpak";
const MONITOR: &str = "org.freedesktop.portal.Flatpak.UpdateMonitor";
const PATH: &str = "/org/freedesktop/portal/Flatpak";

// All calls and signal callbacks run on the GTK main context. Retain the same
// bus connection: the portal associates the monitor with the sandbox sender.
thread_local! {
    static HANDLE:RefCell<Option<Monitor>>=const{RefCell::new(None)};
    static TIMEOUT:RefCell<Option<glib::SourceId>>=const{RefCell::new(None)};
    static BUSY:Cell<bool>=const{Cell::new(false)};
    static GENERATION:Cell<u64>=const{Cell::new(0)};
    static DEPLOYED:Cell<bool>=const{Cell::new(false)};
}

struct Monitor {
    bus: DBusConnection,
    path: String,
    subscription: gio::SignalSubscriptionId,
}

fn disconnect() {
    if let Some(monitor) = HANDLE.take() {
        monitor.bus.signal_unsubscribe(monitor.subscription);
        glib::MainContext::default().spawn_local(async move {
            let _ = monitor
                .bus
                .call_future(
                    Some(PORTAL),
                    &monitor.path,
                    MONITOR,
                    "Close",
                    None,
                    None,
                    DBusCallFlags::NONE,
                    5000,
                )
                .await;
        });
    }
}

fn report(app: &AppHandle, state: &str) {
    let _ = app.emit("flatpak-update", state);
}

fn finish(app: &AppHandle, state: &str) {
    if let Some(timer) = TIMEOUT.take() {
        timer.remove()
    }
    BUSY.set(false);
    if state == "installed" {
        DEPLOYED.set(true)
    }
    report(
        app,
        if state == "current" && DEPLOYED.get() {
            "installed"
        } else {
            state
        },
    );
}

fn deployment(running: &str, local: &str, remote: &str) -> &'static str {
    DEPLOYED.set(local != running);
    if remote != local && remote != running {
        "update"
    } else if local != running {
        "installed"
    } else {
        "current"
    }
}

fn signal(app: &AppHandle, name: &str, params: &glib::Variant) {
    if params.type_().as_str() != "(a{sv})" {
        return;
    }
    let info = VariantDict::new(Some(&params.child_value(0)));
    match name {
        "UpdateAvailable" => {
            let get = |key| info.lookup::<String>(key).ok().flatten();
            if let (Some(running), Some(local), Some(remote)) = (
                get("running-commit"),
                get("local-commit"),
                get("remote-commit"),
            ) {
                match deployment(&running, &local, &remote) {
                    "update" => request(app.clone()),
                    state => report(app, state),
                }
            }
        }
        "Progress" => match info.lookup::<u32>("status").ok().flatten() {
            Some(1) => finish(app, "current"),
            Some(2) => finish(app, "installed"),
            Some(3) => finish(app, "failed"),
            _ => {}
        },
        _ => {}
    }
}

async fn connect(app: AppHandle) -> Result<Monitor, glib::Error> {
    let bus = gio::bus_get_future(gio::BusType::Session).await?;
    let options = VariantDict::new(None);
    let reply = bus
        .call_future(
            Some(PORTAL),
            PATH,
            PORTAL,
            "CreateUpdateMonitor",
            Some(&(options,).to_variant()),
            Some(glib::VariantTy::new("(o)").unwrap()),
            DBusCallFlags::NONE,
            15000,
        )
        .await?;
    let path = reply.child_value(0).str().unwrap().to_owned();
    let subscription = bus.signal_subscribe(
        Some(PORTAL),
        Some(MONITOR),
        None,
        Some(&path),
        None,
        DBusSignalFlags::NONE,
        move |_, _, _, _, name, params| signal(&app, name, params),
    );
    Ok(Monitor {
        bus,
        path,
        subscription,
    })
}

async fn update(app: AppHandle) -> Result<(), glib::Error> {
    let existing =
        HANDLE.with_borrow(|slot| slot.as_ref().map(|m| (m.bus.clone(), m.path.clone())));
    let (bus, path) = match existing {
        Some(handle) => handle,
        None => {
            let handle = connect(app).await?;
            let pair = (handle.bus.clone(), handle.path.clone());
            HANDLE.replace(Some(handle));
            pair
        }
    };
    // The method only acknowledges the request; Progress reports its outcome.
    bus.call_future(
        Some(PORTAL),
        &path,
        MONITOR,
        "Update",
        Some(&("", VariantDict::new(None)).to_variant()),
        None,
        DBusCallFlags::NONE,
        15000,
    )
    .await?;
    Ok(())
}

fn active(id: u64) -> bool {
    BUSY.get() && GENERATION.get() == id
}

pub fn request(app: AppHandle) {
    if BUSY.replace(true) {
        report(&app, "checking");
        return;
    }
    let id = GENERATION.get().wrapping_add(1);
    GENERATION.set(id);
    report(&app, "checking");
    glib::MainContext::default().spawn_local(async move {
        let result = update(app.clone()).await;
        // A terminal signal may arrive before the method acknowledgement.
        if !active(id) {
            return;
        }
        if let Err(error) = result {
            eprintln!("Flatpak update: {error}");
            disconnect();
            finish(&app, "failed");
        } else {
            let timer = glib::timeout_add_seconds_local_once(900, move || {
                if !active(id) {
                    return;
                }
                TIMEOUT.take();
                disconnect();
                finish(&app, "failed");
            });
            TIMEOUT.replace(Some(timer));
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn distinguishes_installed_and_remote_updates() {
        assert_eq!(deployment("a", "a", "a"), "current");
        assert_eq!(deployment("a", "a", "b"), "update");
        assert_eq!(deployment("a", "b", "b"), "installed");
        assert_eq!(deployment("a", "b", "c"), "update");
        assert!(DEPLOYED.get());
        assert_eq!(deployment("a", "a", "a"), "current");
        assert!(!DEPLOYED.get());
    }

    #[test]
    fn late_acknowledgements_cannot_arm_a_different_timeout() {
        BUSY.set(true);
        GENERATION.set(2);
        assert!(!active(1));
        assert!(active(2));
        BUSY.set(false);
        assert!(!active(2));
    }
    #[test]
    fn portal_parameters_match_the_dbus_interface() {
        assert_eq!(
            (VariantDict::new(None),).to_variant().type_().as_str(),
            "(a{sv})"
        );
        assert_eq!(
            ("", VariantDict::new(None)).to_variant().type_().as_str(),
            "(sa{sv})"
        );
    }
}
