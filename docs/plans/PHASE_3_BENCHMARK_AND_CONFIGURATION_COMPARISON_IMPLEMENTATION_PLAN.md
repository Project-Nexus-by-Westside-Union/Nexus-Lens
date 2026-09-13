# Nexus Lens: Phase 3 Benchmark and Configuration Comparison Implementation Plan

- **Document version:** 1.0.0
- **Target release:** `v0.2.0`
- **Status:** Proposed for owner review; no Phase 3 implementation is authorized by this document
- **Date:** 2026-09-13
- **Governance:** [`AGENTS.md`](../../AGENTS.md) applies in full

## 1. Objective

Implement the smallest trustworthy, deterministic, local comparison product on top of the verified
Phase 2 analyzer and report boundary:

```text
versioned benchmark suite
+ explicit local run-set manifest
+ strict lens.analysis.v0.1 artifacts
-> bounded comparability validation
-> exact per-case and per-configuration aggregates
-> hard quality/privacy/policy eligibility gates
-> deterministic Pareto frontier
-> versioned comparison.json
-> self-contained private comparison report.html
```

The operator must be able to compare at least two candidate agent configurations on exactly the
same versioned work, see which evidence is missing or incomparable, inspect cost, quality, latency,
reliability, and human-correction tradeoffs, and identify non-dominated candidates for human review.

Phase 3 remains local-first, read-only, and offline. It does not run an agent, call a model, contact
a provider, discover files recursively, change a production route, or choose a single automatic
winner.

## 2. Entry state

Phase 2 Batches 6–12 are committed at `07c9451` and evidenced in
[`PHASE_2_COMPLETION_REPORT.md`](../evidence/PHASE_2_COMPLETION_REPORT.md).

Available foundations:

- Homogeneous `lens.trace.v0.1` and `lens.trace.v0.2` ingestion.
- Mandatory structural redaction and residual-secret failure.
- Bounded streaming reduction and exact metric values.
- Strict deterministic `lens.analysis.v0.1` artifacts.
- Six explainable, advisory standard rules.
- Safe atomic CLI publication.
- Self-contained, script-free local HTML reports.
- Application-level no-network and 100,000-event performance evidence.

The worktree was clean when this plan was prepared. No benchmark package, benchmark schema, result
manifest, comparison artifact, Pareto implementation, or comparison report currently exists.

## 3. Required specification alignment

Implementation must not begin by silently choosing answers to the following gaps.

### 3.1 Release-number conflict

[`BENCHMARKING_SPEC.md`](../BENCHMARKING_SPEC.md) says comparison is ready for `v0.1`, while the
roadmap, product specification, ADR-0004, and completed Phase 2 evidence assign benchmark comparison
to Phase 3/`v0.2.0`.

Recommendation: treat the benchmarking specification's final release gate as `v0.2.0`. Do not
retroactively expand the locally completed v0.1 scope.

### 3.2 Execution versus import boundary

The draft architecture says `benchmark-core` runs workloads through an external runner, and the
draft CLI includes `benchmark run`. Agent execution would cross the repository's read-only scope
and introduce runtime credentials, network behavior, and adapter coupling before those contracts
exist.

Recommendation: Phase 3 supports **explicit local import and comparison only**. It consumes analysis
artifacts created outside the benchmark comparator. Direct execution and runner plugins require a
later ADR and security review.

### 3.3 Raw case-content boundary

The draft suite example references case input files. Nexus Lens intentionally excludes prompt
bodies, source code, tool arguments/results, and customer content from its public artifacts. The
comparator does not need case bodies to prove matched evaluation.

Recommendation: the initial suite contract contains safe case identities, versions, integrity
digests, task classes, outcome definitions, grader versions, and provenance classifications—but no
raw case content or content path. Case execution stays outside Nexus Lens. A digest proves identity;
it is not anonymization and must not be used to publish private, low-entropy case data.

### 3.4 Analysis-to-case mapping gap

