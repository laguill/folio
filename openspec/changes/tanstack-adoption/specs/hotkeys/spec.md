# Spec Delta

## Purpose

One declared place for the notebook's shortcuts, correct on every keyboard layout.

## ADDED Requirements

### Requirement: Shortcuts are declared, not matched by hand

The notebook SHALL bind save, open, undo, Escape, paper-only, pen and eraser through
`useHotkeys` from `@tanstack/react-hotkeys`, using `Mod+` for the platform chord and single-letter
tool keys. It SHALL NOT match `event.key` in a hand-written listener.

#### Scenario: Save on any layout
- **WHEN** the user presses Ctrl+S (Cmd+S on macOS) with the notebook focused
- **THEN** the page is saved, whatever the active keyboard layout

#### Scenario: Single-letter tool keys stay out of inputs
- **WHEN** focus is in a text field and the user types `p` or `e`
- **THEN** the tool does not change

#### Scenario: Escape leaves paper-only
- **WHEN** the notebook is in paper-only mode and the user presses Escape
- **THEN** the bars come back
