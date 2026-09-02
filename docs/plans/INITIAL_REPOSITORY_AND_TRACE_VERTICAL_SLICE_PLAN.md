# Nexus Lens: Initial Repository and Trace Vertical Slice Plan

**Document version:** 2.0.0  
**Target releases:** Phase 0 repository baseline and Phase 1 vertical slice `v0.0.1`  
**Status:** Revised after architecture, privacy, security, and portability review  
**Date:** 2026-09-02  
**Governance:** [AGENTS.md](../../AGENTS.md) applies in full.

## 1. Objective

Implement the smallest safe vertical slice proving:

```text
synthetic canonical JSONL
-> bounded streaming validation
-> deterministic structural redaction
-> optional keyed pseudonymization
-> validated/redacted JSONL
-> exact diagnostics and automated tests
```

Phase 1 does not analyze efficiency or produce the HTML report. Those remain Phase 2 work.

## 2. Non-goals

Phase 0 and Phase 1 do not include:

- Agent execution or model proxying.
- Automatic routing or remediation.
- A hosted service, daemon, or background telemetry.
- Runtime adapters for OpenClaw, Hermes Agent, Pi, or providers.
- OpenTelemetry, SQLite, SARIF, or a context graph.
- `analyzer-core`, standard efficiency rules, benchmarks, or Pareto analysis.
- A local HTML report or customer dashboard.
- Raw prompt, completion, hidden-reasoning, source-code, credential, or full tool-payload capture.
- Public npm publication.

## 3. Governing decisions

The decisions in [OPEN_DECISIONS.md](OPEN_DECISIONS.md) are incorporated:

- ADR-0001 through ADR-0003 are approved.
- Apache-2.0 is intended; the official `LICENSE` remains unmodified.
- DCO is the initial contribution model.
- GitHub Private Vulnerability Reporting is the initial security channel.
- `@nexus-lens/*` is private workspace naming only.
- `nexus-lens` is the provisional CLI binary.
- Public salts are prohibited for sensitive-identifier pseudonymization.
- Four physical units are approved for Phase 0/1.

## 4. Verified repository state

At the planning revision point:

- The repository contains specifications, ADRs, governance documents, a standard Apache-2.0 `LICENSE`, and one fictional JSONL example.
- `.DS_Store` is already tracked and must be removed from Git in Batch 0 after `.gitignore` is added.
- The planning documents exist under `docs/plans/`.
- No root Node/pnpm/Turbo/TypeScript toolchain exists yet.
- No production packages, application code, dependencies, or lockfile exist yet.
- The original planning documents used absolute `file:///Users/...` links; this revision replaces them with portable repository-relative links.

### Documentation alignment

[REPOSITORY_AND_BUILD_GUIDE.md](../REPOSITORY_AND_BUILD_GUIDE.md) describes the longer product sequence. For this authorization boundary, Phase 1 stops after schema, reader, redaction, CLI validation/redaction, fixtures, and integration tests. Phase 2 owns analysis and reporting.

## 5. Minimal repository structure

```text
Nexus-Lens/
├── .github/workflows/ci.yml
├── .editorconfig
├── .gitignore
├── .prettierignore
├── eslint.config.mjs
├── prettier.config.mjs
├── package.json
├── pnpm-lock.yaml
├── pnpm-workspace.yaml
├── tsconfig.base.json
├── turbo.json
├── apps/
│   └── cli/
│       ├── package.json
│       ├── tsconfig.json
│       ├── src/
│       │   ├── cli.ts
│       │   ├── index.ts
│       │   └── commands/
│       │       ├── validate.ts
│       │       └── redact.ts
│       └── tests/
├── packages/
│   ├── trace-schema/
│   ├── trace-reader/
│   └── redaction/
├── tests/
│   ├── fixtures/
│   └── integration/
└── docs/
```

Deferred package names remain documentation concepts only until their roadmap phase.

## 6. Toolchain policy

Baseline:

- Node.js `>=22.0.0`.
- pnpm 10.
- TypeScript strict mode with `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes`.
- pnpm workspaces and Turborepo.
- Zod for boundary validation.
- Vitest for unit, contract, integration, and security tests.
- ESLint 9 and Prettier 3.

Implementation must resolve currently compatible versions, compare them with the current Project Nexus baseline, and document any intentional difference. “Pinned” means one consistent declared-version policy plus a committed lockfile; the plan must not describe open caret ranges as exact pins.

