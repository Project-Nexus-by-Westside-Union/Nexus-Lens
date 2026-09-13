# Nexus Lens Privacy and Security Specification

**Status:** Required baseline  
**Scope:** Local CLI, adapters, analysis artifacts, and local HTML report

## 1. Security posture

Nexus Lens processes potentially sensitive operational traces. Its default posture is:

- Local processing.
- No outbound network calls.
- No telemetry.
- No automatic trace discovery outside explicit paths.
- No raw prompt, hidden reasoning, credentials, or full tool payload storage.
- Fail closed when redaction or validation cannot establish safe output.

## 2. Protected assets

- Provider and runtime credentials.
- Customer/business data in prompts and tool results.
- Personal identifiers.
- Source code, repository paths, and internal system names.
- Pricing and internal provider cost.
- Benchmark cases derived from private work.
- Trace integrity and analysis provenance.

## 3. Threat model summary

| Threat                                      | Control                                                                  |
| ------------------------------------------- | ------------------------------------------------------------------------ |
| Malicious JSONL causes resource exhaustion  | Streaming parser, size/field/depth limits, bounded diagnostics.          |
| Trace injects script into HTML report       | Context-aware escaping, no raw HTML from input, strict CSP.              |
| Secrets are copied into normalized output   | Built-in secret patterns, allowlisted content fields, fail-closed scan.  |
| Adapter reads unexpected files              | Explicit paths, no recursive discovery by default, path boundary checks. |
| Dependency executes install-time code       | Lockfile, dependency review, minimized dependencies, provenance checks.  |
| Report calls external resources             | Inline assets, CSP denying network, automated no-fetch test.             |
| Conflicting duplicate events hide tampering | Stable event IDs/digests; conflicting duplicates fail analysis.          |
| Missing data is treated as zero             | Completeness profile and unavailable metrics.                            |
| Recommendation is treated as applied change | `autoApplied: false`; no mutation APIs in v0.1.                          |

## 4. Data minimization

Required default metadata may include counts, timing, status, model/runtime identifiers, content sizes, digests, and outcome labels.

Excluded by default:

- Prompt and completion bodies.
- Tool arguments/results.
- Source code.
- Chat messages.
- Environment variables.
- HTTP headers.
- Email addresses, phone numbers, customer names, and account IDs.

Adapters should derive sizes/digests at source and discard content before emitting canonical events when possible.

## 5. Redaction pipeline

Order:

1. Parse source record within limits.
2. Select allowed fields for the adapter event type.
3. Remove known credential fields.
4. Apply configured identifier removal or protected-key pseudonymization.
5. Scan the sanitized event for remaining strong secret patterns.
6. Fail closed if a credential or strong secret remains.
7. Validate and serialize the canonical event.
8. Emit a category/count-only redaction summary.

Redaction rules and identifier handling are versioned. Required high-entropy correlation IDs are
preserved by default; nullable task/execution IDs may be removed by policy. Optional
pseudonymization may use HMAC-SHA256 only with a protected key-file or approved protected provider
and domain separation. Literal, public, derived, or trace-derived salts are prohibited. The
current Phase 1 package defines this protected-key boundary but fails closed because no approved
field requires pseudonymization yet. Reports may state categories/counts removed but never reveal
matched values or key references. See [REDACTION_SPEC.md](REDACTION_SPEC.md).

## 6. Report security

- Self-contained static HTML; no CDN, remote font, analytics, external image, or client script.
- Strict Content Security Policy including `default-src 'none'`, inline-style allowance only, and
  `script-src 'none'`.
- Escape all trace-derived text.
- No dynamic HTML insertion path for untrusted content; escape text and attribute contexts in the
  static TypeScript renderer.
- No clickable `file://` or custom scheme created from trace input.
- Long content truncated with safe local evidence reference.
- Default report excludes event payload bodies.

## 7. Optional networked adapters

Network access is out of scope for the neutral JSONL MVP. Later networked adapters must:

- Be separate packages.
- Declare endpoints and data fields.
- Require explicit CLI flag and configuration.
- Use least-privilege credentials.
- Never write credentials to analysis or report artifacts.
- Provide timeouts, retries, and certificate validation.
- Pass a security review before release.

## 8. Retention and deletion

Nexus Lens does not manage source-trace retention. It must:

- Tell the operator which output files it created.
- Support a single command to list derived artifacts.
- Avoid hidden caches in v0.1.
- Make derived files safely removable without affecting the source trace.
- Document optional local index retention if SQLite is introduced.

## 9. Supply-chain controls

- Commit lockfiles.
- Pin CI actions to immutable commits where practical.
- Run dependency, license, and secret scans.
- Generate an SBOM for releases.
- Sign release artifacts when release infrastructure is ready.
- Do not accept generated adapters without tests and license provenance.

## 10. Vulnerability response

See root `SECURITY.md`. Do not request public issues for unreleased vulnerabilities or leaked trace data. Maintainers should define a private security contact before the repository becomes public.

## 11. Security release gates

Phase 1 CLI secret, resource-bound, path-identity, and application-level no-network evidence is
complete locally. See [the Phase 1 completion report](evidence/PHASE_1_COMPLETION_REPORT.md).
Phase 2 report injection, CSP, remote-resource absence, compiled no-network, large-input, dependency,
licence, fixture, artifact, and repository-secret evidence is complete locally. See the
[Phase 2 completion report](evidence/PHASE_2_COMPLETION_REPORT.md). This is application-level
evidence, not an operating-system packet-capture claim. Public-release security contact and
dependency-review decisions remain open.

Before v0.1:

- HTML injection fixtures pass.
- Secret fixtures are removed or analysis fails closed.
- No-network test passes in CLI and report generation.
- Path traversal tests pass.
- Malformed and oversized JSONL tests pass.
- Dependency and license review passes.
- Security contact is configured.
