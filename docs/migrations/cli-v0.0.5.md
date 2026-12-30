# Migration Note: `@nexus-lens/cli@0.0.5`

- **Package version:** `@nexus-lens/cli@0.0.5`
- **Target milestone:** Phase 3 / `v0.2.0`

## Summary

Adds local import-only benchmark comparison subcommands:

- `nexus-lens benchmark validate <suite.json> [--json]`
- `nexus-lens benchmark compare <suite.json> --runs <run-set.json> --out <comparison.json> [--force] [--json]`
- `nexus-lens benchmark report <comparison.json> --out <report.html> [--force] [--json]`

## Compatibility and safety

- Existing `validate`, `redact`, `analyze`, and `report` commands keep their contracts, exit codes,
  and safe atomic publication semantics.
- `benchmark run`, recursive folder discovery, and networked graders remain unrecognized commands.
- `benchmark compare` enforces normalized relative POSIX `analysisRef` containment beneath the
  run-set directory real path, rejects symlink escapes and source/output identity collisions, caps
  each analysis artifact at 64 MiB and total imported bytes at 1 GiB, and publishes atomically via
  owner-only temporary files.
- Because `@nexus-lens/analyzer-core` moved to `0.0.3` (`analyzerVersion: 0.2.0`), `analyze` emits
  the additive correction-duration metrics and a updated deterministic `analysisId`.

## Rollback

Revert `@nexus-lens/cli` to `0.0.4`. Existing traces, analyses, and HTML reports remain valid.
