# Nexus Lens Phase 3 Completion Report

- **Evidence date:** 2026-12-30
- **Target milestone:** Benchmark and configuration comparison (`v0.2.0` target)
- **Status:** Phase 3 Batches 13–19 implemented and verified locally; public release remains an owner decision
- **Reference environment:** Apple silicon arm64; macOS 27.3; Node.js v24.9.0; pnpm 10.33.0

## 1. Outcome

Phase 3 completes local, import-only benchmark and configuration comparison on top of the verified
Phase 2 analysis boundary:

```text
versioned benchmark suite (lens.benchmark.suite.v0.1)
+ explicit local run-set manifest (lens.benchmark.run-set.v0.1)
+ strict lens.analysis.v0.1 artifacts
-> bounded comparability & guardrail validation
-> exact bigint/rational/decimal aggregates + descriptive uncertainty
-> exact Pareto frontier (non_dominated_set_only, autoApplied: false)
-> deterministic comparison.json (lens.benchmark.comparison.v0.1)
-> self-contained script-free comparison HTML report
```

A 10,000-run synthetic comparison completed in ~2.75 s at 267.72 MiB peak resident memory (below
the 512 MiB budget) and produced byte-identical `comparison.json` and `report.html` across repeated
runs. All benchmark CLI commands were verified offline under Node network-denial guards. Zero new
external dependencies were added.

## 2. Implemented contracts and packages

| Boundary               | Implemented version                             | Verification meaning                                                    |
| ---------------------- | ----------------------------------------------- | ----------------------------------------------------------------------- |
| ADR-0005               | Approved                                        | Import-only comparison, exact Pareto, descriptive uncertainty           |
| Benchmark model        | `@nexus-lens/benchmark-model@0.0.1`             | Strict suite, run-set, and comparison schemas, codecs, and digests      |
| Benchmark core         | `@nexus-lens/benchmark-core@0.0.1`              | Streaming comparability, exact aggregates, guardrails, Pareto engine    |
| Analyzer core          | `@nexus-lens/analyzer-core@0.0.3`               | `analyzerVersion: 0.2.0` adding exact human-correction duration metrics |
| Local report           | `@nexus-lens/local-report@0.0.2`                | Adds static comparison HTML renderer (`0.1.0`); v0.1 analysis unchanged |
| CLI                    | `@nexus-lens/cli@0.0.5`                         | Adds `benchmark validate`, `benchmark compare`, and `benchmark report`  |
| Fictional public suite | `examples/benchmarks/fictional-support-triage/` | 10 cases × 3 configurations × 3 repetitions = 90 synthetic analyses     |

## 3. End-to-end acceptance matrix

| Requirement                        | Evidence                                                                                  | Result |
| ---------------------------------- | ----------------------------------------------------------------------------------------- | ------ |
| Strict benchmark contracts         | Contract, round-trip, direction, digest, and path-safety unit tests                       | Pass   |
| Phase 2 backward compatibility     | Legacy `analyzerVersion: 0.1.0` fixture parses, renders, and marks correction unavailable | Pass   |
| Complete matrix enforcement        | Missing, duplicate, and mismatched cells fail with `BENCHMARK_MATRIX_MISMATCH`            | Pass   |
| Path & symlink containment         | Relative POSIX checks, symlink-escape blocking, and source/output identity tests          | Pass   |
| Exact arithmetic & guardrails      | BigInt/rational/decimal comparison, currency isolation, and guardrail tests               | Pass   |
| Exact Pareto frontier              | Non-dominated tradeoffs, dominance witnesses, ties, ineligible isolation                  | Pass   |
| Descriptive uncertainty            | Sample counts, coverage, min/max, nearest-rank p50/p95, explicit unavailable CI           | Pass   |
| Safe static comparison HTML report | Strict CSP (`script-src 'none'`), HTML escaping, zero scripts/forms/remote URLs           | Pass   |
| No-network CLI execution           | Compiled subprocess benchmark workflow passes under `deny-network.mjs` preload            | Pass   |
| 10,000-run memory & determinism    | 267.72 MiB peak RSS; byte-identical comparison JSON and HTML across repeat runs           | Pass   |

## 4. Performance and determinism evidence (10,000 runs)

Measured via `pnpm perf:measure:phase3` (`scripts/measure-phase3-performance.mjs`) on a synthetic
500-case × 2-configuration × 10-repetition matrix (10,000 explicitly referenced `lens.analysis.v0.1`
files in a temporary directory):

| Operation           |    Run 1 |    Run 2 |   Output size | Byte-identical | SHA-256                                                            |
| ------------------- | -------: | -------: | ------------: | -------------- | ------------------------------------------------------------------ |
| `benchmark compare` | 2,746 ms | 2,765 ms | 507,694 bytes | Yes            | `af8fdee35b147871ea7c8b0ba6010699424a16609c1aa0b56ef4a73674fd9db6` |
| `benchmark report`  |    29 ms |    27 ms | 198,866 bytes | Yes            | `86636a2e0428958900d3af22f2f0dc5f180821f5e0c252577b697a8e99a55ce9` |

Peak resident set size across file generation plus both comparison and report passes: **267.72 MiB**
(52.29% of the 512 MiB engineering budget).

## 5. Shipped fictional benchmark suite

`examples/benchmarks/fictional-support-triage/` ships 10 fictional support-triage cases, 3
candidate configurations, and 3 repetitions per case (90 synthetic `lens.analysis.v0.1` files):

- Non-dominated set: `cfg-economical-fast`, `cfg-quality-focused`
- Dominated: `cfg-legacy-baseline` (dominated by both non-dominated candidates)
- Ineligible: none (all pass declared quality and zero-high-finding guardrails)

## 6. Known limitations and remaining public-release gates

- Candidate configuration metadata is operator-supplied evidence, not cryptographic proof that a
  runtime honored those settings.
- Inferential confidence intervals remain unavailable (`inference.method_not_approved`) until a
  statistical-method ADR is approved.
- Cross-platform Linux/Windows Node 22 CI confirmation, final naming/trademark clearance, Vitest
  dev-dependency advisory resolution, and public npm publication decisions remain owner gates.
