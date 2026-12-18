# Spec Delta

## Purpose

Recognise arrows drawn with more than one pen stroke.

## ADDED Requirements

### Requirement: Multi-stroke arrow assembly

In automatic shape mode, a straight shaft stroke and a separate head stroke SHALL be combined into
one arrow when the head sits at the forward end of the shaft with wings on both sides. The same
SHALL hold when the head is drawn before the shaft, and for an outlined arrow made of two parallel
shaft sides followed by a head. One undo SHALL restore the replaced strokes.

#### Scenario: Shaft then V head
- **WHEN** the writer draws a shaft and then a V head near its tip
- **THEN** the page replaces both strokes by one arrow

#### Scenario: Outlined arrow
- **WHEN** the writer draws two parallel shaft sides and then the head
- **THEN** the page replaces the three strokes by one arrow

#### Scenario: Undo a composed arrow
- **WHEN** the writer undoes right after the head stroke completes
- **THEN** the strokes from before the head are restored
