# Nexus Lens Phase 2 Completion Report

- **Evidence date:** 2026-09-13
- **Target milestone:** local analyzer and static report MVP (`v0.1.0` target)
- **Status:** Phase 2 implemented and verified locally; not approved for public or production release
- **Reference commit:** `2dc6390` plus the uncommitted Batch 12 evidence changes described here
- **Reference environment:** Mac14,12; Apple silicon arm64; 10 logical CPUs; 16 GiB RAM; macOS 26.6.2 (25G83); Node.js 24.9.0; pnpm 10.33.0

## 1. Outcome

Phase 2's local control loop is complete on the reference environment:

```text
canonical JSONL
-> bounded validation
-> mandatory redaction
-> deterministic local analysis
-> strict analysis artifact
-> self-contained static HTML report
```

The exact 100,000-event evidence run completed below the 512 MiB peak-resident-memory acceptance
limit. Repeated independent runs produced byte-identical analysis JSON and HTML. The compiled CLI
test matrix denies common Node network entry points during validation, redaction, analysis, and
report generation. The repository remains private, all packages remain private, and no release was
published.

This report completes local Phase 2 evidence. It does **not** approve a public release, claim an
operating-system-level packet-capture proof, establish a service-level performance promise, or add
Phase 3 benchmark/Pareto behavior, runtime adapters, hosted telemetry, automatic remediation, or
Nexus Platform integration.

## 2. Implemented contracts and packages

| Boundary               | Implemented version                                                     | Batch 12 verification meaning                              |
| ---------------------- | ----------------------------------------------------------------------- | ---------------------------------------------------------- |
| Trace contract         | `lens.trace.v0.1` and `lens.trace.v0.2`                                 | Homogeneous files accepted; mixed versions fail explicitly |
| Trace schema package   | `@nexus-lens/trace-schema@0.0.2`                                        | Explicit parsing/serialization and exact numeric strings   |
| Trace reader           | `@nexus-lens/trace-reader@0.0.2`                                        | Bounded streaming, stable diagnostics, duplicate handling  |
| Redaction              | `@nexus-lens/redaction@0.0.2`; policy `0.2`                             | Mandatory allowlisting and residual-secret failure         |
| Analysis contract      | `lens.analysis.v0.1`                                                    | Strict, canonical, deterministic machine artifact          |
| Analyzer configuration | `lens.config.analysis.v0.1`                                             | Strict versioned rule configuration                        |
| Analyzer               | `@nexus-lens/analyzer-core@0.0.2`; analyzer `0.1.0`                     | Bounded streaming reduction and exact metrics              |
| Standard rules         | `@nexus-lens/rules-standard@0.0.1`; rule set `lens.rules.standard.v0.1` | Six deterministic evidence-linked findings                 |
| Static report          | `@nexus-lens/local-report@0.0.1`; renderer `0.1.0`                      | Script-free, self-contained HTML with restrictive CSP      |
| CLI                    | `@nexus-lens/cli@0.0.4`                                                 | `validate`, `redact`, `analyze`, and `report`              |

The six implemented rules are missing outcome, unpriced usage, tool-schema dominance,
model-mediated polling, retry loop, and fallback thrashing. All recommendations remain advisory;
the analysis artifact records `autoApplied: false` and the project does not execute agents or
change routes.

## 3. End-to-end acceptance matrix

| Requirement                     | Evidence                                                                             | Result                                                     |
| ------------------------------- | ------------------------------------------------------------------------------------ | ---------------------------------------------------------- |
| v0.1 compatibility              | Contract, reader, redaction, analyzer, and CLI tests retain v0.1 fixtures            | Pass                                                       |
| v0.2 evidence                   | All approved event types validate, redact, serialize, and reduce                     | Pass                                                       |
| Exact analysis model            | Strict parser, semantic validation, bigint/rational helpers, canonical serialization | Pass                                                       |
| Explainable rules               | Positive, negative, boundary, missing-evidence, ordering, and golden tests           | Pass                                                       |
| Safe local analysis             | Atomic output, source/output identity protection, residual-secret failure            | Pass                                                       |
| Safe local report               | Strict input, contextual escaping, CSP, no scripts/forms/remote resources            | Pass                                                       |
| Determinism                     | Golden tests plus two independent 100,000-event analysis/report runs                 | Pass                                                       |
| No-network application behavior | Compiled subprocess suite with common Node network APIs denied                       | Pass                                                       |
| 100,000-event memory budget     | 255.70 MiB peak for analysis; 66.55 MiB peak for report                              | Pass                                                       |
| Repository checks               | Format, lint, typecheck, tests, build, links, licences, and secret scan              | Pass after the final clean-clone run recorded in Section 9 |

