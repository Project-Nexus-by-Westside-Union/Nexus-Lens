# Nexus Lens Analysis Engine Specification

**Version:** 0.1 draft  
**Status:** Streaming analyzer and six standard rules implemented through Batch 9
**Principle:** Deterministic analysis first; no model call is required to generate findings.

## 1. Inputs and outputs

Inputs:

- Canonical trace stream.
- Redaction policy version.
- Pricing catalog(s), when not already recorded.
- Analyzer configuration.
- Standard and optional rule packages.

Outputs:

- Versioned `LensAnalysis` JSON.
- Human-readable findings with evidence references.
- Aggregated metrics by session, task, execution, runtime, model, task type, and benchmark case.
- Data completeness and limitation summary.
- Self-contained report model.

The analyzer must not mutate trace files, runtime configuration, routes, prompts, or tool settings.
The implemented JSON, exact-value, completeness, finding, limitation, configuration, ordering, and
identity boundary is defined by [`REPORT_MODEL_SPEC.md`](REPORT_MODEL_SPEC.md).

## 2. Analysis artifact

```typescript
interface LensAnalysis {
  schemaVersion: 'lens.analysis.v0.1';
  analysisId: string;
  sourceObservedThrough: string;
  analyzerVersion: string;
  ruleSetVersions: string[];
  traceDigest: string;
  configurationDigest: string;
  scope: AnalysisScope;
  completeness: CompletenessProfile;
  metrics: MetricCollection;
  findings: Finding[];
  limitations: Limitation[];
}
```

Money uses decimal-string micro-units with currency metadata. Ratios remain exact rational
numerator/denominator pairs. Serialization order must be stable. `sourceObservedThrough` is the
maximum accepted event `observedAt`; the deterministic artifact contains no wall-clock generation
time. Configuration comparisons are absent until Phase 3 and are not represented by an empty
placeholder.

`scope` records the homogeneous trace schema, redaction-policy version, positive accepted-event
count, and minimum source observation time. Completeness always reports lifecycle, usage, pricing,
outcomes, quality, and routing as complete, partial, or unavailable with exact observed/eligible
counts and stable reason codes.

## 3. Core derived metrics

### Batch 8 implemented semantics

`@nexus-lens/analyzer-core@0.0.1` consumes only successful redaction results and emits a normalized
`lens.analysis.v0.1` artifact. It implements the following initial metric slice:

- Distinct session, task, execution, tool-call, accepted-result, and corrected-result identifiers;
  terminal event counts; request, retry, fallback, and outcome counts.
- Completed-request units and tool request/response bytes.
- Exact nearest-rank p50 and p95 request, execution, and task durations.
- Task completion, request/execution failure, retry, fallback, fallback-success, timeout-failure,
  acceptance, correction, and tool-success ratios with explicit unavailable denominators.
- Observed cost totals by currency with sorted pricing-version provenance.
- Per-completed-task and per-accepted-result cost only for complete single-currency request pricing.
- Outcome values and quality-score averages grouped by comparable `outcomeType` and `unit`; cost per
  outcome unit additionally requires exactly one comparable group and a positive outcome value.
- Request groups labeled by runtime, provider, model, and `requestClass`. `requestClass` is the
  current workload proxy because the trace contract does not declare a separate task-type field.

Explicit zero is available data. Missing evidence is an unavailable metric with a stable reason
code. Failed requests are eligible for pricing but do not count as observed usage because v0.2
failure events do not contain unit counts.

The Batch 8 reducer is bounded by event, trace, entity, request/outcome/cost group, and duration
sample limits. Crossing a boundary permanently fails that analyzer instance; callers cannot publish
a partially reduced artifact. Non-monotonic per-trace sequences produce a completeness limitation
and are never silently reordered.

### Portfolio and activity

- Distinct sessions, tasks, executions, requests, tool calls, and subagents.
- Completed, failed, cancelled, accepted, corrected, and rejected counts.
- Workload mix by task/outcome type.

### Unit economics

- Cost per session.
- Cost per completed task.
- Cost per accepted result.
- Cost per achieved outcome unit.
- Cost per 1,000 requests.
- Cost per active session hour.
- Input/output/cached units per request.

Cost per outcome is available only when:

1. Relevant costs are complete or clearly scoped.
2. Outcome definitions are comparable.
3. The denominator is greater than zero.
4. The result labels estimated vs reconciled cost.

### Reliability

- Task completion rate.
- Execution failure rate.
- Request failure rate.
- Retry rate and retries per completed task.
- Fallback rate and fallback success rate.
- Timeout rate.
- Safe-failure rate, when declared.

### Quality and human effort

- Acceptance rate.
- Correction rate.
- Material-correction rate.
- Rejection rate.
- Approval request and denial rates.
- Median human correction duration.
- Benchmark quality score with declared scale.

### Latency

- End-to-end task duration.
- Execution duration.
- Request latency.
- Tool latency.
- Approval wait duration.
- Time to accepted result.

### Context and tool efficiency

- Context units per request and per completed task.
- Tool schema share of initial context.
- Tool result size and repeat-carry cost proxy.
- Cache hit/read share.
- Requests per turn or stage when trace semantics support it.
- Model-mediated polling calls.
- Loaded-but-unused tool count.

