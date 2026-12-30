# Migration Note: `@nexus-lens/analyzer-core@0.0.3` (`analyzerVersion: 0.2.0`)

- **Package version:** `@nexus-lens/analyzer-core@0.0.3`
- **Analyzer version:** `0.2.0`
- **Analysis contract:** `lens.analysis.v0.1` (unchanged)

## Summary

Adds deterministic human-correction duration and acceptance-after-correction metrics needed for
Phase 3 human-correction-aware unit economics:

- `activity.results_accepted_after_correction` (`count`)
- `duration.correction.total_ms` (`duration_ms` on `lens.trace.v0.2`; `unavailable` with
  `duration.correction_not_observed` on `lens.trace.v0.1`)
- `duration.correction.median_ms` (`duration_ms` when corrections occurred; `unavailable`
  otherwise)
- `duration.correction.p95_ms` (`duration_ms` when corrections occurred; `unavailable` otherwise)

## Compatibility

- `lens.analysis.v0.1` remains unchanged; existing `0.1.0` analysis artifacts continue to parse and
  render identically.
- Because `analyzerVersion` changes from `0.1.0` to `0.2.0`, newly analyzed traces receive a new
  deterministic `analysisId`, preventing silent mixing with `0.1.0` artifacts in benchmark
  comparisons.
- In benchmark comparisons that import older `0.1.0` analyses, `human_correction_time_ms` is
  reported explicitly as `unavailable` rather than zero.

## Rollback

Pin `@nexus-lens/analyzer-core` to `0.0.2` (`analyzerVersion: 0.1.0`) and restore the previous
Phase 2 golden analysis fixture. Source traces require no changes.
