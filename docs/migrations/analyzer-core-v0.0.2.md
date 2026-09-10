# Analyzer Core v0.0.2

**Status:** Rule-set extension implemented in Phase 2 Batch 9

**Package:** `@nexus-lens/analyzer-core@0.0.2`

## Added

- A synchronous rule-set plugin interface that receives the same successful redaction results as
  the core reducer.
- Exact configuration-to-plugin rule-ID alignment checks at construction.
- Canonically ordered, unique rule-set versions in deterministic analysis identity.
- Finding ownership checks, aggregate finding limits, and per-finding evidence limits.
- Failure poisoning during rule consumption and finalization.

## Compatibility

Metric-only callers remain compatible: omit `ruleSets` and use the default empty rule configuration.
Callers with enabled rules must now provide rule sets whose combined IDs exactly equal the configured
IDs. No trace, redaction, analysis, or configuration schema identifier changed.

`analyzer-core` remains unaware of standard rule semantics. It validates the plugin boundary and
assembles validated `lens.analysis.v0.1`; `@nexus-lens/rules-standard` owns the first rule set.

## Security and privacy

Rule plugins receive only already-redacted internal events. The extension adds no file, network,
telemetry, model, or persistence behavior. A plugin error permanently poisons the analysis instance
so callers cannot publish a partial result.

## Rollback

Pin `@nexus-lens/analyzer-core` to `0.0.1`, remove non-empty rule configuration and `ruleSets`, and
continue metric-only in-process analysis. No data rollback is needed because Batch 9 adds no public
CLI command or persisted artifact workflow.
