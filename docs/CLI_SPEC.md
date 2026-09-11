# Nexus Lens CLI Specification

- **Package:** `@nexus-lens/cli`
- **Package version:** `0.0.3`
- **Status:** Phase 2 Batch 10 analysis publication implemented; not publicly released
- **Trace contract:** homogeneous `lens.trace.v0.1` or `lens.trace.v0.2`
- **Redaction policy:** `lens.redaction.v0.2`

## 1. Purpose and boundary

The `nexus-lens` command is the local, offline operator boundary for validating, redacting, and
analyzing canonical JSONL traces. Batch 10 exposes `validate`, `redact`, and `analyze`. Report
generation, benchmarking, runtime adapters, and the complete v0.1 release remain later work.

All trace commands stream through `@nexus-lens/trace-reader` and run every accepted event through
`@nexus-lens/redaction`. Validation therefore detects residual secrets without creating an output
artifact. Redaction writes only minimized, strictly validated canonical events. Analysis consumes
successful redaction results in process without persisting or reparsing an intermediate trace.

The CLI performs no model calls, DNS, HTTP, analytics, telemetry, or update checks.

## 2. Commands

### Validate

```text
nexus-lens validate <file> [--json] [--max-errors <1-99>]
```

- `<file>` is one explicit local JSONL trace.
- `--json` writes one machine-readable result object to stdout. Human diagnostics otherwise use
  stderr for errors and stdout for non-errors/success.
- `--max-errors` bounds ordinary reported input errors to 1–99. One additional diagnostic slot is
  reserved for the reader's terminal truncation summary.
- Successful validation means at least one canonical event was accepted, no error diagnostic was
  produced, and redaction completed without a security or policy failure.
- The first accepted event establishes the file schema version. Mixing v0.1 and v0.2 produces
  terminal `SCHEMA_MIXED_TRACE_VERSION` and exit code `1`.
- Validation never creates or changes a trace file.

### Redact

```text
nexus-lens redact <file> --out <path> [--force] [--json]
```

- `--out` is mandatory and must identify a different file from the input.
- An existing output is refused unless `--force` is present.
- `--force` may replace an existing regular file, a symbolic link to a regular file, or a dangling
  symbolic-link directory entry, but it never permits the source itself, a symbolic link to the
  source, or a hard link to the source. Directories and links resolving to directories are refused.
- A successful output is canonical UTF-8 JSONL with one LF-terminated event per accepted unique
  input event.
- Any schema, security, resource, read, or write failure prevents publication of a new output. If
  `--force` targeted an existing output, that existing file remains unchanged unless the complete
  new output has been safely flushed and closed.

Keyed identifier pseudonymization remains deliberately unavailable. Batch 4 does not expose a
key-file or key-literal CLI option.

### Analyze

```text
nexus-lens analyze <trace> --out <analysis.json> [--config <config.json>] [--force] [--json]
```

- `<trace>` is one explicit homogeneous canonical JSONL trace. `--out` is mandatory and cannot
  identify the trace or, when present, the configuration file.
- With no `--config`, the command uses the deterministic standard configuration and all six
  `lens.rules.standard.v0.1` rules. Configuration is never discovered from the environment,
  working directory, user profile, or network.
- `--config` accepts one explicit, regular, strictly UTF-8 JSON file matching
  `lens.config.analysis.v0.1`. The file has a 1 MiB hard limit. Unknown, duplicate, disabled, or
  otherwise unsupported standard-rule configuration fails closed.
- The command validates and redacts before analysis, streams each successful redaction result
  directly to the bounded analyzer, and never creates an intermediate normalized/redacted file.
- Success publishes canonical `lens.analysis.v0.1` JSON followed by one LF. Repeated executions
  with identical accepted input, configuration, and package versions produce byte-identical output.
- Any input, redaction, configuration, rule, analysis, resource, or write failure prevents new
  publication. An existing output remains byte-identical after a failed `--force` attempt.

## 3. Exit codes

| Code | Meaning                                                              |
| ---: | -------------------------------------------------------------------- |
|    0 | Command completed successfully                                       |
|    1 | Usage, syntax, schema, semantic, or conflicting-duplicate failure    |
|    2 | Security, redaction, policy, or source/output identity failure       |
|    3 | Input/output failure, including an existing output without `--force` |
|    4 | A configured resource bound terminated processing                    |

When multiple diagnostics exist, security/policy takes precedence over resource, which takes
precedence over I/O, which takes precedence over validation.

## 4. Machine-readable result

`--json` emits exactly one JSON object to stdout and no human-formatted result. It includes:

