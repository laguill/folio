# Spec Delta

## Purpose

Defines the desktop visual shell and the boundary between decorative motion and the writing surface.

## ADDED Requirements

### Requirement: The shell uses the Aceternity visual language

The app SHALL use Aceternity-derived beam and hover-border components, adapted to the existing CSS
tokens, for its header and primary actions.

#### Scenario: Open the app

- **WHEN** the desktop window renders
- **THEN** the header shows the animated beam treatment and the toolbar and writing sheet use the
  glass and framed surfaces

#### Scenario: Trigger a primary action

- **WHEN** the user hovers or focuses the Save action or the update action
- **THEN** the Aceternity hover-border treatment is visible without changing the action's meaning

### Requirement: Decoration stays outside the ink path

Decorative animation SHALL NOT attach pointer handlers to the canvas, change its coordinates, or
move pointer samples into React state.

#### Scenario: Draw while the header animates

- **WHEN** the writer draws on the page
- **THEN** the live stroke still follows the existing imperative canvas path

#### Scenario: Reduced motion

- **WHEN** the operating system requests reduced motion
- **THEN** decorative beams stop or reduce their animation and all tools remain usable