`lens.analysis.v0.1` deliberately represents one homogeneous trace and has no benchmark case,
candidate configuration, or repetition fields. Reinterpreting it would make the completed contract
unstable.

Recommendation: keep `lens.analysis.v0.1` unchanged. Add a separate strict local run-set manifest
that maps each case/configuration/repetition cell to one relative analysis-artifact reference. The
comparison output records stable artifact identities, never source filesystem paths.

### 3.5 Candidate configuration versus analyzer configuration

`configurationDigest` in `lens.analysis.v0.1` identifies analyzer rules and limits. It does not
identify the runtime/model/tool/prompt configuration under evaluation.

Recommendation: use the terms `analysisConfigurationDigest` and `candidateConfigurationDigest` at
the benchmark boundary. Never infer a candidate runtime configuration from the analyzer digest.

### 3.6 Human-correction metric gap

Phase 2 records result-correction count but does not publish total or percentile correction duration.
Human-correction-aware unit economics cannot be calculated honestly from count alone.

Recommendation: add deterministic correction-duration metrics to the analyzer before the comparator
claims this capability. Older analysis artifacts remain valid but expose correction time as
unavailable. The analyzer and package versions must change, golden artifacts must be updated, and a
migration note must describe the additive metric behavior.

### 3.7 Uncertainty language

The draft specification requests confidence limits without choosing a statistical population,
confidence level, or deterministic exact algorithm. A confidence interval chosen during coding
would be an unreviewed analytical claim.

Recommendation: v0.2 reports **descriptive uncertainty**: exact sample size, successes/failures,
minimum, maximum, nearest-rank median/p95 where applicable, case coverage, and repetition coverage.
It must label inferential confidence intervals unavailable until a statistical-method ADR is
approved. The report may not call min/max ranges confidence intervals.

### 3.8 “Best configuration” language

One configuration may be cheaper while another is faster or more reliable. A scalar score would
hide operator priorities and allow weights to manufacture a winner.

Recommendation: apply hard eligibility constraints first, then calculate exact Pareto dominance
across declared dimensions. Report the non-dominated set and explicit dominance evidence. Do not
compute an overall score or select a production route.

Approval of this plan approves these recommendations for the implementation sequence. A different
resolution requires revising this plan and, where noted, approving an ADR before code changes.

## 4. Scope

### Included

- Strict `lens.benchmark.suite.v0.1` JSON contract.
- Strict `lens.benchmark.run-set.v0.1` local import manifest.
- Strict deterministic `lens.benchmark.comparison.v0.1` artifact.
- Exact candidate-configuration, case, repetition, dimension, guardrail, coverage, descriptive
  uncertainty, eligibility, and Pareto structures.
- Safe relative analysis-file references with bounded explicit enumeration.
- Strict import of existing `lens.analysis.v0.1` artifacts.
- Comparability gates before aggregation or dominance.
- Exact cost, quality, latency, reliability, and correction aggregates when evidence permits.
- Human-correction-duration metrics added to analyzer output with versioning and migration notes.
- `nexus-lens benchmark validate`, `benchmark compare`, and `benchmark report` commands.
- A deterministic, self-contained comparison report with no external requests or client script.
- A fictional public suite with at least 10 cases, two configurations, and repeated results.
- Security, determinism, mismatch, performance, clean-clone, and completion evidence.

### Explicitly excluded

- Running benchmark cases or invoking external runners.
- Agent, model, runtime, browser, shell, or tool execution.
- OpenClaw, Hermes Agent, Pi, provider, or OpenTelemetry adapters.
- Model-assisted grading or networked grader calls.
- Raw prompt, completion, hidden-reasoning, source-code, case-body, tool-argument, or tool-result
  storage.
- Recursive directory discovery or automatic import of every file in a folder.
- Hosted storage, telemetry, accounts, dashboards, or multi-tenancy.
- Automatic route changes, remediation, configuration mutation, or winner selection.
- Cross-currency conversion, networked pricing lookup, or invoice reconciliation.
- Statistical confidence intervals without a separately approved method.
- Baseline-over-time regression, SARIF export, SQLite, and interactive report filtering.
- Public npm publication or a production release.

