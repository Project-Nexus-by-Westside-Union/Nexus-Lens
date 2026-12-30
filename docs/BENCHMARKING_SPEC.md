# Nexus Lens Benchmarking Specification

**Version:** 0.1 draft  
**Goal:** Compare agent configurations on the same representative work without confusing lower spend with better performance.

## 1. Benchmark unit

A benchmark suite contains workload cases, candidate configurations, execution/import instructions, graders, required policy constraints, and comparison dimensions.

```yaml
schemaVersion: lens.benchmark.v0.1
id: support-triage-v1
title: Support triage workload
description: Fictional redacted support cases
cases:
  - id: case-001
    inputRef: fixtures/case-001.json
    expectedOutcome: correctly_triaged
    difficulty: routine
configurations:
  - id: runtime-a-model-small
    runtime: runtime-a
    model: model-small
  - id: runtime-a-model-large
    runtime: runtime-a
    model: model-large
graders:
  - id: triage-rubric-v2
    type: deterministic
dimensions:
  quality: maximize
  costPerAcceptedOutcome: minimize
  p95LatencyMs: minimize
  completionRate: maximize
```

## 2. Real-work principle

Benchmarks should come from representative work, not arbitrary prompts selected to favor a model. Production-derived cases must be redacted, permissioned, and separated from customer-identifying information. Synthetic cases are acceptable for public fixtures but must be labeled synthetic.

## 3. Comparable evaluation

Configurations are comparable only when they use:

- The same case set and case versions.
- The same success/outcome definition.
- Equivalent allowed tools and data access, unless the tested variable is tool access.
- The same policy and safety constraints.
- The same retry, timeout, and fallback accounting boundary.
- Declared pricing effective dates.

If a test changes multiple variables, label it as a configuration comparison, not a model-only comparison.

## 4. Candidate configuration

Each configuration declares:

- Runtime and runtime version.
- Model/provider and version or immutable alias.
- Infrastructure class: local, hosted, or hybrid.
- Context and compaction policy.
- Reasoning/effort setting if applicable.
- Tool catalog and loading strategy.
- Cache strategy.
- Retry/fallback policy.
- Prompt/identity/workflow version.
- Concurrency and timeout settings.

Secrets and credentials are references, never embedded in benchmark files.

## 5. Grading

Supported grader types:

1. **Deterministic:** exact checks, schema validation, test suite, known labels.
2. **Human rubric:** independent reviewer labels with rubric version.
3. **Model-assisted:** permitted only with declared grader model, rubric, calibration set, and human validation.
4. **Business outcome:** later observed event such as accepted review or resolved alert, with evidence reference.

Model-assisted grading must not be described as ground truth.

## 6. Metrics

Required when available:

- Case completion.
- Result acceptance.
- Quality score and scale.
- Provider/internal cost.
- End-to-end latency.
- Request/tool/retry/fallback counts.
- Human correction indicator and duration.
- Policy/safety violation count.

Cost per accepted outcome includes failed attempts and fallbacks inside the declared task boundary.

## 7. Repetition and variability

Agent outputs may be stochastic. Suites declare:

- Repetitions per case.
- Random seed where supported.
- Temperature/sampling settings.
- Concurrency.
- Warm/cold cache treatment.
- Failure and timeout policy.

Reports show sample sizes and variability. A single successful run is not enough to establish reliability.

## 8. Pareto frontier

Hard constraints are applied first. A configuration that violates privacy, safety, or required capability is ineligible even if cheap.

Eligible configurations are compared across declared dimensions. The report shows:

- Non-dominated configurations.
- Dominated configurations and at least one dominating alternative.
- Quality/cost/latency/reliability values.
- Case coverage.
- Missing metrics and confidence limits.

Nexus Lens recommends candidates for review. It does not automatically change a production route.

## 9. Dataset governance

- Public suites use fictional or properly licensed data.
- Customer-derived cases require authorization and de-identification.
- Raw customer data is not committed to the public repository.
- Licenses and source provenance accompany every dataset.
- Deletion requests must be supportable for non-public benchmark stores.
- Benchmark drift and stale cases are tracked by suite version.

## 10. Benchmark CLI target

```bash
lens benchmark validate ./benchmarks/suite.yaml
lens benchmark run ./benchmarks/suite.yaml --runner ./runner.config.json
lens benchmark import ./runs/ --suite ./benchmarks/suite.yaml
lens benchmark compare ./runs/ --out ./benchmark-analysis.json
lens report ./benchmark-analysis.json --out ./benchmark-report.html
```

Direct runner support may be deferred. Import-and-compare is sufficient for the first benchmark slice.

## 11. Release gate

Benchmark comparison is ready for `v0.2.0` (per [ADR-0005](adr/ADR-0005-phase3-benchmark-comparison-contracts.md)) only when:

- A synthetic suite has at least two configurations and ten cases.
- Expected grader outputs are checked into fixtures.
- Repeated runs produce stable aggregate calculations.
- Incomplete or mismatched case sets are rejected.
- Pareto results have unit and golden tests.
