# Proposal

## Why

Sketches need more than boxes and circles: flowcharts use diamonds, input/output parallelograms
and preparation hexagons, and diagrams often call for a star. Recognizing these shapes and
building them from clean geometry makes schemas look intentional without extra tools.

## What Changes

- Add `diamond`, `parallelogram`, `hexagon` and `star` to the explicit shape selector.
- Build each from the gesture bounds with clean, closed geometry.
- Recognize them in automatic mode when the sketch matches their topology and proportions.
- Keep the existing arrow and freehand fallbacks intact.

## Capabilities

### Modified Capabilities

- `shapes`: diagram symbol generation and automatic recognition.

## Not done

Connectors anchored to shape ports, container grouping, and freehand text labels.
