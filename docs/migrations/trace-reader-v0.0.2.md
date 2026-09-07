# Trace Reader `v0.0.2` Migration Note

**Package:** `@nexus-lens/trace-reader`  
**Date:** 2026-09-06  
**Status:** Implemented in Batch 6

## Changes

- Accepts homogeneous `lens.trace.v0.1` or `lens.trace.v0.2` JSONL input.
- Adds terminal diagnostic `SCHEMA_MIXED_TRACE_VERSION` at `schemaVersion` when a file changes
  supported minor version after its first accepted event.
- Retains all Phase 1 byte, line, structure, diagnostic, duplicate, and callback bounds.

The first accepted canonical event establishes the file version. Invalid lines before that event do
not establish a version. The version-mismatching record is rejected and is never delivered to
`onEvent`.

## Compatibility and rollback

Existing v0.1-only files retain their event callbacks, canonical digests, and summaries. Consumers
that cannot handle the new diagnostic may pin `0.0.1`; in that case they must also supply v0.1 input.