Runtime dependencies should be minimized. Node built-ins provide file streaming and cryptography. Dependency installation does not authorize telemetry or application runtime network calls.

## 7. Phase 1 trace contract

Implement these six event types from [TRACE_SCHEMA_SPEC.md](../TRACE_SCHEMA_SPEC.md) and [sample-session.jsonl](../../examples/traces/sample-session.jsonl):

1. `session.started`
2. `request.completed`
3. `tool.call_completed`
4. `execution.completed`
5. `result.accepted`
6. `outcome.recorded`

### Envelope rules

- `schemaVersion` is exactly `lens.trace.v0.1` for Phase 1.
- Required operational IDs are bounded non-empty strings.
- `sequence`, unit counts, durations, byte counts, and monetary micros are non-negative decimal strings at the JSON boundary.
- `occurredAt` and `observedAt` are ISO 8601 UTC timestamps.
- `adapterVersion` must be SemVer.
- `runtimeVersion` is a bounded non-empty string; external runtimes are not required to use SemVer.
- Unknown optional data belongs under a namespaced `extensions` object.
- Dangerous extension keys such as `__proto__`, `prototype`, and `constructor` are rejected.
- Canonical payload schemas are strict; unknown payload fields do not silently survive.

### Exact numeric handling

- Counts, durations, sequence numbers, byte counts, and cost micros parse to native `bigint` internally.
- JSON serialization uses canonical decimal strings.
- Monetary fields use integer micros plus ISO 4217 currency.
- `pricingVersion` is required whenever `estimatedCostMicros` is present.
- Missing cost remains unavailable and differs from explicit zero.
- Quality scores use validated decimal strings with an explicit scale; no IEEE-754 arithmetic is used for canonical calculations.

### Bounded strings

Every string field receives an explicit maximum. Initial proposed limits:

- IDs and enum-like names: 128 UTF-8 bytes.
- Version/reason fields: 256 UTF-8 bytes.
- Human-readable diagnostic source strings: 1,024 UTF-8 bytes.
- Any extension string: 64 KiB, subject to the total line limit.

Exact constants live in one tested limits module and may change only with fixtures and documentation.

### Tool content digest

`contentDigest` is optional.

- Omit it by default for confidential or restricted content.
- A plain SHA-256 digest is allowed only for non-sensitive/high-entropy material where confirmation attacks are not a material risk.
- Keyed HMAC digests require explicit secure configuration.
- Raw tool content is never stored in the canonical default trace.

## 8. Bounded streaming reader

### Pipeline

```text
explicit input path
-> chunk reader with byte accounting
-> line splitter enforcing maxLineBytes before full-line accumulation
-> JSON.parse inside the bounded line envelope
-> iterative depth/key/string safety walk
-> strict envelope and payload validation
-> event ID/digest duplicate check
-> structured diagnostic or canonical event
```

### Default Phase 1 limits

| Limit                                      | Default | Behavior when exceeded                                        |
| ------------------------------------------ | ------: | ------------------------------------------------------------- |
| Input file bytes                           |   1 GiB | Stop with `RESOURCE_FILE_LIMIT`.                              |
| Line bytes                                 |   2 MiB | Stop before accumulating/parsing the complete oversized line. |
| Object/array nesting depth                 |      32 | Reject the event.                                             |
| Keys per object                            |     256 | Reject the event.                                             |
| Total traversed properties/items per event |   4,096 | Reject the event.                                             |
| Extension string bytes                     |  64 KiB | Reject the event.                                             |
| Diagnostics retained                       |     100 | Stop validation with a truncation summary.                    |
| Distinct event IDs                         | 250,000 | Stop with `RESOURCE_EVENT_INDEX_LIMIT`.                       |

These are safe MVP boundaries, not a claim of unlimited multi-gigabyte support. A documented synthetic acceptance fixture must demonstrate a 1 GiB stream under the 512 MiB peak-memory budget while remaining within the event-index limit. If that cannot be achieved honestly, the release documents the measured supported envelope instead of weakening duplicate detection.

A future disk-backed exact index requires a separate ADR. Bloom-filter-only duplicate detection is insufficient because false positives can reject valid events.

### JSON safety

`JSON.parse` does not enforce application depth/key limits. After bounded parsing, an iterative, non-recursive traversal enforces depth, total properties, keys per object, string sizes, and prohibited keys before the value reaches Zod or any merge/copy helper.

