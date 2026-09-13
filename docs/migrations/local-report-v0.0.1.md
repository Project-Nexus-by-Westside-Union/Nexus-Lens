# Local Report v0.0.1

**Status:** Initial renderer implemented in Phase 2 Batch 11

**Package:** `@nexus-lens/local-report@0.0.1`

## Added

- Deterministic static rendering of strictly validated `lens.analysis.v0.1` artifacts.
- Required scope, provenance, completeness, outcome, cost, usage, reliability, latency, finding,
  evidence, guardrail, limitation, privacy, and metric-inventory sections.
- Exact integer, money-micros, ratio, and exact-decimal display without binary floating-point
  analysis math.
- Context-escaped analysis text, inline CSS/SVG, strict CSP, accessible semantic structure, and
  print behavior.
- A 128 MiB renderer-output limit with `LOCAL_REPORT_RESOURCE_LIMIT`.
- A fictional deterministic structural snapshot and hostile-content regression tests.

## Compatibility

The renderer accepts only `lens.analysis.v0.1`. It changes no trace, redaction, analysis,
configuration, analyzer, or rule schema. It has no network requirement and no private Nexus
Platform dependency.

## Privacy and network

The renderer does not read traces or ambient state. It makes no network/model/telemetry call and
creates no filesystem output by itself. The resulting file contains operational aggregates and
identifiers and must still be treated as potentially sensitive local data.

## Rollback

Remove `@nexus-lens/local-report`, the CLI `report` command, the Batch 11 fixtures/tests, and their
documentation. Existing traces and `analysis.json` files remain valid and require no migration.