## 5. Proposed public contracts

The exact fields below are proposed design requirements. Batch 13 owns final Zod schemas, explicit
TypeScript types, codecs, limits, migration notes, and golden fixtures.

### 5.1 Benchmark suite: `lens.benchmark.suite.v0.1`

The suite is safe metadata describing what must be matched. It is JSON in the first release so the
repository can reuse its strict JSON boundary without adding a YAML parser.

```typescript
interface BenchmarkSuiteJson {
  schemaVersion: 'lens.benchmark.suite.v0.1';
  suiteId: string;
  suiteVersion: string;
  title: string;
  description: string;
  provenance: BenchmarkProvenanceJson;
  repetitionsPerCase: string;
  cases: BenchmarkCaseJson[];
  configurations: CandidateConfigurationJson[];
  dimensions: ComparisonDimensionJson[];
  guardrails: ComparisonGuardrailJson[];
}
```

Each case declares:

- Stable `caseId` and `caseVersion`.
- `caseDigest` over the executor-owned canonical case definition.
- Safe `taskClass`, difficulty/category labels, and synthetic/licensed/private classification.
- Expected `outcomeType`, `unit`, `qualityScale`, and `graderVersion`.
- Whether completion, acceptance, and quality evidence are required.

Each candidate configuration declares safe, bounded metadata rather than credentials or full
configuration bodies:

- `configurationId`, version, and candidate configuration digest.
- Runtime/model/provider IDs and versions.
- Infrastructure class: `local`, `hosted`, or `hybrid`.
- Version IDs for identity/workflow, tool catalog, context/compaction, cache, retry, fallback,
  timeout, policy, and grader-relevant behavior.
- Declared pricing currency and pricing effective/version IDs.

The suite must have at least two unique configurations and one case. The shipped Phase 3 fixture
must have at least ten cases. Collections are explicitly bounded and canonically sorted.

### 5.2 Run-set manifest: `lens.benchmark.run-set.v0.1`

```typescript
interface BenchmarkRunSetJson {
  schemaVersion: 'lens.benchmark.run-set.v0.1';
  suiteDigest: string;
  entries: BenchmarkRunEntryJson[];
}

interface BenchmarkRunEntryJson {
  caseId: string;
  caseVersion: string;
  configurationId: string;
  configurationVersion: string;
  repetition: string;
  analysisRef: string;
  candidateConfigurationDigest: string;
}
```

Rules:

- `analysisRef` is a normalized relative POSIX-style path resolved beneath the run-set manifest's
  directory.
- Absolute paths, empty segments, `.`/`..`, NUL, backslashes, URL schemes, symlink escapes, and
  lexical/real-path identity with an output are rejected.
- Every referenced file is a regular file and must pass the existing strict 64 MiB
  `lens.analysis.v0.1` parser and identity checks.
- The manifest explicitly lists every cell. No directory recursion, globbing, or ambient discovery
  occurs.
- A case/configuration/repetition tuple is unique.
- A complete run set contains exactly the declared Cartesian matrix. Missing or extra cells fail
  comparison; a future partial-comparison mode requires a separate contract.
- Source references and absolute paths never enter `comparison.json` or report output.

### 5.3 Comparison artifact: `lens.benchmark.comparison.v0.1`

```typescript
interface BenchmarkComparisonJson {
  schemaVersion: 'lens.benchmark.comparison.v0.1';
  comparisonId: string;
  comparatorVersion: string;
  suiteDigest: string;
  runSetDigest: string;
  sourceObservedThrough: string;
  scope: BenchmarkComparisonScopeJson;
  coverage: BenchmarkCoverageJson;
  dimensions: ComparisonDimensionJson[];
  configurations: ConfigurationComparisonJson[];
  paretoFrontier: ParetoFrontierJson;
  limitations: BenchmarkLimitationJson[];
}
```

