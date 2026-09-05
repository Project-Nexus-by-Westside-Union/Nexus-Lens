# Initial Trace Reader `v0.0.1` Contract Note

**Package:** `@nexus-lens/trace-reader`  
**Date:** 2026-09-03  
**Status:** Initial private workspace implementation; no prior version to migrate

## Added

- Bounded streaming APIs for files and asynchronous byte chunks.
- Stable structured diagnostic codes.
- Iterative resource and prohibited-key validation before canonical schema parsing.
- Exact canonical duplicate detection with a bounded in-memory index.
- Sequential callbacks and exact summary counters.

## Compatibility

The reader accepts `lens.trace.v0.1` events implemented by `@nexus-lens/trace-schema@0.0.1`.
Diagnostic codes and summary field names are pre-stable public contracts. Changes before v1.0 may
be breaking but require updated tests, specifications, and a migration note.

No trace-schema field or schema identifier changed in this batch.
