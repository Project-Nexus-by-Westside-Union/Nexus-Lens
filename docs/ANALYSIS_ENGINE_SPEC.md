# Nexus Lens Analysis Engine Specification

**Version:** 0.1 draft  
**Status:** Implementation baseline  
**Principle:** Deterministic analysis first; no model call is required to generate findings.

## 1. Inputs and outputs

Inputs:

- Canonical trace stream.
- Redaction policy version.
- Pricing catalog(s), when not already recorded.
- Analyzer configuration.
- Standard and optional rule packages.
- Optional benchmark/workload definitions.

Outputs:

- Versioned `LensAnalysis` JSON.
- Human-readable findings with evidence references.
- Aggregated metrics by session, task, execution, runtime, model, task type, and benchmark case.
- Configuration comparison and Pareto frontier.
- Data completeness and limitation summary.
- Self-contained report model.

The analyzer must not mutate trace files, runtime configuration, routes, prompts, or tool settings.

## 2. Analysis artifact

```typescript
interface LensAnalysis {
  schemaVersion: 'lens.analysis.v0.1';
  analysisId: string;
  createdAt: string;
  analyzerVersion: string;
  ruleSetVersions: string[];
  traceDigest: string;
  configurationDigest: string;
  scope: AnalysisScope;
  completeness: CompletenessProfile;
  metrics: MetricCollection;
  findings: Finding[];
  comparisons: ConfigurationComparison[];
  limitations: Limitation[];
}
```

Money uses decimal-string micro-units with currency metadata. Ratios are decimal strings with defined scales or rational numerator/denominator pairs. Serialization order must be stable.

## 3. Core derived metrics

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
  limitations: string[];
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

### `context.large_result_repeated`

Detects a large tool result that appears to remain in several later request contexts.

- Evidence: tool response bytes/digest + later context measurements or adapter correlation.
- Default condition: result >= 32 KB and observed in three or more later requests.
- Suggested remediation: summarize, persist out of context, or return a reference.
- Must not claim exact cost savings without provider accounting evidence.

### `workflow.model_mediated_polling`

Detects repeated tool/status polling with a model request between polls.

- Default condition: same operation polled at least three times within one execution.
- Suggested remediation: move polling to deterministic code and return only final/meaningful state.
- Guardrail: preserve cancellation and timeout semantics.

### `routing.high_cost_low_complexity`

Flags a configuration that is materially more expensive for a declared low-complexity class without a quality/reliability advantage.

- Requires comparable benchmark or historical workload groups.
- Default condition: >= 2x median cost and no statistically/operationally meaningful quality improvement.
- Never uses task labels alone as proof of simplicity.

### `reliability.retry_loop`

Detects repeated attempts with the same cause and no changing strategy.

- Default condition: three or more retries sharing cause code and materially identical route/tool plan.
- Suggested remediation: cap retries, alter route, or escalate.

### `reliability.fallback_thrashing`

Detects repeated switches among configurations without reaching an accepted result.

- Default condition: two or more fallbacks and no final accepted result, or a return to a previously failed route.
- Suggested remediation: explicit fallback chain, health gating, and stop condition.

### `cache.expiry_pattern`

Detects repeated expensive prefix rebuilds after idle intervals when cache records support the conclusion.

- Requires observed cache eligibility/read/write events and timestamps.
- Suggested remediation: adjust workflow/session boundaries or cache TTL where the provider and economics support it.
- Do not recommend a specific TTL without a cost model.

### `delegation.subagent_overhead`

Detects subagent work where orchestration overhead exceeds task work without quality benefit.

- Requires primary/subagent request and outcome linkage.
- Default condition: orchestration cost >= subagent execution cost and task class has no acceptance advantage.
- Suggested remediation: direct execution or cheaper constrained subagent configuration.

### `quality.correction_cost`

Flags configurations with low provider cost but high human correction time or material-correction rate.

- Requires correction metadata.
- Impact may show provider cost plus separately reported human time; never silently convert human time to money.

### `observability.missing_outcome`

Flags completed tasks without a declared acceptance or outcome event.

- Informational by default.
- Suggested remediation: add a result acceptance/outcome hook.

### `observability.unpriced_usage`

Flags usage records missing pricing or pricing version.

- Does not replace missing values with zero.

### `content.raw_sensitive_capture`

Flags prohibited or unexpected content fields that survived adapter normalization.

- High severity.
- Analysis fails closed when secrets are detected.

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

## 8. Pareto comparison

A configuration is non-dominated if no comparable configuration is:

- No worse on every required dimension; and
- Strictly better on at least one dimension.

Default dimensions:

- Minimize cost per accepted outcome.
- Maximize declared quality score.
- Minimize p95 time to accepted outcome.
- Maximize completion/acceptance reliability.

Comparison rules:

- Use only the same benchmark cases or matched workload slice.
- Quality direction and scale must be declared.
- Missing dimensions do not become zero.
- Hard policy/privacy constraints eliminate a configuration before Pareto comparison.
- Show sample size and confidence limitations.
- Do not select a single “winner” when multiple configurations remain non-dominated.

## 9. Report ordering

Recommended order:

1. Scope and completeness.
2. Outcomes and acceptance.
3. Unit economics.
4. Reliability and latency.
5. Highest-impact supported findings.
6. Comparable configurations and Pareto frontier.
7. Evidence and rule details.
8. Limitations and provenance.

## 10. Determinism and testability

- No current timestamp inside deterministic analysis output unless explicitly supplied.
- No random IDs; derive IDs from stable inputs.
- Stable sort for metrics and findings.
- Decimal arithmetic library or bigint/rational representation.
- Golden fixtures for each rule.
- Negative fixtures prove a rule does not fire.
- Rule output changes require version bump and changelog entry.

