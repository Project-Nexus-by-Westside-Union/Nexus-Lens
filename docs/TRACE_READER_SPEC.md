# Nexus Lens Trace Reader Specification

- **Package:** `@nexus-lens/trace-reader`
- **Package version:** `0.0.2`
- **Status:** Phase 1 boundary plus Batch 6 dual-version handling implemented and locally tested
- **Trace input:** homogeneous `lens.trace.v0.1` or `lens.trace.v0.2`

## 1. Purpose

The trace reader consumes JSONL without retaining the complete file or accepted event set in memory.
It enforces byte and structural limits before canonical schema validation, emits bounded structured
diagnostics, deduplicates by validated canonical content, and passes accepted events to a caller
callback one at a time.

It does not redact, persist, analyze, route, or execute agent work.

## 2. Public API

The package exposes two asynchronous entry points:

- `readTraceFile(filePath, handlers, options)` reads an explicit local path with a bounded Node file
  stream.
- `readTraceChunks(chunks, handlers, options)` reads any asynchronous iterable of byte chunks and is
  the reusable streaming boundary for adapters and tests.

Handlers are sequential and optional:

- `onEvent(record)` receives the line number, validated internal event, and canonical SHA-256
  digest.
- `onDiagnostic(diagnostic)` receives a safe structured diagnostic.

The reader awaits each handler before advancing. Callers therefore control backpressure without the
reader accumulating accepted events. A callback error is a caller failure and is propagated.

## 3. Processing order

```text
byte chunks
-> total-file byte limit
-> newline search and bounded line accumulation
-> fatal UTF-8 decoding
-> JSON.parse inside the line limit
-> iterative depth/key/item/string/prohibited-key walk
-> strict lens.trace.v0.1 or lens.trace.v0.2 validation
-> single-version-per-file enforcement
-> canonical serialization and SHA-256 digest
-> bounded event-ID index and duplicate decision
-> sequential event callback
```

Empty and whitespace-only lines are ignored. LF and CRLF inputs are accepted. A final non-empty line
does not require a trailing newline.

## 4. Default limits

| Limit                                      | Default | Scope                                                                       |
| ------------------------------------------ | ------: | --------------------------------------------------------------------------- |
| Input bytes read                           |   1 GiB | Terminal once a received chunk would put the stream over the limit          |
| Buffered bytes for one line                |   2 MiB | Terminal before the complete oversized line is accumulated or parsed        |
| JSON container depth                       |      32 | Reject current event; the root object/array is container level 1            |
| Keys in one object                         |     256 | Reject current event                                                        |
| Total object properties and array elements |   4,096 | Reject current event                                                        |
| Any string or object-key bytes             |  64 KiB | Reject current event; trace-schema field limits may be lower                |
| Diagnostics emitted                        |     100 | First 99 plus a terminal diagnostic-limit summary when further errors exist |
| Distinct event IDs                         | 250,000 | Terminal rather than disabling exact duplicate checking                     |
| File-stream read chunk                     |  64 KiB | Bounded file I/O chunk size                                                 |

Overrides must be positive safe integers, except `maxFileBytes`, which is a positive `bigint`.
`maxDiagnostics` must be at least 2 so a truncation diagnostic can be retained.

## 5. Iterative JSON safety walk

The reader never recursively walks untrusted JSON. It uses an explicit stack and stops at the first
resource or prohibited-key violation for that event.

Before Zod receives the value, the walk enforces:

- Container depth.
- Keys per object.
- Total traversed properties and array elements.
- UTF-8 bytes for strings and object keys.
- Rejection of `__proto__`, `prototype`, and `constructor` keys at any depth.

Diagnostic paths are sanitized. Unexpected or unsafe path segments become `<redacted-key>`; raw
values and raw JSON are never copied into diagnostics.

## 6. Canonical validation and duplicates

Only events accepted by `@nexus-lens/trace-schema` enter the duplicate index. The reader computes a
digest from canonical serialization, so insignificant input key ordering does not define identity.

The first accepted event establishes the input file's schema version. A later accepted event with a
different supported schema version is rejected and terminates processing with
`SCHEMA_MIXED_TRACE_VERSION`. Invalid events before the first accepted event do not establish the
file version. No automatic migration or mixed-version normalization occurs.

