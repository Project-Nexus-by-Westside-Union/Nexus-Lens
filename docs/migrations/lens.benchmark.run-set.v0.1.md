# Migration Note: `lens.benchmark.run-set.v0.1`

- **Contract version:** `lens.benchmark.run-set.v0.1`
- **Package:** `@nexus-lens/benchmark-model@0.0.1`
- **Status:** Initial pre-stable contract (Phase 3 / `v0.2.0` target)

## Summary

Introduces the strict local import manifest mapping each `(caseId, configurationId, repetition)`
cell of a benchmark suite to an explicit, normalized relative POSIX path (`analysisRef`) pointing
to a `lens.analysis.v0.1` artifact.

## Safety and compatibility

- Prohibits absolute paths, `..`, `.`, empty segments, backslashes, NUL bytes, and URL schemes.
- Requires explicit cell enumeration; no recursive folder discovery or globbing is performed.
- Local `analysisRef` paths are excluded from `runSetDigest` and from `comparison.json`.

## Rollback

Remove `@nexus-lens/benchmark-model` and run-set manifest files. Source analysis artifacts remain
untouched.
