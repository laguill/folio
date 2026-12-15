# Spec Delta

## Purpose

Defines the desktop drawing tools: persistent ink colour and optional conversion of freehand
gestures into clean geometric shapes.

## ADDED Requirements

### Requirement: The writer chooses a persistent ink colour

The desktop app SHALL offer a palette and a custom colour picker, and every committed stroke SHALL
store the selected `#RRGGBB` colour. Reopening the page SHALL render the same colours.

#### Scenario: Pick a palette colour

- **WHEN** the writer selects a colour and draws a stroke
- **THEN** the stroke uses that colour and the saved page records it

#### Scenario: Use a custom colour

- **WHEN** the writer chooses a colour with the native colour input
- **THEN** subsequent strokes use that colour until another colour is selected

#### Scenario: Reopen coloured ink

- **WHEN** a page containing strokes of different colours is saved and reopened
- **THEN** each stroke keeps its own colour

### Requirement: Shape cleanup is optional

The app SHALL let the writer turn shape cleanup off, and SHALL leave ordinary freehand ink unchanged
when cleanup is off.

#### Scenario: Draw freehand

- **WHEN** shape cleanup is off and the writer sketches a rectangle
- **THEN** the committed stroke keeps the original freehand points

#### Scenario: Keep an unrecognised gesture

- **WHEN** shape cleanup is on but the gesture does not pass a recognition threshold
- **THEN** the committed stroke keeps the original freehand points

### Requirement: Freehand gestures become clean shapes

When shape cleanup is on, the app SHALL recognise rectangles, squares, ellipses, circles, triangles,
lines and arrows on pen-up. The writer SHALL also be able to request one of these shapes explicitly.

#### Scenario: Sketch a square

- **WHEN** the writer draws a closed four-corner gesture with a near-square aspect ratio
- **THEN** a square with equal sides replaces the freehand stroke

#### Scenario: Sketch an ellipse or a circle

- **WHEN** the writer draws a closed smooth gesture
- **THEN** an ellipse replaces it, or a circle when the aspect ratio is near one

#### Scenario: Draw an arrow

- **WHEN** the writer draws an arrow gesture, or selects the arrow shape and draws from tail to tip
- **THEN** the committed stroke has a straight shaft and an arrowhead at the endpoint

#### Scenario: Force a shape

- **WHEN** the writer selects a shape explicitly and draws a gesture
- **THEN** the requested geometry is used even when automatic recognition would choose another
  shape