# Analyzer Core v0.0.1

**Status:** Initial implementation in Phase 2 Batch 8

**Package:** `@nexus-lens/analyzer-core@0.0.1`

## Added

- A bounded synchronous streaming reducer whose public input is a successful redaction result.
- Deterministic `lens.analysis.v0.1` production with trace, configuration, and analysis identity.
- Homogeneous `lens.trace.v0.1` and `lens.trace.v0.2` support.
- Exact counts, units, bytes, rational ratios, money micros, outcome decimals, and nearest-rank p50/
  p95 durations.
- Runtime/provider/model/request-class request groups and currency-separated observed costs.
- Lifecycle, usage, pricing, outcome, quality, and routing completeness profiles.
- Non-monotonic sequence limitations without reordering the input.
- Explicit event/entity/group/sample limits that fail closed without dropping data.

## Compatibility

No trace, analysis, configuration, redaction, or CLI schema ID changed. The CLI's internal trace
pipeline callback now returns the already-redacted internal event and its canonical JSON together,
so later analysis does not parse emitted JSON a second time. This is not a command-line contract
change; `validate` and `redact` behavior and output remain compatible.

Batch 8 accepts only an empty rule configuration. Rule execution begins in a later batch.

## Metric semantics

- Missing pricing, outcome evidence, duration samples, or denominators produces an explicit
  unavailable metric rather than zero.
- Explicit zero cost remains available zero.
- Per-task/per-accepted-result economics require complete single-currency request pricing.
- Per-outcome economics additionally require one comparable outcome type/unit group and a positive
  outcome value.
- Failed request events count toward request and pricing eligibility but not usage observation
  because the current trace contract does not attach unit counts to failures.

## Rollback

Remove `packages/analyzer-core`, this migration note, the workspace lockfile importer, and the
Batch 8 documentation updates. Restore the CLI pipeline callback to its prior canonical-text/line
signature and restore the `redact` command callback. No stored artifact migration or data rollback
is required because Batch 8 adds no CLI command and writes no analysis file.
