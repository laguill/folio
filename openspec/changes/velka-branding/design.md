# Branding and compatibility

## Context

The Rust package `velka` is already published, and Velka is used by mobile
apps. GitHub renamed the repository to `laguill/velka`. The new Tauri ID affects
native config and app data locations.

## Goals / Non-Goals

Make the desktop and docs identifiable as Velka, retain `.folio` and preference
compatibility, and state install migration honestly. Do not rewrite history,
publish crates or silently move user documents.

## Decisions

Use `@velka/desktop` and Cargo package `velka-app`; keep `folio-core` and
`folio-pen`. Use Tauri ID and Flatpak ID `com.laguill.velka`. New Flatpak IDs
coexist with the old package, so the old install can remain until verification.
Expose `velka-app` as the native executable through Tauri's main binary name.

The updater feed follows the renamed repository. The release job publishes
both `velka.flatpakrepo` and the historical `folio.flatpakrepo` alias.

## Risks / Trade-offs

Existing app data is not automatically migrated. Files explicitly saved in a
chosen folder remain untouched. The Tauri Windows installer upgrade behavior
under a new identifier must be tested before release.