Each configuration result contains:

- Eligibility status and stable reason codes.
- Exact case/repetition coverage.
- Exact aggregates for each declared dimension.
- Descriptive uncertainty and availability for every dimension.
- Guardrail results.
- Pareto status: `non_dominated`, `dominated`, or `ineligible`.
- Sorted IDs of configurations that dominate it and per-dimension evidence.

The artifact contains no source paths, current timestamp, hostname, username, credentials, case
content, free-form runtime output, or random ID.

## 6. Deterministic identity and canonicalization

### Suite digest

```text
canonical lens.benchmark.suite.v0.1 JSON
-> SHA-256
-> suiteDigest
```

### Run-set digest

The run-set digest excludes filesystem path spelling. It is derived from canonical sorted tuples of:

```text
case ID/version
+ configuration ID/version/digest
+ repetition
+ strict analysis ID
+ trace digest
+ analysis configuration digest
+ analyzer/rule-set versions
```

### Comparison identity

```text
suiteDigest
+ runSetDigest
+ comparatorVersion
+ benchmark-model schema version
-> comparisonId
```

Collections use explicit serializers and locale-independent lexical ordering. Identical canonical
suite/run identities and comparator versions produce byte-identical comparison JSON and HTML. A
wall-clock publication time may appear only in a separate non-deterministic manifest, not in the
comparison artifact.

## 7. Comparability and eligibility gates

Gates run before any configuration is described as comparable or Pareto-efficient.

### 7.1 Matrix integrity

- Every declared case/configuration/repetition cell exists exactly once.
- Case and configuration IDs/versions match the suite.
- Candidate configuration digests match.
- Repetition numbers are canonical, one-based, contiguous, and within the declared count.
- Each analysis represents exactly one task/case attempt; `activity.tasks` must equal one.

### 7.2 Analysis compatibility

For the initial slice, all imported analyses must use:

- The same supported `lens.analysis.v0.1` schema.
- The same analyzer version.
- The same analysis configuration digest.
- The same sorted rule-set versions.
- The same redaction-policy version.
- A trace schema version allowed by the suite; mixed evidence contracts are rejected by default.

Relaxing these requirements needs explicit compatibility evidence and a later contract revision.

### 7.3 Outcome and grader comparability

- Outcome type, unit, quality scale, and grader version match the case declaration.
- Quality values for different outcome types, units, scales, or graders are never combined.
- Missing required completion, acceptance, outcome, or quality evidence makes the configuration
  ineligible for dimensions that require it.
- An unavailable metric remains unavailable; it is never converted to zero.

### 7.4 Cost comparability

- All compared monetary values use one declared ISO 4217 currency.
- Every request cost inside a case attempt is included, including failures, retries, and fallbacks.
- Pricing-version provenance is retained and displayed.
- Missing pricing makes cost dimensions unavailable and may make a configuration ineligible.
- No exchange rate or normalization is invented.

### 7.5 Policy and safety constraints

- Suite guardrails are applied before Pareto comparison.
- A declared privacy, policy, capability, or safety violation makes a configuration ineligible even
  when cheaper or faster.
- Candidate declarations are evidence supplied by the benchmark operator, not cryptographic proof
  that a runtime honored the configuration. Reports state this limitation until signed provenance
  exists.

## 8. Exact aggregation semantics

- Counts, units, bytes, durations, and money use `bigint`.
- Rates and means use unreduced or canonically reduced rational numerator/denominator pairs.
- Exact decimals align scales using integer arithmetic.
- Money is grouped by currency and retains sorted pricing-version provenance.
- Nearest-rank p50/p95 follows the documented Phase 2 percentile method.
- No `number`, binary floating point, locale-sensitive parse, or formatted display string enters a
  comparison decision.

The primary aggregation gives every declared case equal weight. Because the initial suite requires
the same repetition count for every case/configuration cell, a run-level mean and the case-macro mean
have the same weighting. The artifact still records per-case aggregates so this property is
inspectable and future unequal-repetition support cannot silently change semantics.

