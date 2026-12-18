# Proposal

## Why

Automatic shape mode only saw one pen gesture at a time. Arrows drawn the usual way, as a straight
shaft followed by a separate V head, or as an outlined arrow with two parallel shaft sides and a
head, were split into a line and a freehand stroke instead of becoming one arrow.

## What Changes

- A new shape-mode assembly step looks at the current stroke and the previous one or two strokes.
- A straight shaft plus a nearby V or closed head becomes one arrow, in either drawing order.
- Two roughly parallel shaft sides followed by a head become one outlined arrow.
- Composing consumes the replaced strokes as one undo step.

## Capabilities

### Modified Capabilities

- `shapes`: automatic arrow recognition across consecutive strokes.

## Not done

Automatic merging of arbitrary decorative sketches; only clear shaft-and-head arrow geometry is
assembled.
