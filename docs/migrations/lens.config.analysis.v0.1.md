# Initial `lens.config.analysis.v0.1` Contract Note

- **Package:** `@nexus-lens/report-model`
- **Package version:** `0.0.1`
- **Date:** 2026-09-07
- **Status:** Initial private workspace implementation; no prior configuration contract to migrate

## Implemented surface

- Versioned analyzer configuration envelope.
- Redaction-policy provenance.
- Sorted unique enabled-rule list.
- Sorted unique, exact rule-parameter values.
- Hard-bounded limits for metrics, findings, limitations, and evidence references.
- Canonical serialization and deterministic configuration digest.

Rule parameters may target only enabled rules. Empty enabled-rule and parameter lists are valid for
the metric-only Batch 8 analyzer. The six approved rule identifiers appear only in synthetic
fixtures; rule logic and threshold enforcement remain Batch 9 work.

## Compatibility

This pre-stable configuration contract is independent of Phase 3 configuration comparison. It does
not select a runtime, call a model, modify a route, or auto-apply a recommendation. Any breaking
field, parameter-value, ordering, or digest semantic change requires a new configuration schema ID
and migration note.

## Rollback

Revert the Batch 7 commit or remove the report-model package and configuration fixtures. No existing
CLI configuration file or operator artifact is rewritten.
