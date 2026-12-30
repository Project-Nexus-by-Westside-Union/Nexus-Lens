# Migration Note: `lens.benchmark.comparison.v0.1`

- **Contract version:** `lens.benchmark.comparison.v0.1`
- **Package:** `@nexus-lens/benchmark-model@0.0.1`
- **Status:** Initial pre-stable contract (Phase 3 / `v0.2.0` target)

## Summary

Introduces the deterministic machine-readable benchmark comparison artifact produced by
`@nexus-lens/benchmark-core` and consumed by `@nexus-lens/local-report`.

## Safety and compatibility

- Uses `sourceObservedThrough` rather than wall-clock timestamps; identical canonical suite and run
  identities yield byte-identical JSON.
- Reports exact `bigint`, rational, and exact-decimal aggregates, per-case breakdowns, guardrail
  evaluations, descriptive uncertainty, explicitly unavailable inferential confidence intervals,
  and exact Pareto frontier membership (`selectionPolicy: "non_dominated_set_only"`,
  `autoApplied: false`).
- Excludes filesystem paths, hostnames, usernames, credentials, and raw case content.

## Rollback

Remove `@nexus-lens/benchmark-model` and derived comparison artifacts. Source analysis artifacts
remain untouched.
