# Standard Rules v0.0.1

**Status:** Initial implementation in Phase 2 Batch 9

**Package:** `@nexus-lens/rules-standard@0.0.1`

**Rule set:** `lens.rules.standard.v0.1`

## Added

- Six deterministic rules: missing outcome, unpriced usage, tool-schema dominance,
  model-mediated polling, retry loop, and fallback thrashing.
- Versioned descriptors with required evidence, severity, ordering dependency, parameters, and safe
  override bounds.
- Stable SHA-256 finding identities, canonical severity/rule/identity ordering, exact observed and
  threshold values, bounded evidence references, recommendations, guardrails, and
  `autoApplied: false`.
- Bounded in-memory groups and evidence with permanent failure poisoning on limit violations.
- Positive, negative, boundary, missing-evidence, non-monotonic-order, resource, configuration,
  determinism, labeled-fixture, and golden-finding tests.

## Defaults

| Rule                              | Default                                                                     |
| --------------------------------- | --------------------------------------------------------------------------- |
| `context.tool_schema_dominance`   | At least `1/4` of context and `10000` tool-schema units                     |
| `workflow.model_mediated_polling` | At least `3` model-mediated polls                                           |
| `reliability.retry_loop`          | At least `3` retries with the same cause and strategy                       |
| `reliability.fallback_thrashing`  | At least `2` fallbacks without acceptance; failed-route reuse also triggers |

The observability rules trigger from evidence presence/absence and have no configurable thresholds.
These defaults are versioned fixture starting points, not universal operational truths.

## Compatibility

The rule package supports homogeneous `lens.trace.v0.1` and `lens.trace.v0.2` streams accepted by
analyzer-core. Evidence only present in v0.2 cannot be inferred from v0.1. Order-dependent rules are
suppressed when the analyzer reports unreliable sequence order. No existing CLI command changed;
the public `analyze` command remains Batch 10.

## Privacy, network, and mutation

Rules consume successful redaction results only, retain identifiers and aggregates needed for
findings, make no network or model calls, and cannot change a runtime or trace. Findings are advisory
and never auto-applied.

## Rollback

Remove `@nexus-lens/rules-standard`, return to the analyzer-core `0.0.1` metric-only configuration,
and omit rule-set versions and findings. No trace or customer-data migration is required.