Required comparison dimensions when evidence is complete:

| Dimension                 | Direction | Exact source                                                                    |
| ------------------------- | --------- | ------------------------------------------------------------------------------- |
| Quality                   | Maximize  | Comparable outcome quality score by case/grader                                 |
| Cost per accepted outcome | Minimize  | Total in-boundary request cost / accepted outcomes                              |
| End-to-end task latency   | Minimize  | Completed/failed task duration distribution                                     |
| Completion rate           | Maximize  | Completed attempts / eligible attempts                                          |
| Acceptance rate           | Maximize  | Accepted results / known results                                                |
| Human correction rate     | Minimize  | Corrected results / known results                                               |
| Human correction time     | Minimize  | Total correction duration / accepted outcomes or corrected results, as declared |

The suite selects a bounded subset and direction. It may not reverse the semantic direction of a
known dimension.

## 9. Descriptive uncertainty

Every configured dimension displays:

- Eligible sample count.
- Missing/unavailable sample count.
- Case coverage and repetition coverage.
- Exact success/failure counts for rates.
- Exact minimum and maximum for scalar samples.
- Nearest-rank median and p95 when applicable.
- A stable limitation when sample size is below a documented threshold.

Inferential confidence bounds, p-values, Bayesian posteriors, and claims of statistical significance
are not part of the initial slice. Their absence must be visible, not silently omitted.

## 10. Pareto frontier semantics

For eligible configurations `A` and `B`, `A` dominates `B` only when:

1. Every declared dimension is available and comparable for both.
2. `A` is no worse than `B` on every dimension using exact arithmetic.
3. `A` is strictly better than `B` on at least one dimension.

Exact comparison rules:

- Integers and money compare as `bigint` after currency validation.
- Rational values compare by cross multiplication; denominators are positive and bounded.
- Exact decimals compare after scale alignment.
- Missing/unavailable never equals zero and never participates in dominance.

Configurations with equal values on every dimension are equivalent and both non-dominated unless a
different eligible configuration dominates both. Dominated configurations list every dominating
configuration in sorted order, plus at least one compact inspectable dominance witness. Ineligible
configurations never appear on the frontier.

The output is a set, not a ranking. No weights, scalar score, tie-break winner, or automatic route
selection is permitted.

## 11. Package boundaries

### `packages/benchmark-model`

- Owns the three strict JSON contracts, parsers, codecs, limits, ordering, and identity helpers.
- Reuses exact metric primitives from `report-model` only through a reviewed public export.
- Does not read files, aggregate runs, calculate Pareto dominance, render HTML, or access network.

### `packages/benchmark-core`

- Consumes parsed suite/run metadata and strict `LensAnalysis` values.
- Validates matrix/comparability, aggregates exact metrics, applies guardrails, and calculates the
  Pareto set.
- Has no filesystem, HTML, CLI, runtime, adapter, or network behavior.

### `packages/analyzer-core`

- Adds versioned correction-duration metrics needed for human-intervention economics.
- Does not gain benchmark or cross-configuration state.

### `packages/local-report`

- Adds a separate strict comparison-report entry point.
- Preserves existing `lens.analysis.v0.1` renderer bytes and behavior.
- Uses the same script-free CSP, contextual escaping, accessibility, deterministic rendering, and
  bounded output requirements.

### `apps/cli`

- Resolves explicit suite, run-set, analysis, and output paths.
- Enforces file-size, path, regular-file, symlink, identity, and atomic-publication rules.
- Orchestrates model/core/report packages without implementing analytical semantics itself.

Do not create packages until their first real consumer and contract exist. Do not create runner or
adapter packages in Phase 3.

## 12. CLI surface

Proposed commands:

```text
nexus-lens benchmark validate <suite.json> [--json]
nexus-lens benchmark compare <suite.json> --runs <run-set.json> --out <comparison.json> [--force] [--json]
nexus-lens benchmark report <comparison.json> --out <report.html> [--force] [--json]
```

