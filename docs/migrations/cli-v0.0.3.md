# CLI v0.0.3

**Status:** Analyze command implemented in Phase 2 Batch 10

**Package:** `@nexus-lens/cli@0.0.3`

## Added

```text
nexus-lens analyze <trace> --out <analysis.json> [--config <config.json>] [--force] [--json]
```

- Local canonical trace validation and mandatory redaction before analysis.
- All six `lens.rules.standard.v0.1` rules by default.
- Optional, explicit `lens.config.analysis.v0.1` loading with no ambient discovery.
- A 1 MiB hard configuration-file limit, strict UTF-8/JSON/schema validation, and standard-rule
  configuration validation.
- Atomic, owner-only sibling temporary output and the same no-clobber/`--force` publication protocol
  as `redact`.
- Machine-readable analysis summary containing only artifact identity/version and aggregate output
  counts.
- Deterministic golden analysis, compiled-process failure coverage, and execution under the
  repository's outbound-network denial guard.

## Diagnostic additions

- `CLI_CONFIGURATION_IO`
- `CLI_CONFIGURATION_INVALID`
- `CLI_CONFIGURATION_LIMIT`
- `CLI_ANALYSIS_FAILED`

Analyzer and standard-rule diagnostic codes may pass through with fixed safe CLI messages. Existing
exit-code precedence is unchanged: policy/security, resource, I/O, then validation/analysis.

## Compatibility

`validate` and `redact` arguments, outputs, and exit meanings remain compatible. Two generic I/O
messages now say “input” and “output artifact” rather than being specific to trace redaction. The
machine result adds an `analyze` command variant and optional `analysisSummary`; existing command
results do not gain the field.

No trace, redaction, analysis, analyzer-configuration, or rule schema/version changed. `analyze`
accepts homogeneous trace v0.1 or v0.2 and writes canonical `lens.analysis.v0.1` plus one LF.

## Privacy and network

The command analyzes successful redaction results in process. It never writes a normalized or
redacted intermediate trace, reports no paths or rejected values, performs no model/network/
telemetry call, and publishes nothing after input, redaction, configuration, analysis, resource, or
output failure.

## Rollback

Pin `@nexus-lens/cli` to `0.0.2`, remove the analyzer/report/rules workspace dependencies, and remove
the `analyze` command, fixtures, and tests. Existing trace files and analysis artifacts require no
migration; the older CLI simply has no command that creates them.
