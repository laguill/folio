# Design

## Context
The tablet reader delivers edges separately from WebKit pointer coordinates. A side button may also generate a mouse event.

## Goals / Non-Goals
Keep gestures local to the pointer and preserve explicit assignments. No system driver changes.

## Decisions
Track the last client coordinates outside React state. Clamp a modal ring inside the window. Map stylus 2 to the ring and keys 2 and 3 to cycling on fresh profiles. Keep the existing action dispatcher. Store brush identity in v4 and retain the original versions for old ink.

## Risks / Trade-offs
Stylus echoes can erase ink. Intercept side clicks for assigned commands and verify physical event ordering on the reference tablet. Composite translucent highlighter paths once per gesture.