No recursive walk may operate on untrusted input without a tested depth limit.

### Duplicate behavior

- First occurrence: retain event ID and canonical digest in the bounded index.
- Identical duplicate: ignore and emit an informational diagnostic.
- Conflicting duplicate: fail with `DUPLICATE_CONFLICTING_EVENT`.
- Event-index limit exceeded: fail explicitly; never disable checking silently.

## 9. Redaction and pseudonymization

### Required order

1. Parse inside the resource limits.
2. Select allowed canonical fields.
3. Remove prohibited credential/content fields.
4. Apply configured identifier removal or keyed pseudonymization.
5. Scan the sanitized event for remaining secret patterns.
6. Fail closed if a credential/secret remains.
7. Validate and serialize the sanitized canonical event.
8. Emit a summary containing categories/counts only.

Structural allowlisting is the primary control. Known credential-bearing field names and strong provider-secret prefixes are fatal if they survive filtering. Entropy-only heuristics produce warnings unless stronger evidence or explicit policy upgrades them, because entropy alone creates false positives.

### Default mode

- Deterministically remove fields not required by the canonical schema.
- Preserve high-entropy event/trace/session/task/execution IDs needed for correlation.
- Do not hash arbitrary business identifiers merely to make them look anonymous.

### Optional keyed pseudonymization

- Accept `--pseudonym-key-file <path>` or an approved protected configuration source.
- Do not accept a key literal such as `--salt secret`.
- Use HMAC-SHA256 with domain separation including trace scope and canonical field path.
- Never log, serialize, or report the key.
- Identical output requires the same input, configuration, versions, and key.
- If Phase 1 contains no sensitive identifier that needs pseudonymization, implement only the interface/decision boundary and defer the feature rather than adding unused complexity.

## 10. CLI behavior

### `nexus-lens validate <file>`

Options:

- `--json`: machine-readable diagnostics.
- `--max-errors <count>`: cannot exceed the hard diagnostic cap.

Exit codes:

- `0`: valid.
- `1`: schema/semantic validation failure.
- `2`: security/redaction violation.
- `3`: I/O failure.
- `4`: resource limit exceeded.

### `nexus-lens redact <file> --out <path>`

Options:

- `--out <path>` is required.
- `--pseudonym-key-file <path>` is optional only when keyed pseudonymization is enabled.
- `--force` permits replacement of an existing destination, never the source.
- `--json` returns machine-readable diagnostics/summary.

Output safety:

- Resolve explicit input and output paths.
- Compare paths and file identity to prevent source overwrite, including symlink/hard-link cases.
- Refuse an existing destination without `--force`.
- Write to a temporary sibling file using exclusive creation.
- Flush/close, then atomically rename to the destination where supported.
- Remove only the known temporary file after failure.
- A user may select any output path they are authorized to write; paths are not derived from trace content.

## 11. Synthetic fixtures

All fixtures are fictional.

### Valid

- Clean six-event session.
- Namespaced extensions.
- Explicit zero provider cost.
- Missing/unavailable provider cost where allowed.
- Non-SemVer runtime version.

### Invalid

- Missing required field.
- Numeric/floating monetary field instead of decimal string.
- Negative unit string.
- Unsupported schema major version.
- Malformed JSON.
- Conflicting duplicate event.
- Over-depth object.
- Excess keys/properties.
- Oversized line/string.
- Prohibited extension key.

### Security

- Credential-bearing field removed before residual scan.
- Strong secret pattern surviving allowlisting causes fail-closed behavior.
- Symlink/hard-link source overwrite attempt.
- Path chosen explicitly outside `.lens/` works when authorized and safe.

Do not commit realistic provider-key-shaped literals that repository scanners may flag. Construct strong-pattern test values at test runtime from harmless fragments or use Nexus-owned synthetic formats.

HTML/script strings are not an HTML-safety claim in Phase 1. Identifier fields should reject markup through bounded identifier validation. Full escaping and CSP fixtures belong to Phase 2 report work.

## 12. Tests

### Unit

- Decimal string/bigint exact round trip.
- Explicit zero vs unavailable.
- Timestamp, identifier, version, and bounded-string validation.
- Iterative depth/key/property safety traversal.
- Redaction order and residual secret scan.
- HMAC domain separation if keyed pseudonymization is implemented.

### Contract