## 4. Cost decomposition

The engine supports a multiplicative spend decomposition modeled as:

```text
population
× sessions per population unit
× turns per session
× model requests per turn
× billable units per request
× price per billable unit
```

This is a diagnostic model, not a universal billing formula. The implementation must:

- Declare the population and period.
- Preserve model/provider categories where their billable units differ.
- Separate input, output, cache read/write, reasoning, and other priced units where available.
- Reconcile the decomposition to the scoped observed cost or disclose residual/unpriced usage.
- Avoid attributing adoption growth itself as waste.

## 5. Finding contract

```typescript
interface Finding {
  findingId: string;
  ruleId: string;
  ruleVersion: string;
  severity: 'info' | 'low' | 'medium' | 'high';
  title: string;
  observation: string;
  evidenceEventIds: string[];
  observed: MetricValue;
  threshold?: MetricValue;
  impact?: ImpactEstimate;
  confidence: 'low' | 'medium' | 'high';
  recommendation: string;
  guardrail?: string;
  limitations: string[]; // sorted references to top-level limitation IDs
  autoApplied: false;
}
```

All shipped v0.1 findings have `autoApplied: false`.

## 6. Standard rule set

Thresholds below are starting defaults for fixtures, not universal truths. They must be configurable and displayed in the report.

### `context.tool_schema_dominance`

Detects a tool-schema payload that occupies a large share of initial context.

- Evidence: `tool.catalog_loaded` + `context.measured`.
- Default condition: tool-schema units >= 25% of first-request context and at least 10,000 units.
- Suggested remediation: lazy tool discovery, narrower tools, or on-demand loading.
- Guardrail: tool availability and selection quality must remain unchanged.

### `workflow.model_mediated_polling`

Detects repeated tool/status polling with a model request between polls.

- Default condition: same operation polled at least three times within one execution.
- Suggested remediation: move polling to deterministic code and return only final/meaningful state.
- Guardrail: preserve cancellation and timeout semantics.

### `reliability.retry_loop`

Detects repeated attempts with the same cause and no changing strategy.

- Default condition: three or more retries sharing cause code and materially identical route/tool plan.
- Suggested remediation: cap retries, alter route, or escalate.

### `reliability.fallback_thrashing`

Detects repeated switches among configurations without reaching an accepted result.

- Default condition: two or more fallbacks and no final accepted result, or a return to a previously failed route.
- Suggested remediation: explicit fallback chain, health gating, and stop condition.

### `observability.missing_outcome`

Flags completed tasks without a declared acceptance or outcome event.

- Informational by default.
- Suggested remediation: add a result acceptance/outcome hook.

### `observability.unpriced_usage`

Flags usage records missing pricing or pricing version.

- Does not replace missing values with zero.

These six rules are the complete v0.1 standard set. Large-result carryover, routing comparison,
cache-expiry, subagent-overhead, and correction-cost rules remain deferred until their evidence and
counterfactual contracts are separately approved. Raw sensitive content remains a pre-analysis
fail-closed security boundary, not an analyzer finding.

### Implemented rule-package contract

`@nexus-lens/rules-standard@0.0.1` publishes `lens.rules.standard.v0.1`. Analyzer configuration
must exactly match the rule IDs exposed by supplied plugins. Rule-set versions participate in the
analysis identity. Each finding uses rule version `0.1.0`, has a stable content-derived identity,
bounded canonically ordered evidence IDs, exact observed/threshold values, and
`autoApplied: false`.

Safe override bounds are 2–100 for poll, retry, and fallback counts; 1%–100% for tool-schema share
with denominator at most 1,000,000; and 1–1,000,000,000 for tool-schema units. An override is part of
the configuration digest. Non-monotonic input suppresses the three order-dependent rules rather
than sorting or guessing.

## 7. Impact estimation

An impact estimate must state:

- Baseline configuration.
- Alternative configuration or counterfactual rule.
- Eligible event population.
- Observed vs modeled status.
- Currency and pricing version, where monetary.
- Quality/reliability guardrail.
- Uncertainty or missing evidence.

If no reliable counterfactual exists, the report should say “impact not estimated” rather than manufacture savings.

## 8. Deferred comparison boundary

Configuration comparison and Pareto-frontier calculation are owned by Phase 3/v0.2 and
[`BENCHMARKING_SPEC.md`](BENCHMARKING_SPEC.md). The v0.1 analyzer does not infer a baseline,
manufacture counterfactual savings, or rank unmatched configurations.

## 9. Report ordering

Recommended order:

1. Scope and completeness.
2. Outcomes and acceptance.
3. Unit economics.
4. Reliability and latency.
5. Highest-impact supported findings.
6. Evidence and rule details.
7. Limitations and provenance.

## 10. Determinism and testability

- No current timestamp inside deterministic analysis output; use input-derived
  `sourceObservedThrough`.
- No random IDs; derive IDs from stable inputs.
- Stable sort for metrics and findings.
- Canonical text comparison is locale-independent.
- Decimal arithmetic library or bigint/rational representation.
- Golden fixtures for each rule.
- Negative fixtures prove a rule does not fire.
- Rule output changes require version bump and changelog entry.
