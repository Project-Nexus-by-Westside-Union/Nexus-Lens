# Initial `lens.analysis.v0.1` Contract Note

- **Package:** `@nexus-lens/report-model`
- **Package version:** `0.0.1`
- **Date:** 2026-09-07
- **Status:** Initial private workspace implementation; no prior artifact contract to migrate

## Implemented surface

- Strict top-level `lens.analysis.v0.1` schema and explicit parser/serializer.
- Exact `bigint` codecs for counts, units, bytes, durations, monetary micros, ratios, and decimal
  significand/scale pairs.
- Explicit unavailable values that remain distinct from zero.
- Fixed six-dimension completeness profile.
- Bounded metrics, findings, evidence references, impact estimates, and limitations.
- Semantic validation for deterministic analysis identity and limitation references.
- Canonical collection ordering and byte-stable golden serialization.
- SHA-256 helpers for redacted trace digest, configuration digest, and analysis ID.

## Compatibility

This initial pre-stable artifact may describe homogeneous `lens.trace.v0.1` or `lens.trace.v0.2`
input. It changes neither trace contract. No analyzer or report currently emits or consumes this
artifact outside package tests; those integrations begin in later batches.

Future breaking shape, meaning, or canonical-order changes require a new analysis schema ID.
Metric formula or finding semantic changes additionally require their owning metric/rule version
change.

## Privacy and operational notes

The digest accumulator must receive redacted canonical events. The helper structurally requires a
validated `TraceEvent` but cannot attest that redaction occurred; the Batch 8 pipeline owns that
enforcement. Analysis artifacts remain potentially sensitive local files even though raw content is
excluded.

## Rollback

Revert the Batch 7 commit or remove `packages/report-model` and its lockfile importer, fixtures, and
documentation entries. Existing trace-schema, reader, redaction, and CLI behavior is unchanged.