## 4. Synthetic performance fixture

Batch 12 adds `scripts/generate-phase2-performance-trace.mjs`. It deterministically creates an
exact event count, defaults to 100,000 events, refuses an existing output, uses owner-only file
creation, and removes its exact target after generation failure.

The measured fixture contains 10,000 fictional workloads and 10 events per workload:

1. `session.started`
2. `route.selected`
3. `tool.catalog_loaded`
4. `context.measured`
5. `request.completed`
6. `tool.call_completed`
7. `execution.completed`
8. `result.accepted`
9. `outcome.recorded`
10. `task.completed`

All provider, runtime, model, tool, route-policy, outcome, and pricing values are labeled fictional.
The fixture contains no prompts, completions, tool arguments, tool results, credentials, customer
records, private Nexus contracts, or proprietary outcome data. The generated evidence remained in
`/private/tmp` and is not a tracked repository artifact.

| Property               | Value                                                              |
| ---------------------- | ------------------------------------------------------------------ |
| Events                 | 100,000                                                            |
| Workloads              | 10,000                                                             |
| Trace schema           | `lens.trace.v0.2`                                                  |
| UTF-8 bytes            | 66,288,895 (63.22 MiB)                                             |
| SHA-256                | `46b69a635b0a97acc1641ebfdabf340b2517cce1f2031911130173aec986ccaa` |
| Maximum generated line | 830 bytes as observed by the reader                                |
| Reader result          | 100,000 accepted; 0 rejected; 0 ignored; 0 diagnostics             |

The fixture is a throughput and memory-boundary input, not a representative production workload or
a quality benchmark.

## 5. Performance evidence

Measurements use independent Node processes and `process.resourceUsage().maxRSS`, normalized to
bytes. Wall-clock values establish a local engineering baseline only. Filesystem cache, machine
load, Node version, and operating system can change elapsed time and peak memory.

| Operation | Run |                      Input |       Output |   Elapsed |   Peak RSS | 512 MiB budget |
| --------- | --: | -------------------------: | -----------: | --------: | ---------: | -------------: |
| Analyze   |   1 | 100,000 events / 63.22 MiB |  9,125 bytes | 10,164 ms | 255.70 MiB |         49.94% |
| Analyze   |   2 | 100,000 events / 63.22 MiB |  9,125 bytes | 10,135 ms | 253.33 MiB |         49.48% |
| Report    |   1 |        9,125-byte analysis | 24,538 bytes |     11 ms |  66.55 MiB |         13.00% |
| Report    |   2 |        9,125-byte analysis | 24,538 bytes |     13 ms |  66.11 MiB |         12.91% |

First-run analysis throughput was approximately 9,839 events/second and 6.22 MiB/second. No
marketing, capacity-planning, or service-level claim should be inferred from one local synthetic
fixture.

## 6. Determinism evidence

The two independent analysis processes produced the same UTF-8 byte count and SHA-256 digest:

- Analysis bytes: `9,125`
- Analysis SHA-256: `4118cc421b7fc3d61e4ff0d840d122db61300cc40eb8d0a0035a1b8c8f81c587`
- Analysis ID: `sha256:6ab3334b5611c0f124ba3e86aac7f7c0b5d59df05e700ff73ba5190207fe4489`
- Metrics: `55`
- Findings: `0`
- Limitations: `0`

The two independent report processes also produced the same bytes and digest:

- HTML bytes: `24,538`
- HTML SHA-256: `ce027ad51340ad8432910e9e1894eaf40c4051de19b5a8458ab7b37aee346417`

The report is generated from the bounded analysis JSON; it does not reread the original trace.

## 7. Privacy, security, and no-network evidence

The full compiled-process suite runs the CLI with a preload guard that denies common Node network
entry points. It covers the complete trace-to-analysis-to-report path. Report tests additionally
assert a restrictive Content Security Policy and absence of scripts, forms, hyperlinks, remote
fonts, images, styles, and other remote resources.

This is application-level evidence. It is not an operating-system packet capture and cannot prove
that every future dependency is incapable of networking. Nexus Lens has no product telemetry, no
hosted service, no runtime provider call, no ambient credential lookup, and no networked pricing
lookup. Network and telemetry defaults remain disabled.

Mandatory redaction precedes analysis. Raw prompt/completion text, hidden reasoning, source code,
tool arguments, and tool results are outside the trace contract. Analysis and report artifacts
contain approved operational identifiers and aggregates, so operators must still treat them as
potentially sensitive local files.

## 8. Repository, dependency, licence, and artifact audit

### Repository content

- Tracked fixtures are fictional or structural and include provenance records where golden or
  report artifacts need explanation.
- No generated `.lens/`, `dist/`, `node_modules/`, or HTML report artifact is tracked.
- The 100,000-event trace and measured JSON/HTML outputs were created only under `/private/tmp`.
- The repository secret scan passes against tracked content.
- Source packages and the root remain marked `private`; Batch 12 publishes nothing.

### Dependencies and installation

- The pnpm lockfile is committed and package versions are exact.
- `pnpm ignored-builds` reports no automatically ignored dependency build scripts.
- Production runtime code uses Node built-ins and Zod; the remaining dependency set is development
  tooling.
- Observed dependency licence identifiers are MIT, Apache-2.0, Python-2.0, BSD-2-Clause,
  BSD-3-Clause, and ISC. This is engineering evidence, not a substitute for final legal review.
- All nine workspace/root manifests are private and declare Apache-2.0.

### Advisory audit

