# ADR-0005: Phase 3 Benchmark Comparison Contracts, Exact Pareto Semantics, and Descriptive Uncertainty

**Status:** Approved

## Context

Phase 2 completed local single-trace analysis (`lens.analysis.v0.1`) and deterministic offline HTML
reporting (`v0.1.0` target). Operators now need to compare candidate agent configurations across
matched benchmark workloads without giving up local-first privacy, exact arithmetic, or read-only
safety.

The draft specifications left several ambiguities that must be settled explicitly before
implementation:

1. `BENCHMARKING_SPEC.md` placed benchmark comparison under v0.1 while `ROADMAP.md`,
   `PRODUCT_SPEC.md`, and ADR-0004 assign it to Phase 3 (`v0.2.0`).
2. Draft CLI and architecture text referenced direct benchmark execution (`benchmark run`) and raw
   case input files, which conflict with the read-only, prompt-free local boundary.
3. `lens.analysis.v0.1` deliberately describes one homogeneous trace and has no case, candidate
   configuration, or repetition fields.
4. `configurationDigest` in `lens.analysis.v0.1` identifies analyzer rules and limits, not the
   candidate runtime/model/workflow configuration being evaluated.
5. Phase 2 records correction counts but not correction duration, which is required for honest
   human-correction-aware unit economics.
6. The draft benchmarking specification mentioned confidence limits without specifying an approved
   statistical model or exact deterministic algorithm.

## Decision

1. **Release alignment:** Assign benchmark and configuration comparison to Phase 3 (`v0.2.0`),
   preserving completed Phase 2 (`v0.1.0`) contracts and golden outputs unchanged.
2. **Import-only comparison:** Phase 3 implements explicit local import and comparison only
   (`benchmark validate`, `benchmark compare`, `benchmark report`). Direct workload execution,
   runner plugins, model-assisted grading, and recursive file discovery remain out of scope.
3. **Safe suite metadata:** `lens.benchmark.suite.v0.1` is strict JSON containing case identities,
   versions, SHA-256 `caseDigest` integrity values, task classes, expected outcome/grader metadata,
   candidate configuration metadata, declared comparison dimensions, and guardrails. Raw case bodies
   and case-content paths are excluded. Digests are integrity identifiers, not anonymization.
4. **Separate benchmark contracts:** Keep `lens.analysis.v0.1` unchanged. Introduce three strict,
   versioned JSON contracts:
   - `lens.benchmark.suite.v0.1`
   - `lens.benchmark.run-set.v0.1` (explicit cell-to-relative-analysis mapping)
   - `lens.benchmark.comparison.v0.1` (deterministic comparison artifact with `sourceObservedThrough`
     and zero filesystem paths or wall-clock timestamps)
5. **Distinct configuration digests:** Distinguish `analysisConfigurationDigest` (analyzer rules and
   limits) from `candidateConfigurationDigest` (runtime/model/policy candidate under evaluation).
6. **Additive correction-duration evidence:** Bump `@nexus-lens/analyzer-core` to `0.0.3`
   (`analyzerVersion: "0.2.0"`) to emit exact `duration.correction.total_ms`,
   `duration.correction.median_ms`, `duration.correction.p95_ms`, and
   `activity.results_accepted_after_correction` metrics from v0.2 `result.corrected` events. Older
   `0.1.0` analyses remain valid inputs whose correction duration is explicitly unavailable.
7. **Descriptive uncertainty only:** Report exact sample counts, case and repetition coverage,
   exact rate numerators/denominators, exact min/max, and nearest-rank median/p95. Mark inferential
   confidence intervals explicitly unavailable (`inference.method_not_approved`) until a separate
   statistical-method ADR is approved.
8. **Hard guardrails before exact Pareto dominance:** Evaluate hard eligibility constraints first
   (required evidence, comparability, currency, and suite guardrails). Compute exact Pareto
   dominance over eligible configurations using `bigint`, rational cross-multiplication, and exact
   decimal scale alignment. Emit the non-dominated set and explicit dominance witnesses with
   `autoApplied: false`; never compute a weighted scalar winner or issue routing changes.

## Consequences

- Zero new external dependencies are required; JSON contracts reuse Zod and exact `bigint` codecs.
- Run-set digests exclude local filesystem paths so identical canonical inputs produce byte-identical
  `comparison.json` and `comparison-report.html` across directories and machines.
- Streaming cell consumption keeps memory bounded even across 10,000 imported analysis artifacts.
- Existing Phase 2 `validate`, `redact`, `analyze`, and `report` commands remain backward-compatible.

## Rejected alternatives

- Adding benchmark fields directly to `lens.analysis.v0.1`.
- Adding a YAML parser dependency for initial suite files.
- Implementing `benchmark run` or runner execution hooks before an execution security ADR.
- Reporting min/max ranges as statistical confidence intervals.
- Computing a weighted score to declare a single "best" configuration.

## Rollback

Remove `packages/benchmark-model`, `packages/benchmark-core`, the `benchmark` CLI subcommands, and
the comparison-report renderer entry point; pin `@nexus-lens/analyzer-core` to `0.0.2`. Existing
`lens.trace.v0.1`/`v0.2` and `lens.analysis.v0.1` artifacts remain untouched and valid.