For each validated `eventId`:

1. The first canonical digest is retained.
2. The same ID and digest is ignored with `DUPLICATE_IDENTICAL_EVENT`.
3. The same ID and a different digest terminates with `DUPLICATE_CONFLICTING_EVENT`.
4. A new ID after the configured index capacity terminates with
   `RESOURCE_EVENT_INDEX_LIMIT`.

The bounded in-memory `Map` is an explicit MVP tradeoff. It is exact; it does not use a Bloom filter
and never silently disables duplicate checks.

## 7. Diagnostic contract

Each diagnostic contains:

- Stable `code`.
- `severity`: `info`, `warning`, or `error`.
- Category: `syntax`, `schema`, `security`, `resource`, or `duplicate`.
- Fixed safe message.
- Optional one-based line number.
- Optional sanitized path.

| Code                          | Terminal | Meaning                                            |
| ----------------------------- | :------: | -------------------------------------------------- |
| `SYNTAX_INVALID_UTF8`         |    No    | Completed line is not valid UTF-8                  |
| `SYNTAX_INVALID_JSON`         |    No    | Completed line cannot be parsed as JSON            |
| `SCHEMA_INVALID_EVENT`        |    No    | JSON does not satisfy the canonical event contract |
| `SCHEMA_MIXED_TRACE_VERSION`  |   Yes    | File contains more than one supported schema ID    |
| `SECURITY_PROHIBITED_KEY`     |    No    | A dangerous object key was found before schema use |
| `RESOURCE_FILE_LIMIT`         |   Yes    | Input byte ceiling exceeded                        |
| `RESOURCE_LINE_LIMIT`         |   Yes    | Per-line byte ceiling exceeded                     |
| `RESOURCE_DEPTH_LIMIT`        |    No    | Current event exceeds container depth              |
| `RESOURCE_OBJECT_KEY_LIMIT`   |    No    | Current object has too many keys                   |
| `RESOURCE_EVENT_ITEM_LIMIT`   |    No    | Current event has too many traversed items         |
| `RESOURCE_STRING_LIMIT`       |    No    | Current event contains an oversized string or key  |
| `RESOURCE_DIAGNOSTIC_LIMIT`   |   Yes    | Further diagnostics were truncated                 |
| `RESOURCE_EVENT_INDEX_LIMIT`  |   Yes    | Exact duplicate index reached capacity             |
| `DUPLICATE_IDENTICAL_EVENT`   |    No    | Validated canonical duplicate was ignored          |
| `DUPLICATE_CONFLICTING_EVENT` |   Yes    | Duplicate ID maps to different canonical content   |

Terminal resource diagnostics are retained even when they occupy the final diagnostic slot.

## 8. Summary contract

A completed read returns exact `bigint` counters for:

- Bytes read.
- Lines completed.
- Events accepted.
- Events rejected.
- Events ignored as duplicates.
- Diagnostics emitted.
- Peak bytes buffered for one line.

It also returns `terminatedEarly` and, when applicable, the stable `terminationCode`. The summary
contains no event content, identifiers, or file path.

## 9. Privacy and network posture

- No persistence is performed by the package.
- No raw line or rejected value appears in diagnostics.
- Canonical digests are calculated only after strict validation.
- No network client, telemetry, DNS, or outbound request exists in the package.
- The caller owns any storage or logging it adds around callbacks.

## 10. Deferred behavior

Batch 2 intentionally does not include:

- Structural redaction or residual secret scanning.
- Identifier pseudonymization.
- CLI-independent exit-code mapping or output writes inside the reader package.
- Disk-backed duplicate indexes.

Those belong to later approved batches or the owning application layer. File-open errors and aborts
propagate to the caller; the Batch 4 CLI maps them to fixed, path-free I/O diagnostics.

The near-1 GiB v0.1 validation run and 512 MiB resident-memory objective are recorded in
[the Phase 1 completion report](evidence/PHASE_1_COMPLETION_REPORT.md).

The Batch 6 compatibility change is documented in
[`trace-reader-v0.0.2.md`](migrations/trace-reader-v0.0.2.md).
