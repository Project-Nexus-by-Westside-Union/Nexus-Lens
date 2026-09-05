# Initial Redaction v0.0.1 Contract Note

**Package:** @nexus-lens/redaction  
**Policy:** lens.redaction.v0.1  
**Date:** 2026-09-05  
**Status:** Initial private workspace implementation; no prior version to migrate

## Added

- Ordered canonical structural allowlisting.
- Recursive credential/content removal within namespaced extensions.
- Default correlation-ID preservation and optional nullable-ID removal.
- Strong residual-secret detection with fail-closed safe errors.
- Count-only entropy warnings and exact summary codecs.
- A protected key-source contract for deferred HMAC-SHA256 pseudonymization.

## Compatibility

The package accepts and emits lens.trace.v0.1 events implemented by
@nexus-lens/trace-schema version 0.0.1. It changes no trace field, schema identifier, or trace-reader
diagnostic. Redaction codes, policy modes, and summary field names are pre-stable contracts.
Changes before v1.0 may be breaking but require updated tests, specifications, fixtures, and a
migration note.

## Pseudonymization decision

No approved Phase 1 field currently requires keyed pseudonymization. The package therefore defines
only a key-file/protected-provider HMAC-SHA256 configuration boundary and fails closed when it is
requested. It does not accept literal keys, public salts, trace-derived salts, or deterministic
public substitutes for a protected secret.
