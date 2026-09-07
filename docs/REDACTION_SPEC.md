# Nexus Lens Redaction Specification

- **Package:** @nexus-lens/redaction
- **Package version:** 0.0.2
- **Policy version:** lens.redaction.v0.2
- **Status:** Phase 1 boundary plus Batch 6 v0.2 allowlists implemented and locally tested
- **Trace input/output:** lens.trace.v0.1 or lens.trace.v0.2, version preserved

## 1. Purpose

The redaction package converts a resource-bounded parsed trace record, or an already validated
internal trace event, into a minimized canonical event. It removes prohibited content before
residual scanning, fails closed when a strong secret remains, and produces a safe summary that
contains categories and exact counts only.

The package does not read files, load key material, write output, perform network calls, analyze
efficiency, or mutate source events.

## 2. Processing contract

The implemented order is:

1. Accept a parsed JSON object that has already passed the reader's byte and structure bounds.
2. Select allowlisted envelope, source, event-payload, and grader fields in canonical order.
3. Remove credential/content fields and noncanonical fields. Recursively sanitize namespaced
   extensions within the schema limits.
4. Apply the selected identifier policy.
5. Scan the sanitized structure for strong secret patterns.
6. Fail closed without returning an event if a residual secret is detected.
7. Strictly validate and serialize the selected supported trace version without conversion.
8. Return category/count-only redaction metadata.

Structural allowlisting is the primary control. Pattern matching is defense in depth and never a
substitute for excluding prompt, message, credential, or full tool-payload fields.

## 3. Public API

- redactTraceEventJson(input, options) accepts a parsed JSON value. The caller must enforce the
  bounded-input contract first; @nexus-lens/trace-reader is the normal file boundary.
- redactTraceEvent(event, options) accepts an internal TraceEvent and explicitly serializes it
  before applying the same redaction path.
- serializeRedactionSummary(summary) converts exact bigint counters to canonical decimal strings
  for a JSON boundary.

A successful result contains the internal event, canonical JSON object, canonical JSON text, and
safe summary. A failure contains only a stable code, category, fixed message, optional sanitized
path, and safe summary. A failure never contains the rejected value or a partially sanitized
event.

## 4. Field policy

### Canonical structures

The allowlist follows the exact envelope and all v0.1/v0.2 payload schemas in
[TRACE_SCHEMA_SPEC.md](TRACE_SCHEMA_SPEC.md). Unknown envelope, source, payload, and grader fields
are removed deterministically.

Canonical arrays receive structural handling before final schema validation: outcome evidence
references, route reason codes, and result-correction quality labels preserve order and values.
Unknown properties attached to those arrays or their containing payloads never survive.

### Credential fields

Credential-bearing names include authorization headers, API keys, access/refresh tokens,
passwords, client secrets, cookies, private keys, and credential containers. Name matching is
case- and separator-insensitive and includes narrowly defined credential suffixes.

### Content fields

Prompt/completion bodies, messages, request/response bodies, tool arguments/results, source code,
environment variables, headers, email/phone/customer identifiers, and account identifiers are
removed by name. Adapters should still minimize these fields at source.

### Extensions

Namespaced extensions remain supported, but their values are copied into new plain objects in
stable key order. Credential/content keys are removed recursively. Extension depth, item, key,
and string limits are enforced before residual scanning. Accessors, non-JSON objects, non-finite
numbers, and prototype-pollution keys fail closed.

## 5. Identifier policy

Default mode is preserve-correlation. It preserves event, trace, session, task, and execution
identifiers because the Phase 1 contract uses bounded high-entropy operational IDs rather than raw
business identifiers.

remove-optional-correlation replaces only nullable taskId, executionId, and parentExecutionId
values with null. Required IDs remain available for duplicate detection and trace correlation.

A keyed-pseudonymization configuration boundary is defined with HMAC-SHA256 and either a key-file
or protected-provider reference. No key literal or public/derived salt exists in the contract.
Because no approved Phase 1 field currently requires pseudonymization, requesting this mode fails
closed as unavailable. Reading a protected key and applying field-path/trace-scope domain
separation is deferred until a fixture and policy require it.

## 6. Residual secret detection

After structural filtering and identifier handling, the package scans field names and string
values for strong provider-style credential formats, bearer tokens, private-key markers, and the
Nexus-owned synthetic test format. A match returns REDACTION_RESIDUAL_SECRET and no event.

Entropy-like strings under extensions create a count-only warning and do not fail on entropy alone.
This avoids treating ordinary high-entropy operational identifiers or digests as proven secrets.

## 7. Failure codes

| Code                                   | Category | Meaning                                              |
| -------------------------------------- | -------- | ---------------------------------------------------- |
| REDACTION_INVALID_INPUT                | input    | Input is not a parsed JSON object                    |
| REDACTION_UNSAFE_INPUT                 | security | Unsafe/non-JSON/accessor/bound violation encountered |
| REDACTION_RESIDUAL_SECRET              | security | Strong secret remains after structural filtering     |
| REDACTION_INVALID_EVENT                | schema   | Sanitized event does not match the trace contract    |
| REDACTION_PSEUDONYMIZATION_UNAVAILABLE | policy   | Deferred keyed mode was explicitly requested         |

## 8. Summary contract

The summary reports:

- Policy version and identifier mode.
- Counts of credential, content, noncanonical, and optional-identifier removals.
- Counts of scanned keys and strings.
- Count of entropy-only warnings.

It contains no event values, identifiers, source path, key reference, matched pattern, or partial
event. Internal counts are bigint; JSON summary counts are canonical decimal strings.

## 9. Determinism and network posture

Equivalent input objects produce byte-identical canonical JSON under the same policy and package
version. Known field order is fixed; extension object keys are sorted; arrays retain source order.

The package uses only local CPU and memory. It has no file, DNS, HTTP, telemetry, or other network
capability.

## 10. CLI integration and evidence

The CLI integrates this package into `nexus-lens validate` and `nexus-lens redact`, maps failures to
stable exit codes, and owns output-path identity checks, exclusive temporary writes, atomic
publication, and cleanup. It deliberately does not expose a protected key-file option because keyed
pseudonymization remains unavailable.

The complete v0.1 file-to-redacted-output fixture/security matrix, compiled-process no-network proof,
golden output, clean-clone check, and measured performance evidence are recorded in
[the Phase 1 completion report](evidence/PHASE_1_COMPLETION_REPORT.md).

Batch 6 adds contract coverage for all seventeen v0.2 variants. See
[`redaction-v0.0.2.md`](migrations/redaction-v0.0.2.md).
