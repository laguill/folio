# Design

## Context

The page codec owns ink. The original PRD describes the first writing loop.
Neither establishes how visual editing should coexist with external vault writers.

## Goals / Non-Goals

Define ownership, failure behavior and the order of experiments. Keep the
notebook manifest, editor dependency selection and runtime work separate.

## Decisions

ADR 0006 assigns each editable source a single role. The constitution records
durable constraints; the roadmap describes evidence for each future feature.
The original PRD retains its historical scope.

## Risks / Trade-offs

A visual editor can rewrite unfamiliar syntax. Require a byte comparison before
selecting a serializer. Keep executable content inert during that test.
