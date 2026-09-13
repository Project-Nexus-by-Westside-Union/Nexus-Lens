# CLI v0.0.4

**Status:** Report command implemented in Phase 2 Batch 11

**Package:** `@nexus-lens/cli@0.0.4`

## Added

```text
nexus-lens report <analysis.json> --out <report.html> [--force] [--json]
```

- Strict local `lens.analysis.v0.1` input validation.
- A 64 MiB analysis-input limit and a 128 MiB rendered-HTML limit.
- Static rendering through `@nexus-lens/local-report` with no client JavaScript or remote resource.
- Atomic owner-only sibling temporary output with existing-output preservation.
- Machine-readable report summary with analysis/renderer identity, rendered item counts, and exact
  output bytes.
- Compiled-process determinism, invalid-input preservation, trace-to-report, and denied-network
  coverage.

## Diagnostic additions

- `CLI_ANALYSIS_INPUT_INVALID`
- `CLI_ANALYSIS_INPUT_LIMIT`
- `CLI_REPORT_FAILED`
- `LOCAL_REPORT_RESOURCE_LIMIT` may pass through from the renderer.

Existing exit precedence is unchanged: policy/security, resource, I/O, then validation/rendering.

## Compatibility

`validate`, `redact`, and `analyze` arguments and artifact formats are unchanged. The machine result
adds a `report` command variant and optional `reportSummary`; earlier command results do not gain the
field. Help and `--version` now identify CLI `0.0.4`.

No trace, redaction, analysis, analyzer-configuration, or rule contract changed.

## Privacy and network

The command reads only the explicitly named analysis file, reports no local paths or rejected
values, performs no network/model/telemetry call, and publishes nothing after input, validation,
rendering, resource, or output failure.

## Rollback

Pin `@nexus-lens/cli` to `0.0.3`, remove the local-report workspace dependency and `report` command,
and remove the Batch 11 fixtures/tests. Existing traces, analysis artifacts, and generated HTML
remain ordinary operator-owned files and require no migration.
