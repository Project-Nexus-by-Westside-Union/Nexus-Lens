# Migration Note: `lens.benchmark.suite.v0.1`

- **Contract version:** `lens.benchmark.suite.v0.1`
- **Package:** `@nexus-lens/benchmark-model@0.0.1`
- **Status:** Initial pre-stable contract (Phase 3 / `v0.2.0` target)

## Summary

Introduces the strict JSON benchmark suite specification declaring matched benchmark cases,
candidate configurations, comparison dimensions, guardrails, allowed trace schema versions, and
declared pricing currency.

## Safety and compatibility

- Contains safe metadata and SHA-256 `caseDigest` / `candidateConfigurationDigest` integrity
  values only; raw prompts, case bodies, credentials, and filesystem content paths are excluded.
- Dimension semantic directions are fixed and enforced at parse time.
- Suites require at least 1 case and at least 2 unique candidate configurations.
- Does not alter `lens.trace.v0.1`, `lens.trace.v0.2`, or `lens.analysis.v0.1`.

## Rollback

Remove `@nexus-lens/benchmark-model` and any suite files referencing `lens.benchmark.suite.v0.1`.
Existing trace and analysis artifacts remain unaffected.
