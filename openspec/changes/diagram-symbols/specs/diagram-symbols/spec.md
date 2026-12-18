# Spec Delta

## Purpose

Give schemas a wider vocabulary of clean shapes and symbols.

## ADDED Requirements

### Requirement: Diagram symbols

The shape selector SHALL offer diamond, parallelogram, hexagon and star. Picking one SHALL replace
the gesture with the matching clean closed shape fitted to its bounds.

#### Scenario: Choose a diamond
- **WHEN** the writer selects Diamond and draws a closed quadrilateral
- **THEN** the page replaces it with a diamond whose points sit at the four bounds midpoints

#### Scenario: Choose a star
- **WHEN** the writer selects Star and draws a glyph
- **THEN** the page replaces it with a five-branch star fitted to the gesture bounds

### Requirement: Automatic symbol recognition

In automatic mode, a closed gesture SHALL be recognised as a diamond, parallelogram, hexagon or
star when its corners and proportions match that symbol, without turning ordinary rectangles,
circles or freehand scribbles into them.

#### Scenario: Recognise a slanted parallelogram
- **WHEN** the writer sketches a quadrilateral with horizontal top and bottom and slanted sides
- **THEN** it becomes a parallelogram rather than a rectangle

#### Scenario: Recognise a hexagon
- **WHEN** the writer sketches a six-sided shape with flat top and bottom and pointed sides
- **THEN** it becomes a hexagon rather than an ellipse

#### Scenario: Recognise a star
- **WHEN** the writer draws a closed five-branch star
- **THEN** it becomes a clean star, while a wobbly rectangle stays a rectangle
