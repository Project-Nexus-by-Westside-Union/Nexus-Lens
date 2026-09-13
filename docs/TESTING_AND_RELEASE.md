# Nexus Lens Testing and Release Specification

## 1. Test layers

### Unit

- Decimal/bigint serialization.
- Version parsing.
- Redaction strategies.
- Metric reducers.
- Every standard rule: positive, negative, boundary, missing-data cases.
- Trace v0.1/v0.2 version dispatch and exact numeric conversion.

### Contract

- Valid fixture per event type.
- Invalid required field.
- Unsupported major version.
- Homogeneous v0.1 and v0.2 acceptance; mixed minor versions fail explicitly.
- Forward-compatible extension preservation.
- Duplicate and conflicting event behavior.
- Adapter conformance suite.

### Integration

- JSONL -> redaction -> analysis JSON.
- Analysis JSON -> self-contained HTML.
- Full CLI exit codes and diagnostics.
- Incomplete trace behavior.
- Missing pricing/outcome behavior.
- Large streaming fixture.

Phase 1 includes focused in-process coverage for CLI argument handling, exit-code categories, JSON
summaries, source preservation, force/no-force behavior, identity rejection, fail-closed
publication, and temporary-file cleanup. Batch 5 adds compiled-process exit-code coverage, golden
output, application-level no-network proof, a clean-clone check, and measured near-1 GiB input
evidence. See [the Phase 1 completion report](evidence/PHASE_1_COMPLETION_REPORT.md).

Batch 7 adds strict valid/invalid contracts for `lens.analysis.v0.1` and
`lens.config.analysis.v0.1`, exact-value round trips beyond JavaScript's safe integer range,
semantic identity/reference checks, fixed digest vectors, and byte-identical canonical JSON golden
artifacts. No analysis calculation is claimed by those contract tests.

Batch 8 adds focused reducer coverage for homogeneous trace v0.1/v0.2 input, deterministic analysis
identity, exact currency separation, explicit-zero cost, incomplete pricing, missing outcomes,
partial lifecycle evidence, non-monotonic ordering, nearest-rank duration percentiles, resource
failure poisoning, and the CLI's no-reparse redacted-event handoff.

Batch 9 adds 31 focused standard-rule tests: positive, negative, exact-boundary, and missing-evidence
coverage for every initial rule; completed and failed unpriced requests; exact threshold override
and configuration-digest behavior; order-dependent suppression; internal resource poisoning; a
labeled fictional all-positive fixture; stable finding IDs/evidence ordering; and byte-identical
repeated analysis against golden findings. Analyzer-core also tests exact plugin/config alignment,
rule-set version identity, finding ownership, and finalization failure poisoning.

Batch 10 adds end-to-end `analyze` coverage for default and explicit configuration, deterministic
machine summaries, complete/partial/unavailable evidence, mandatory redaction and residual-secret
rejection, invalid and oversized configuration, standard-rule resource failure, protected
trace/configuration/output identities, existing-output preservation, and temporary-file cleanup.
Compiled subprocess tests reproduce a reviewed fictional golden `lens.analysis.v0.1` artifact
byte-for-byte, exercise safe failure exits, and run analysis with common Node network entry points
denied.

Batch 11 adds deterministic local-report coverage for strict analysis input, every required report
section, exact large-value presentation, complete/partial/unavailable evidence, restrictive CSP,
absence of scripts/forms/links/remote resources, contextual escaping of hostile HTML and URL text,
accessible inline SVG, and the bounded report builder. CLI tests cover safe `report` publication,
source and existing-output preservation, protected input/output identity, invalid and oversized
analysis input, human/JSON summaries, and strict arguments. Compiled subprocess tests reproduce a
reviewed structural hash/byte/headings snapshot, exercise `analyze` -> `report`, and run report
generation with common Node network entry points denied.

Batch 12 adds a deterministic exact-count synthetic performance generator and independent-process
measurement harness. Two 100,000-event analysis runs and two report runs produced byte-identical
outputs while remaining below the 512 MiB peak-resident-memory budget. The final audit covers a
clean clone, application-level no-network behavior, fixtures/provenance, tracked artifacts,
licences, install scripts, dependencies, secrets, compatibility, and known limitations. See the
[Phase 2 completion report](evidence/PHASE_2_COMPLETION_REPORT.md).

### Security

- Secret patterns.
- HTML/script injection.
- Path traversal.
- Oversized/deep JSON.
- Malformed UTF-8 where supported.
- Symlink/path-boundary behavior.
- No-network analysis and report verification through the compiled CLI.

### Snapshot/golden

- Stable analysis JSON from fixed fixtures.
- Stable finding IDs and evidence references.
- Expected report model.

Avoid brittle full-HTML snapshots; test meaningful structure, accessibility, CSP, and absence of remote URLs.

## 2. Synthetic fixture matrix

At minimum:

1. Clean completed session.
2. Completed but missing outcome.
3. Failed primary + successful fallback.
4. Retry loop.
5. Large tool schema with mostly unused tools.
6. Large repeated tool result.
7. Cache hit and cache-expiry pattern.
8. Low-cost result requiring material human correction.
9. Unpriced usage.
10. Secret and HTML injection attempt.
11. Conflicting duplicate event.
12. Partial/out-of-order trace.

## 3. Coverage expectations

Coverage percentage alone is not a release gate. Required behaviors and negative cases must be present. Critical schema, redaction, monetary arithmetic, and security branches require explicit tests.

## 4. Release artifacts

- CLI package/binaries as supported.
- NPM packages for public contracts/adapters if approved.
- Source archive.
- SBOM.
- Checksums.
- Signed provenance when infrastructure is ready.
- Changelog and migration notes.
- Fixture compatibility report.

## 5. Versioning

Project package versions use semantic versioning. Public artifact schemas have their own version IDs and compatibility policy. A package patch release must not silently change rule semantics or schema meaning.

Rule behavior changes require:

- Rule-version bump.
- Fixture updates.
- Changelog entry.
- Explanation of expected finding changes.

## 6. v0.1 release gate

The Phase 1 CLI and Phase 2 Batches 6–12 have local evidence. The exact 100,000-event measurement,
deterministic repeat outputs, clean-clone verification, and final Phase 2 completion audit are
recorded in the [Phase 2 completion report](evidence/PHASE_2_COMPLETION_REPORT.md). The local v0.1
engineering gate is complete. All packages remain private pending maintainer review and the public
release decisions documented in that report.

- All P0 product requirements pass.
- All required security gates pass.
- `pnpm check` passes from a clean clone.
- The synthetic example works offline.
- Report makes no external requests.
- No secrets or private Nexus/customer data are present.
- License and security contact are approved.
- At least one maintainer other than the implementing agent reviews public contracts.
- Known limitations are documented.

Benchmark comparison and Pareto dominance are Phase 3/v0.2 gates, not v0.1 gates.

## 7. Rollback

Releases are immutable. A broken release is deprecated and replaced by a fixed version. Do not rewrite published packages/tags. Document schema migration or pinning guidance.
