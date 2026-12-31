# Velka PRD, v1

Status: draft, decided 2026-12-13. Supersedes nothing. The constitution still wins on every rule.

This PRD covers the initial writing loop. See the [document roadmap](roadmap.md)
for the subsequent knowledge workspace and publication goals.

## Problem

Handwriting is how the owner thinks, but paper does not reopen, search or travel between a Linux
laptop and a Windows machine. Screen tablets feel disconnected: the stroke lags behind the pen and
the hand stops trusting the tool. Existing notebooks either lock notes into a proprietary canvas or
require an account.

## Who

One user: the owner. Solo, offline, on a Lenovo X1 with a 4K screen and a stylus. Linux and Windows.

## Promise

The stroke leaves the pen tip. If that sensation fails, nothing else in the product compensates.
The writing experience is the product; the vault export is a consequence.

## v1 scope

One page. Write on it with the stylus, save it to a plain file, reopen it identical.

In scope:

- a single page with pressure and tilt reaching the canvas;
- saving and reopening without loss, on Linux and Windows;
- a documented file format that stays readable without Velka.

## Success criteria

1. **Perceived latency.** Stylus event to the pixel changing on screen, measured on the X1 at
   3840x2160 with the protocol in `docs/perf.md`. The threshold is calibrated on the owner's
   sensation against paper during F1.2, then frozen. It cannot exceed 40 ms perceived: beyond that,
   a stroke no longer seems to follow the tip.
2. **Regularity.** No more than 1% dropped frames during continuous writing.
3. **Fidelity.** Pressure and tilt visibly change the stroke, on both operating systems.
4. **Persistence.** A saved page reopens identically; an unreadable file is never overwritten.
5. **No lock-in.** The page file can be read and exported without running Velka.

## Non-goals for v1

- notebooks, multiple pages, sections, navigation;
- OCR, text recognition, search;
- export commands (the format stays exportable, the buttons come later);
- sync, account, authentication, mobile;
- plugins, themes, marketplace.

Each of these becomes a later change. None of them may shape the v1 architecture.

## Risks

- **WebKitGTK at 4K.** Tauri on Linux renders through WebKitGTK, which may not hold the latency
  budget on this GPU. ADR 0002 states that a failed F1.2 reopens the shell decision.
- **No reference device.** The owner has neither a reMarkable nor a drawing tablet, so the target is
  calibrated against paper and the owner's judgement, not copied from a marketed figure.
- **Cross-platform input.** Pressure and tilt are reported differently by Linux and Windows; the
  core must not assume either.
- **Scope creep.** A notebook is the natural next want. It waits.

## Open questions

- Does the X1 stylus report tilt, or only pressure? Answered by F1.2 on the real machine.
- Which file format carries the page: a documented binary, or JSON plus stroke data? Decided in the
  storage change, not here.
