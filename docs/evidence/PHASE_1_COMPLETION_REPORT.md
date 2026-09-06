# Nexus Lens Phase 1 Completion Report

- **Evidence date:** 2026-09-05
- **Scope:** Phase 1, Batches 0–5
- **Status:** Implemented and verified locally; not approved for public release
- **Product name:** “Nexus Lens” remains provisional

## 1. Outcome

The Phase 1 neutral-trace vertical slice is complete in the repository. It can validate and redact
canonical `lens.trace.v0.1` JSONL through a local, streaming command-line boundary. The
implementation is deterministic, resource bounded, fail closed, and does not intentionally perform
network access or telemetry.

This report closes the local Batch 5 evidence work. It does **not** approve a public package,
promise production readiness, or implement any Phase 2 analyzer, report, benchmark, runtime adapter,
gateway, or routing behavior.

## 2. Implemented contracts

| Contract             | Version                         | Evidence state                                                            |
| -------------------- | ------------------------------- | ------------------------------------------------------------------------- |
| Canonical trace      | `lens.trace.v0.1`               | Six standard event types covered by contract tests                        |
| Trace reader package | `0.0.1`                         | Streaming, bounded, duplicate-aware reader tested                         |
| Redaction package    | `0.0.1` / `lens.redaction.v0.1` | Structural minimization and residual-secret failure tested                |
| CLI package          | `0.0.1`                         | `validate` and `redact` exercised in process and as compiled subprocesses |

All packages remain private and pre-stable. The Apache-2.0 license is present. No external runtime,
model, customer account, or Nexus Platform dependency is required.

## 3. End-to-end evidence matrix

| Behavior                              | Evidence                                                                                                                                                        |
| ------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Compiled executable starts            | Subprocess tests cover `--help` and `--version`                                                                                                                 |
| Canonical fixture validates           | Six-event fixture returns exact decimal-string counters                                                                                                         |
| Canonical fixture redacts             | Compiled CLI produces the committed golden JSONL                                                                                                                |
| Output is deterministic               | Two independent redactions are byte-identical to the golden output                                                                                              |
| Source remains unchanged              | Source bytes and digest are checked after redaction                                                                                                             |
| Sensitive extension data is minimized | Fixture credential/content fields disappear; approved extension fields remain                                                                                   |
| Schema failure is stable              | Subprocess exits `1` with path-free JSON diagnostics                                                                                                            |
| Security/policy failure is stable     | Subprocess exits `2` without echoing the matched secret                                                                                                         |
| I/O failure is stable                 | Subprocess exits `3` without exposing a local filesystem path                                                                                                   |
| Resource failure is stable            | Subprocess exits `4` with a bounded diagnostic                                                                                                                  |
| Existing target is protected          | A late failure under `--force` preserves the prior target and cleans the temporary file                                                                         |
| Source identity is protected          | A hard-linked output target is rejected                                                                                                                         |
| Network is not required               | The network-denial preload proves it can block common Node network entry points, then the CLI suite passes under it                                             |
| Large input stays within budget       | A near-1 GiB synthetic validation run stayed below the 512 MiB resident-memory objective                                                                        |
| Clean repository reproduction         | `pnpm evidence:clean-clone` creates a temporary Git source snapshot, performs a real non-local clone, installs from the offline lockfile, and runs `pnpm check` |

The committed end-to-end fixtures are wholly fictional. They contain harmless placeholder content,
not customer data, private Nexus data, or realistic credentials.

## 4. Golden-output evidence

Files:

- `tests/fixtures/cli/end-to-end-input.jsonl`
- `tests/fixtures/cli/end-to-end-redacted.jsonl`

SHA-256 digests:

| Fixture         | SHA-256                                                            |
| --------------- | ------------------------------------------------------------------ |
| Input           | `ac212624b27c95b8b041995a4dc6f634e99e5fe15738f9cecc4cc56374e5dc15` |
| Redacted output | `31b25ef2081c9ac148339cc270909bcc20e25298b4b5a14d7292cc3201bbdc5f` |

The input intentionally includes extension fields named `apiKey` and `message`. Redaction removes
those fields while preserving the safe `nested` and `region` extension fields in deterministic key
order. The output contains six LF-terminated canonical records.

## 5. No-network evidence

`apps/cli/tests/helpers/deny-network.mjs` is loaded into compiled CLI subprocesses with Node's
`--import` mechanism. It replaces `fetch` and common `node:http`, `node:https`, `node:net`,
`node:tls`, `node:dgram`, and `node:dns` request/connect entry points with fail-fast guards.

The test first attempts a blocked operation and asserts the guard is active. It then runs the CLI
success and failure matrix under the same preload. No command requires the network to complete.