`pnpm audit --audit-level high` exits successfully with zero high or critical advisories. The audit
reports two moderate entries representing the same development-only advisory through Vitest and
`@vitest/mocker`: [GHSA-82fw-gwwq-j7x9](https://github.com/advisories/GHSA-82fw-gwwq-j7x9),
CVE-2026-84373. The affected path requires exposing the Vite/Vitest development server or browser
mode and abusing a mock redirect to read files. Nexus Lens uses Vitest as a local Node test runner;
it does not expose that server or ship Vitest in the runtime packages.

Batch 12 does not silently perform the advisory's major-version test-runner upgrade. Before public
release, maintainers must upgrade to a fixed compatible Vitest release and rerun the complete gate,
or record an explicit, time-bounded risk acceptance. Development servers must not be exposed to
untrusted networks in the meantime.

## 9. Verification commands and results

The final Batch 12 gate is:

```bash
pnpm check
pnpm audit --audit-level high
pnpm evidence:clean-clone
```

It covers formatting, ESLint, strict TypeScript, the complete unit/contract/integration test suite,
compiled builds, documentation links, package licence consistency, repository secret scanning,
dependency advisories at high-or-greater severity, and installation/build/test behavior from a
fresh temporary clone. The clean-clone script uses the committed repository state plus the exact
Batch 12 patch when run before the owner commit; it does not publish artifacts or mutate the source
checkout.

Results on 2026-09-13:

- `pnpm check`: pass across eight packages; 194 tests pass; eight builds pass; documentation links,
  nine private Apache-2.0 manifests, and tracked/untracked text secret checks pass.
- `pnpm evidence:clean-clone`: pass; offline frozen-lockfile install reused 177 cached packages and
  downloaded zero; uncached typecheck/test/build plus documentation, licence, and secret gates pass.
- `pnpm audit --audit-level high`: pass at its configured threshold; zero high/critical and the two
  moderate development-tree entries described in Section 8.
- `pnpm ignored-builds`: no automatically ignored dependency build scripts.

Performance reproduction uses:

```bash
pnpm build
pnpm perf:generate:phase2 /private/tmp/nexus-lens-phase2-100k.jsonl 100000
pnpm perf:measure:phase2 analyze \
  /private/tmp/nexus-lens-phase2-100k.jsonl \
  /private/tmp/nexus-lens-phase2-analysis.json
pnpm perf:measure:phase2 report \
  /private/tmp/nexus-lens-phase2-analysis.json \
  /private/tmp/nexus-lens-phase2-report.html
```

Use new explicit output paths for repeat measurements because the CLI and generators refuse to
overwrite existing files by default.

## 10. Compatibility

- Node.js 22 or later and pnpm 10 or later are the declared support floor.
- Batch 12 evidence was collected on Node.js 24.9.0, macOS arm64. The clean-clone CI-equivalent
  remains necessary on the declared Node 22 floor and supported CI operating system before release.
- Trace v0.1 and v0.2 are supported only as homogeneous files. Mixed minor versions fail with a
  stable diagnostic.
- Only `lens.analysis.v0.1` is accepted by the current report renderer.
- Existing v0.1 fixtures and source traces are never rewritten.
- Atomic publication guarantees follow the local filesystem. Remote/network filesystems may have
  weaker rename semantics.
- Output is deterministic only for the same canonical input, configuration, analyzer/rule/renderer
  versions, and supported runtime behavior.

## 11. Known limitations

- The report is English-only, static, and contains no filtering, sorting, drill-down, or raw trace
  viewer.
- Analysis is single-file and in-memory state is bounded by configured collection limits; it is not
  a hosted fleet analytics system.
- Duration percentiles use bounded samples and documented nearest-rank semantics.
- Pricing must be present in the trace. Nexus Lens does not fetch provider pricing or reconcile
  invoices.
- Missing or incomplete evidence remains partial/unavailable; the analyzer does not infer absent
  outcomes, costs, routes, retries, or corrections.
- The 100,000-event result is one synthetic reference measurement, not a cross-platform benchmark.
- No Windows or Linux performance measurement is included in this report.
- No runtime-specific adapter, benchmark comparison, Pareto frontier, automatic recommendation,
  remediation, routing, or agent execution is implemented.
- The application-level network denial is not an OS-level packet-capture proof.

## 12. Remaining public-release decisions

Local Phase 2 completion does not close these owner/maintainer gates:

1. Confirm the final product, executable, scope, and package names after naming/trademark review.
2. Configure and monitor a private security contact in addition to GitHub Private Vulnerability
   Reporting.
3. Upgrade Vitest to a fixed compatible release or explicitly accept the documented development
   risk, then rerun all gates.
4. Complete independent maintainer review of public trace, analysis, configuration, rule, CLI, and
   report contracts.
5. Complete final third-party licence/NOTICE and fixture-provenance review.
6. Enable DCO enforcement and approve release signing, SBOM, provenance, registry, and CI workflows.
7. Verify clean CI on the declared Node 22 floor and supported Linux environment.
8. Decide whether `v0.1.0` is published as packages, a CLI binary/package, source only, or remains
   private.

Phase 3 benchmark/Pareto work must receive separate authorization after this evidence is reviewed.

## 13. Rollback

Batch 12 adds only evidence scripts, documentation, and root script entries. To roll it back before
publication, revert the single owner-created Batch 12 commit. Do not reset or rewrite shared
history. The rollback removes:

- `scripts/generate-phase2-performance-trace.mjs`
- `scripts/measure-phase2-performance.mjs`
- the Phase 2 completion report and status/documentation updates
- `perf:generate:phase2` and `perf:measure:phase2` root script aliases

Rollback does not modify source traces, analysis artifacts, report artifacts, Phase 1 evidence, or
the implemented Batches 6–11 packages. Temporary performance files can be deleted independently
from `/private/tmp` because they are reproducible derived artifacts.
