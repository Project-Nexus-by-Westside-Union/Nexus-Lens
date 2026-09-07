# `lens.trace.v0.2` Migration Note

**Package:** `@nexus-lens/trace-schema`  
**Package version:** `0.0.2`  
**Date:** 2026-09-06  
**Status:** Implemented in Batch 6

## Added

`lens.trace.v0.2` retains the v0.1 envelope and six original payload contracts, then adds exactly:

- `task.completed`, `task.failed`
- `request.failed`, `execution.failed`
- `context.measured`, `tool.catalog_loaded`
- `retry.started`, `route.selected`
- `fallback.started`, `fallback.completed`
- `result.corrected`

All counts, durations, units, retry/fallback ordinals, and cost micros remain canonical decimal
strings in JSON and exact `bigint` values internally. `request.failed` uses the same all-or-none
cost/currency/pricing-version contract as `request.completed`.

## Compatibility

- v0.1 parsing, internal conversion, and serialization remain supported.
- New events are invalid under `lens.trace.v0.1`.
- Unknown events and unknown canonical fields remain invalid.
- Namespaced `extensions` remain the only forward-extension surface.
- One JSONL file must use one schema version. The reader rejects mixed v0.1/v0.2 files.

## Producer migration

Producers that need the new evidence should emit a homogeneous `lens.trace.v0.2` file and may also
emit the six inherited events with the v0.2 schema identifier. Producers that do not need the new
events may remain on v0.1. Never change only the schema label on an unvalidated source export.

## Consumer migration

Consumers may pin v0.1 behavior or upgrade to package `0.0.2` to accept either homogeneous version.
They must branch on `schemaVersion` and must not assume a v0.2-only event exists in v0.1.

## Rollback

Pin `@nexus-lens/trace-schema@0.0.1` and supply a v0.1-only file. Preserve any v0.2 source separately;
there is no automatic down-conversion because it would discard explicit evidence.
