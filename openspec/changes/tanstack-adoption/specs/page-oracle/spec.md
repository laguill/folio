# Spec Delta

## Purpose

Turns the page's undo and erasing rules into laws that a model can check on its own.

## ADDED Requirements

### Requirement: Undo restores the exact previous strokes

`applyGesture` SHALL return the stroke list that preceded the last effective gesture when asked to
undo, SHALL leave the state untouched when no gesture is left to undo, and SHALL NOT record an undo
step for a gesture that changes nothing. A `@tanstack/oracles` property SHALL check this across
enumerated histories, with a model that restates the rule and does not import production.

#### Scenario: Erase that hits nothing
- **WHEN** the eraser lands where no stroke passes, then the user undoes
- **THEN** the page is unchanged by the eraser, so the undo removes the previous gesture instead

#### Scenario: Undo beyond the oldest snapshot
- **WHEN** more gestures are undone than the history limit keeps
- **THEN** the page keeps the strokes it still has and stops changing

### Requirement: The eraser removes only what it touches

A stroke SHALL be removed exactly when the tip comes within the eraser radius of the drawn line,
including between two sampled points. A `@tanstack/oracles` property SHALL check this with a model
that samples the polyline independently of the production projection.

#### Scenario: Probe between two points
- **WHEN** the tip sits on a long segment, far from both of its endpoints
- **THEN** the stroke is removed

#### Scenario: Probe past the end
- **WHEN** the tip sits beyond an endpoint, outside the radius
- **THEN** the stroke stays
