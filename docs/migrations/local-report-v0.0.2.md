# Migration Note: `@nexus-lens/local-report@0.0.2`

- **Package version:** `@nexus-lens/local-report@0.0.2`
- **Analysis renderer version:** `0.1.0` (unchanged)
- **Comparison renderer version:** `0.1.0` (initial)

## Summary

Adds `renderBenchmarkComparisonReport` and `renderBenchmarkComparisonReportJsonText` for strict
`lens.benchmark.comparison.v0.1` artifacts. Uses the same script-free CSP (`script-src 'none'`),
contextual HTML escaping, inline CSS/SVG, print stylesheet, and 128 MiB output limit as the Phase 2
analysis report.

## Compatibility

- Existing `renderLensReport` and `renderLensReportJsonText` output for `lens.analysis.v0.1` is
  byte-for-byte unchanged.

## Rollback

Remove `comparison-renderer.ts` and revert `@nexus-lens/local-report` to `0.0.1`.