Behavior:

- `validate` checks only the suite contract and semantic identity.
- `compare` validates suite/run-set contracts, resolves every explicitly declared analysis reference,
  validates every analysis strictly, enforces comparability, calculates exact aggregates/Pareto,
  and atomically publishes canonical comparison JSON.
- `report` validates only `lens.benchmark.comparison.v0.1`, renders in memory within a hard limit,
  then atomically publishes HTML.
- Existing `validate`, `redact`, `analyze`, and `report` behavior remains unchanged.
- `benchmark run`, recursive import, networked graders, and ambient configuration discovery are not
  recognized commands.

Diagnostics use stable codes and safe fixed messages. They must not reveal absolute paths, case
content, raw analysis JSON, credentials, or runtime output.

## 13. Resource limits

Initial hard ceilings to review in Batch 13:

| Resource                        |             Proposed ceiling |
| ------------------------------- | ---------------------------: |
| Suite JSON                      |                       16 MiB |
| Run-set JSON                    |                       32 MiB |
| Comparison JSON input           |                       64 MiB |
| Cases                           |                        1,000 |
| Configurations                  |                           64 |
| Repetitions per case            |                          100 |
| Explicit run entries            |                      100,000 |
| Dimensions                      |                           16 |
| Guardrails                      |                           64 |
| Limitations                     |                       10,000 |
| Referenced analysis artifact    |         Existing 64 MiB each |
| Total referenced analysis bytes | 1 GiB per compare invocation |
| Static HTML output              |     Existing 128 MiB ceiling |

The comparator processes analysis files sequentially and retains bounded aggregates, not every
analysis object or source file simultaneously. It fails closed before publishing partial output.

## 14. Implementation batches

Every batch stops for owner review and commit. Authorization for one batch does not authorize the
next.

### Batch 13 — Contract alignment and benchmark model

- Approve ADR-0005 for import-only comparison, separate benchmark contracts, exact Pareto semantics,
  descriptive uncertainty, and no scalar winner.
- Update benchmarking, product, architecture, CLI, report-model, analysis, testing, and privacy specs.
- Implement `packages/benchmark-model` strict schemas, codecs, bounds, identities, and golden tests.
- Add migration notes for all three initial benchmark schemas.

Exit: the three artifacts parse/serialize deterministically without calculating a comparison.

### Batch 14 — Correction evidence and run-set loader

- Add exact correction-duration metrics and version/migration updates to analyzer core.
- Implement safe CLI-owned loading of explicitly referenced analysis artifacts.
- Enforce relative-path containment, file identity, byte totals, matrix uniqueness, and source-path
  omission.
- Add compatibility fixtures for older analyses with unavailable correction time.

Exit: a complete bounded local run set is loaded safely into typed comparison inputs.

### Batch 15 — Comparability and exact aggregates

- Implement matrix, analyzer, trace, redaction, rule-set, case, grader, outcome, pricing, and policy
  comparability gates.
- Implement exact per-case and per-configuration aggregates.
- Implement descriptive uncertainty and explicit unavailable/limitation states.

Exit: matched inputs produce deterministic exact aggregates; mismatches fail or become explicitly
ineligible according to the contract.

### Batch 16 — Pareto core

- Implement hard-constraint eligibility.
- Implement exact multi-dimensional dominance.
- Emit frontier membership, all dominating IDs, and compact dominance evidence.
- Test ties, tradeoffs, unavailable values, currencies, boundary equality, and input-order
  independence.

Exit: golden fixtures prove the non-dominated set without producing a scalar ranking.

### Batch 17 — Benchmark CLI

- Add `benchmark validate` and `benchmark compare`.
- Add stable diagnostics, JSON summaries, owner-only atomic publication, `--force`, and path identity
  protections.
- Add compiled subprocess, golden, mismatch, no-network, and output-preservation tests.

