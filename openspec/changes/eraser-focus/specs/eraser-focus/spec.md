# Spec Delta

## Purpose

Keep writing focused and make erasing precise with a stylus.

## ADDED Requirements

### Requirement: Partial stroke erasing

The eraser SHALL remove only the part of each stroke within its radius of the tip trail and SHALL
leave the remaining pieces as strokes of the same colour. A single drag SHALL be one undo step.

#### Scenario: Cut the middle of a line
- **WHEN** the eraser crosses the middle of a stroke
- **THEN** the stroke is replaced by the two pieces on either side of the eraser tip

#### Scenario: Undo an eraser drag
- **WHEN** the writer undoes after one eraser drag
- **THEN** the original stroke is restored in one step

### Requirement: Stylus button erasing

Holding a stylus side button or eraser button SHALL erase while held without changing the selected
pen tool, and releasing it SHALL resume writing.

#### Scenario: Hold the side button and drag
- **WHEN** the writer holds a stylus button and drags across a stroke
- **THEN** only the covered part is erased and the next pen contact writes again

### Requirement: Paper-only focus fills the viewport

Hiding every bar SHALL give the workspace and page the whole viewport, including an infinite page
that resizes to fill it.

#### Scenario: Enter paper-only mode
- **WHEN** the writer activates Paper only
- **THEN** the bars are hidden and the page fills the available viewport