- `command`, `ok`, and numeric `exitCode`.
- Safe structured `diagnostics` with stable code, severity, category, fixed message, and optional
  one-based line/sanitized path.
- `readerSummary` when the reader completed normally.
- `redactionSummary` when redaction processing produced a summary.
- `eventsWritten` for `redact`.
- `analysisSummary` for successful `analyze`, containing the analysis ID, analyzer/rule-set versions,
  and decimal-string metric, finding, and limitation counts.

All counts that may exceed JavaScript's safe integer range are canonical decimal strings. Results
never include input/output paths, raw input lines, rejected values, matched secrets, or partial
events. Usage errors use `command: "cli"`; command execution results use `validate`, `redact`, or
`analyze`.

## 5. Output safety protocol

Before writing, the CLI:

1. Resolves input and output paths.
2. Opens the input identity as a regular file.
3. Rejects lexical equality and existing output identities that resolve to the same real path or
   device/inode as the input. `analyze` applies the same check between its explicit configuration
   and output.
4. Rejects an existing destination without `--force`.
5. Creates a random sibling temporary file exclusively with owner-only permissions.
6. Streams canonical redacted records with awaited backpressure.
7. Flushes and closes the complete temporary file.
8. Publishes without `--force` using an atomic no-clobber hard-link operation; publishes with
   `--force` using an atomic same-directory rename on supported local filesystems.
9. Removes only the exact temporary path it created after success or failure.

The source is never opened for writing. Same-directory publication avoids a cross-filesystem move.
Filesystem atomicity still depends on the guarantees of the selected local filesystem.

## 6. Stable CLI diagnostic codes

| Code                         | Category | Meaning                                                 |
| ---------------------------- | -------- | ------------------------------------------------------- |
| `CLI_USAGE`                  | usage    | Command arguments are invalid                           |
| `CLI_EMPTY_TRACE`            | schema   | No canonical event was present                          |
| `CLI_INPUT_IO`               | I/O      | Input could not be opened or read                       |
| `CLI_OUTPUT_IO`              | I/O      | Output could not be created, flushed, or published      |
| `CLI_OUTPUT_EXISTS`          | I/O      | Output exists and `--force` was not supplied            |
| `CLI_SOURCE_OUTPUT_IDENTITY` | security | Output identifies a protected input                     |
| `CLI_CONFIGURATION_IO`       | I/O      | Configuration could not be opened or read               |
| `CLI_CONFIGURATION_INVALID`  | schema   | Configuration is not valid UTF-8 JSON or does not match |
| `CLI_CONFIGURATION_LIMIT`    | resource | Configuration exceeds the 1 MiB hard limit              |
| `CLI_ANALYSIS_FAILED`        | analysis | Analysis failed without a more specific safe diagnostic |

Reader and redaction diagnostic codes pass through unchanged. Their messages and paths retain
their own safe contracts.

`SCHEMA_MIXED_TRACE_VERSION` is a reader-owned schema diagnostic. It is terminal and identifies
only the safe `schemaVersion` path; it never reports the rejected value.

## 7. Determinism and compatibility

For an unchanged valid input, trace schema, redaction policy, configuration, and package set,
`redact` and `analyze` produce byte-identical artifacts. Analysis identity covers the redacted trace
digest, canonical configuration digest, analyzer version, and sorted rule-set versions. JSON results
contain no clock time, random ID, or path. Randomness is used only for private temporary filenames,
which are not reported or retained after ordinary completion.

The package is private and pre-stable. A change to command names, flags, exit-code meanings, JSON
field meanings, diagnostic codes, or output publication behavior requires a package version change,
tests, documentation, and a migration note before release.

## 8. Known limitations and evidence

- Keyed/HMAC identifier pseudonymization is not implemented.
- Only homogeneous canonical `lens.trace.v0.1` or `lens.trace.v0.2` JSONL input is accepted; runtime
  adapters are not part of Batch 10.
- The CLI can run only the built-in standard rule set. Third-party rule discovery and report
  rendering are not implemented.
- Output permission inheritance, remote/network filesystem semantics, and operating-system-specific
  hard-link restrictions may cause a safe I/O failure.
- The compiled-process/golden/no-network matrix, clean-clone check, and measured large-file evidence
  are recorded in [the Phase 1 completion report](evidence/PHASE_1_COMPLETION_REPORT.md).
- Batch 10 adds a reviewed fictional golden analysis plus compiled-process, output-preservation,
  resource-failure, and no-network analysis coverage. Report-generation evidence remains Batch 11.

See [`cli-v0.0.3.md`](migrations/cli-v0.0.3.md) for migration and rollback guidance.