Exit: a clean clone produces byte-identical `comparison.json` offline.

### Batch 18 — Static comparison report

- Add strict comparison input and a separate deterministic renderer.
- Show scope, provenance, coverage, guardrails, exact tradeoffs, descriptive uncertainty, frontier,
  dominated/ineligible reasons, and limitations.
- Add `benchmark report` CLI publication.
- Test hostile strings, CSP, accessibility, print behavior, no remote resources, no scripts, bounds,
  and deterministic structure.

Exit: a local report communicates tradeoffs without declaring an automatic winner.

### Batch 19 — Fictional suite and Phase 3 evidence

- Ship a labeled fictional suite with at least ten cases, two configurations, and repeated analysis
  artifacts.
- Verify exact matrix mismatch failure, deterministic JSON/HTML, no-network behavior, and peak
  memory under an explicit reference budget.
- Audit fixtures, licences, dependencies, secrets, and generated artifacts.
- Run the full clean-clone gate.
- Produce a Phase 3 completion report with compatibility and limitations.

Exit: local v0.2 comparison evidence is complete; public release remains a separate owner decision.

## 15. Test matrix

### Benchmark-model contract

- Valid minimal and maximal suite/run-set/comparison artifacts.
- Unknown fields, unsupported versions, unsafe identifiers, invalid digests, and invalid exact values.
- Empty, duplicate, unsorted, and over-limit collections.
- Canonical round trips and fixed identity vectors.
- Public fixture provenance and synthetic classification.

### Run-set and path security

- Missing/extra/duplicate cells and non-contiguous repetitions.
- Absolute, traversal, backslash, URL, symlink-escape, directory, device, and oversized references.
- Input/output lexical, real-path, inode, and hard-link identity.
- Invalid analysis, identity mismatch, mixed analyzer versions, and byte-total exhaustion.
- Source and pre-existing output preservation after every late failure.

### Exact aggregation

- Values beyond JavaScript safe integer range.
- Explicit zero versus unavailable.
- Rational means and cross-multiplication boundaries.
- Exact-decimal scale alignment.
- Same and mixed currencies/pricing versions.
- Nearest-rank median/p95 with odd/even samples.
- Equal case weighting and repetition coverage.
- Correction count/duration and accepted-after-correction behavior.

### Comparability and Pareto

- Same case matrix with two or more configurations.
- Case, grader, unit, outcome, policy, analyzer, rule, redaction, and trace-version mismatches.
- Dominance in every dimension direction.
- Strictly better in exactly one dimension.
- Exact ties and multiple frontier members.
- Transitive dominance and multiple dominators.
- Ineligible configurations never dominate.
- Unavailable dimensions never become zero.
- Input-order independence and golden frontier output.

### CLI/report/security

- Stable human and JSON diagnostics and exact exit categories.
- Complete suite -> run set -> comparison -> HTML path.
- Existing Phase 2 CLI/report golden bytes remain unchanged.
- Contextual HTML/attribute/URL escaping.
- No external URL/resource/form/script.
- Common Node network entry points denied for every benchmark command.
- Resource limits and temporary-file cleanup.

## 16. Performance acceptance

The comparator must avoid retaining all input analysis artifacts. Batch 19 establishes an honest
baseline on the documented reference environment using the fictional suite.

Proposed engineering gates:

- Compare 10,000 explicitly mapped run artifacts within a measured and reported local budget.
- Keep peak resident memory under 512 MiB.
- Generate comparison HTML from bounded comparison JSON without rereading analyses.
- Produce byte-identical comparison JSON and HTML in two independent runs.
- Refuse entries, aggregate state, input bytes, or output above documented limits.

These are local engineering gates, not service-level or marketing claims.

## 17. Dependency and supply-chain policy

- Reuse Node built-ins, Zod, exact helpers, Vitest, and existing tooling where sufficient.
- Use JSON for initial suite/manifests; do not add YAML, database, dataframe, statistics, chart, React,
  Vite, or visualization dependencies without an approved need.
