# Initial `lens.trace.v0.1` Contract Note

**Package:** `@nexus-lens/trace-schema`  
**Package version:** `0.0.1`  
**Date:** 2026-09-02  
**Status:** Initial pre-stable implementation; no prior contract to migrate

## Implemented surface

The first implementation accepts six strict canonical events:

- `session.started`
- `request.completed`
- `tool.call_completed`
- `execution.completed`
- `result.accepted`
- `outcome.recorded`

The broader event registry in the trace specification is reserved. Unsupported event types fail
validation until a future implementation adds their payload schema and fixtures.

## Boundary behavior

- Large integers, counts, durations, byte values, sequence values, and cost micros cross JSON as
  canonical non-negative decimal strings and become `bigint` internally.
- Exact outcome values and quality scores become a significand-plus-scale representation; no binary
  floating-point conversion is used.
- Missing provider cost remains absent. Explicit zero cost remains `0n`.
- `adapterVersion` requires SemVer. `runtimeVersion` accepts a bounded vendor-defined string.
- Canonical envelope and payload objects are strict.
- Optional extensions require namespaced top-level keys and reject dangerous object keys.
- Canonical serialization returns decimal strings and validates the result before emission.

## Compatibility warning

This contract is pre-stable. Breaking changes are allowed before v1.0 but require updated fixtures,
tests, specification text, and a new migration note. Consumers should pin the package and declare
the exact trace schema they accept.
