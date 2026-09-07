# Redaction `v0.0.2` Migration Note

**Package:** `@nexus-lens/redaction`  
**Policy:** `lens.redaction.v0.2`  
**Date:** 2026-09-06  
**Status:** Implemented in Batch 6

## Changes

- Adds structural payload allowlists for all eleven v0.2-only events.
- Preserves bounded canonical arrays for route reason codes and correction quality labels.
- Continues to sanitize outcome evidence references and namespaced extensions.
- Accepts and emits validated v0.1 or v0.2 events without changing their schema version.

Credential/content removal, residual-secret failure, identifier modes, exact summaries, and
no-network behavior are unchanged. The policy version changed because the set of canonical payload
fields that may survive filtering expanded.

## Compatibility and rollback

v0.1 canonical event output remains byte-identical even though summaries now report policy v0.2.
Pin package/policy `0.0.1`/`lens.redaction.v0.1` for the old summary identifier; it cannot process
v0.2-only events.
