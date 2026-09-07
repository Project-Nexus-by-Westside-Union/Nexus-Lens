# CLI `v0.0.2` Migration Note

**Package:** `@nexus-lens/cli`  
**Version:** `0.0.2`  
**Date:** 2026-09-06  
**Status:** Implemented in Batch 6

## Changes

- `validate` and `redact` accept homogeneous `lens.trace.v0.1` or `lens.trace.v0.2` input.
- Mixed supported minor versions fail with exit code `1` and
  `SCHEMA_MIXED_TRACE_VERSION`.
- JSON summaries report `lens.redaction.v0.2`.
- `--version` reports `0.0.2`.

Commands, flags, exit-code meanings, atomic output protocol, path-free diagnostics, and no-network
behavior are unchanged. `analyze` and `report` are still not implemented.

## Rollback

Pin CLI `0.0.1` and provide v0.1-only input. A failed v0.2 or mixed-version redaction does not
publish or replace an output file.