This is application-level proof for the exercised Node entry points, not an operating-system packet
capture or a claim that every future dependency is incapable of networking. Phase 2 report
generation must add its own no-fetch/CSP evidence.

## 6. Large-file performance evidence

### Reference environment

| Property         | Value                                                  |
| ---------------- | ------------------------------------------------------ |
| Operating system | macOS 26.6.2, build 25G83                              |
| Hardware         | Mac14,12; Apple M2 Pro; 10 logical CPUs; 16 GiB memory |
| Node.js          | `v24.9.0`                                              |
| pnpm             | `10.33.0`                                              |
| Command          | Compiled `validate --json` path through `runCli`       |

### Result

| Measurement                       |                                 Value |
| --------------------------------- | ------------------------------------: |
| Requested synthetic size          |                   1,073,700,000 bytes |
| Actual input size                 | 1,073,698,755 bytes (1023.958926 MiB) |
| Share of 1 GiB reader ceiling     |                               99.996% |
| Events accepted                   |                               207,660 |
| Rejected / ignored / diagnostics  |                             0 / 0 / 0 |
| Peak buffered line                |                           5,170 bytes |
| Elapsed time                      |                             97,839 ms |
| Throughput                        |                       10.465754 MiB/s |
| Maximum resident set size         |    231,653,376 bytes (220.921875 MiB) |
| Share of 512 MiB memory objective |                              43.1488% |
| Exit code                         |                                     0 |

The reader stayed under both the 1 GiB input ceiling and the 512 MiB resident-memory objective. The
synthetic file SHA-256 was
`4ba92e2aa73f50d7397e573456fc8bdd23a5c710f7fce648a430ec8667fcb6c5`.

This is one reference run over deliberately repetitive, synthetic, valid data. It establishes a
bounded acceptance point; it is not a cross-platform benchmark, a percentile latency study, or a
measurement of redacted-output write throughput.

## 7. Reproduction commands

```bash
pnpm install --frozen-lockfile
pnpm check
pnpm evidence:clean-clone

pnpm perf:generate /absolute/safe/path/phase1-large.jsonl
pnpm perf:measure /absolute/safe/path/phase1-large.jsonl
```

The large-trace generator refuses an existing output and writes with owner-only permissions. Its
default target is just below the reader's 1 GiB input limit. Generated performance traces are local
evidence artifacts and must not be committed.

## 8. Privacy, security, and supply-chain result

- Redaction happens before output publication.
- A strong residual secret produces no redacted event.
- CLI diagnostics do not include trace values or source/output paths.
- Exact bigint counters cross JSON boundaries as canonical decimal strings.
- Publication uses a private sibling temporary file and preserves an existing target on failure.
- Tests cover path identity, hard links, force/no-force behavior, bounded errors, and cleanup.
- `pnpm check` includes formatting, lint, typecheck, tests, build, documentation links, package
  licenses, and repository secret-pattern checks.
- Batch 5 added no external package dependency and made no lockfile change.

## 9. Compatibility and remaining release gates

Local evidence was collected on macOS/arm64 with Node 24. The repository declares Node 22 or newer;
the configured CI target remains Node 22 on Ubuntu. That CI result can only be confirmed after the
owner commits and pushes this batch. Windows and network-filesystem publication semantics remain
unverified.

Before any public v0.1 release, maintainers must still:

1. Confirm the final product/package name.
2. Configure a private public-facing security contact.
3. Obtain a maintainer review of public contracts.
4. Confirm the post-push Node 22/Ubuntu CI result.
5. Complete Phase 2 analysis and offline report requirements.
6. Produce the approved release artifacts, SBOM, checksums, and provenance.

## 10. Known limitations

- Input must already be canonical `lens.trace.v0.1` JSONL; runtime adapters are not implemented.
- Keyed identifier pseudonymization remains unavailable and fails closed when requested.
- Exact duplicate detection retains up to 250,000 event IDs in memory.
- Analysis, findings, benchmarks, HTML reports, and report-level injection/no-fetch tests belong to
  Phase 2 or later.
- The no-network proof covers the exercised CLI and common Node APIs, not OS-level packet capture.
- Atomic publication guarantees depend on the local filesystem.
- Performance evidence is one reference-machine run and should be repeated on supported release
  targets before a production claim.

## 11. Rollback

Batch 5 changes only tests, synthetic fixtures, local evidence scripts, package scripts, and
documentation. A maintainer can roll back the eventual Batch 5 commit without changing the
`lens.trace.v0.1`, `lens.redaction.v0.1`, reader, or CLI contracts. The generated near-1 GiB trace
is temporary, was never added to the repository, and must be deleted after evidence capture.