- Valid and invalid fixture matrix.
- Every six-event payload schema.
- Namespaced extension preservation.
- Strict rejection of unknown canonical payload fields.
- Non-SemVer external runtime version accepted.

### Integration

- File -> bounded stream -> validation -> redaction -> canonical output.
- CLI exit codes and JSON diagnostics.
- Atomic output behavior.
- Identical duplicate vs conflicting duplicate.
- Resource-limit failures.
- Output byte stability with identical input/configuration/key.

### Security

- Residual secret causes no output artifact.
- No raw secret appears in errors or summaries.
- Prototype-pollution keys rejected.
- Source overwrite through path, symlink, and hard link rejected.
- Product commands perform no outbound network calls.

### Performance

- Synthetic bounded large-file fixture.
- Peak memory measured on a documented reference environment.
- 1 GiB/512 MiB objective verified or narrowed honestly before release.

## 13. CI

Pull-request checks:

1. Format.
2. Lint with zero warnings.
3. Strict typecheck.
4. Unit/contract/integration/security tests.
5. Build each implemented workspace.
6. Secret scan.
7. Dependency and licence review.
8. No-network behavior test for product commands.
9. Fixture validation.

Dependency installation and audit may use network in CI; the no-network invariant applies to normal Nexus Lens validation/redaction execution, not package installation.

## 14. Implementation batches

### Batch 0 — Repository baseline

Create the root workspace/toolchain and CI. Add `.gitignore`, including `.DS_Store` and `.lens/`. Remove the already tracked `.DS_Store` from Git. Add portable relative-link validation for Markdown.

Acceptance:

- Root scripts are coherent.
- Clean installation produces a committed lockfile.
- Format, lint, typecheck, and minimal tests pass.
- `.DS_Store` is not tracked.
- No absolute `file:///Users/...` links remain.
- Packages are private and unpublished.

### Batch 1 — Trace schema and exact units

Implement envelope, six payloads, versions, limits, explicit serializers/parsers, and exact numeric helpers in `packages/trace-schema`.

Acceptance:

- Valid fixtures parse.
- Invalid fixtures fail at exact paths.
- Large numeric values round-trip without precision loss.
- Missing differs from explicit zero.
- Runtime version is not incorrectly restricted to SemVer.

### Batch 2 — Bounded reader and validation

Implement the byte-bounded chunk/line reader, iterative safety walk, strict schema validation, diagnostics, and bounded duplicate index in `packages/trace-reader`.

Acceptance:

- Limits fail with stable diagnostic codes.
- Oversized lines are stopped before complete accumulation/parse.
- Duplicate behavior is exact.
- Resource exhaustion does not silently weaken validation.

### Batch 3 — Redaction

Implement ordered structural filtering, identifier removal policy, residual secret scanning, safe summary, and only the minimal keyed pseudonymization required by approved fixtures.

Acceptance:

- Known prohibited fields are removed.
- Residual secrets fail closed without leaking values.
- Default output is deterministic.
- No public/derived salt is treated as a secret.

### Batch 4 — CLI

Implement `nexus-lens validate` and `nexus-lens redact` with exact exit codes, JSON diagnostics, input/output identity checks, exclusive temporary writes, atomic replacement, and cleanup.

Acceptance:

- Input never changes.
- Existing destination requires `--force`.
- Symlink/hard-link source overwrite is rejected.
- Incomplete output is not left after failure.

### Batch 5 — End-to-end evidence

Complete fixture matrix and the full integration/security/performance tests.

Acceptance:

- `pnpm check` passes from a clean clone.
- End-to-end output matches the golden artifact.
- Product commands make no outbound requests.
- Performance and memory scope is documented with measured evidence.
- No private/customer data or realistic committed secret appears.

## 15. Rollback

Each batch is independently reviewable and reversible. No public package is released in Phase 0/1. A failed batch is reverted through normal Git history; generated source traces are never modified.

## 16. Phase 1 completion report

The implementing agent must report:

- Outcome and files changed.
- Contracts and schema versions changed.
- Dependency and licence choices.
- Tests/checks and measured resource results.
- Privacy/security and network impact.
- Known limits.
- Rollback method.
- Deferred decisions.

Do not claim completion if required checks were not run.

## 17. Authorization gate

This revised plan is ready for owner review. No implementation, dependency installation, lockfile generation, commit, push, or publication is authorized until the owner explicitly approves Phase 0/1 execution.