- Any dependency change requires exact pinning, lockfile review, licence compatibility, install-script
  review, advisory review, and documentation.
- The outstanding development-only Vitest advisory recorded in the Phase 2 completion report must be
  remediated or explicitly accepted before public release. It does not justify exposing a dev server.
- No dependency may introduce telemetry, hosted assets, or runtime network access.

## 18. Privacy and security impact

- The comparator consumes only strict analysis artifacts that were produced after mandatory
  redaction.
- Suite and run-set files contain safe metadata and local references, not raw work.
- Case and candidate digests are integrity identifiers, not anonymization.
- Comparison artifacts remain potentially sensitive because configuration IDs, aggregate outcomes,
  costs, and quality can reveal operational strategy.
- No ambient credential access, home-directory discovery, recursion, current working directory
  capture, or absolute source path is permitted in deterministic output.
- Failed validation, comparison, or rendering publishes nothing and preserves source artifacts.
- Recommendations remain human-reviewed and `autoApplied: false`; Pareto membership is not a routing
  instruction.

## 19. Compatibility and migrations

Required migration records:

- `lens.benchmark.suite.v0.1` initial contract.
- `lens.benchmark.run-set.v0.1` initial contract.
- `lens.benchmark.comparison.v0.1` initial contract.
- Analyzer correction-duration metric/version addition.
- CLI nested benchmark commands.
- Static comparison-report renderer entry point.

Phase 2 `lens.analysis.v0.1` remains parse-compatible and unchanged. Existing `validate`, `redact`,
`analyze`, and `report` commands and their golden outputs remain compatibility gates. An older
analysis without correction-duration metrics can be imported only when the selected dimensions and
guardrails do not require that evidence; otherwise it is explicitly unavailable/ineligible.

No implementation batch may silently change schema meaning, dimension direction, aggregation
weighting, percentile method, dominance logic, eligibility reason, or output identity.

## 20. Rollback

- Every implementation batch is independently revertible.
- No migration rewrites an operator's suite, run-set, trace, analysis, comparison, or report.
- Derived comparison JSON and HTML never replace source analysis artifacts.
- Existing Phase 2 packages and CLI commands remain usable if all Phase 3 packages/commands are
  removed.
- A failed batch is reverted by its owner-created commit; do not reset or rewrite shared history.
- No package is published during these batches, so no registry deprecation is required.

## 21. Phase 3 completion criteria

Phase 3 is locally complete only when:

1. All three benchmark contracts are strict, bounded, deterministic, and versioned.
2. Existing `lens.analysis.v0.1` and Phase 2 command/report behavior remain compatible.
3. A run set maps the complete declared case/configuration/repetition matrix exactly once.
4. Comparability gates reject or explicitly mark every unsupported comparison.
5. Exact aggregates never use binary floating point and never treat unavailable as zero.
6. Correction-aware economics use explicit correction-duration evidence.
7. Pareto dominance applies only after hard constraints and emits a set, not a winner/score.
8. Sample sizes, coverage, descriptive variability, and unavailable confidence inference are visible.
9. Identical inputs/versions produce byte-identical comparison JSON and HTML.
10. Injection, secret, path, output-preservation, resource, and no-network tests pass.
11. The fictional public suite contains at least ten cases, two configurations, repetitions, and
    complete provenance.
12. The measured comparison run stays below the reviewed resource budget.
13. Documentation, migrations, manifest, licence, dependency, and secret checks pass from a clean
    clone.
14. The completion report states cross-platform gaps and remaining public-release decisions.

## 22. Approval boundary and immediate next action

This planning step does not authorize Phase 3 implementation. After owner review and commit, the
next separately authorized unit is **Batch 13 only: contract alignment and benchmark model**.

Approval of Batch 13 does not authorize Batch 14, public release, runtime adapters, benchmark
execution, network access, model-assisted grading, automatic remediation, Nexus Platform
integration, or any change to production routing.
