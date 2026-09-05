# CLI v0.0.1 implementation note

**Package:** `@nexus-lens/cli`  
**Version:** `0.0.1`  
**Status:** Initial private workspace implementation; no prior version to migrate

## Implemented surface

- Added the provisional `nexus-lens` executable.
- Added `validate <file>` with JSON output and a bounded `--max-errors` option.
- Added `redact <file> --out <path>` with `--force` and JSON output.
- Established exit codes 0–4 for success, validation, security, I/O, and resource failure.
- Applied redaction during validation as well as output generation.
- Added safe path/file-identity rejection for source overwrite attempts.
- Added exclusive sibling temporary writes, flush/close, atomic publication, and scoped cleanup.
- Added exact decimal-string serialization for bigint counters.

## Compatibility notes

This is the first CLI contract, so there is no migration action. The package remains private and the
product name remains provisional. `analyze`, `report`, `benchmark`, `doctor`, adapters, and keyed
pseudonymization are not accepted commands in this version.

## Security notes

Diagnostics and JSON summaries omit file paths, raw input, rejected values, and secret matches. A
failed redaction publishes no new artifact, and `--force` does not replace an existing destination
until the complete new artifact has been flushed and closed.

## Rollback

Remove `apps/cli`, remove its workspace lockfile importer and root `lens` script, and revert the
Batch 4 documentation changes. Trace schema, reader, redaction package, fixtures, and source traces
remain unchanged.
