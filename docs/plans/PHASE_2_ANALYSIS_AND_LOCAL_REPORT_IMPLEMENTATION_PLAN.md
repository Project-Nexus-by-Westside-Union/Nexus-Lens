# Nexus Lens: Phase 2 Analysis and Local Report Implementation Plan

- **Document version:** 1.0.0
- **Target release:** `v0.1.0`
- **Status:** Implemented and verified locally through Batch 12; public release requires a separate owner decision
- **Date:** 2026-09-06
- **Governance:** [`AGENTS.md`](../../AGENTS.md) applies in full

## 1. Objective

Implement the smallest useful, deterministic, local analysis product on top of the verified Phase 1
trace boundary:

```text
canonical JSONL
-> bounded validation
-> mandatory redaction
-> streaming reduction
-> exact metrics
-> versioned explainable findings
-> deterministic analysis.json
-> self-contained private report.html
```

The operator must be able to understand whether agent work completed, what it cost when pricing is
available, how long it took, whether results were accepted or corrected, and which supported
efficiency or reliability patterns deserve human review.

Phase 2 remains read-only. It will not execute agents, contact providers, change routes, modify
runtime configuration, upload trace data, or auto-apply recommendations.

## 2. Entry state

Phase 1 Batches 0–5 are committed at `f1ae3ea` and locally evidenced in
[`PHASE_1_COMPLETION_REPORT.md`](../evidence/PHASE_1_COMPLETION_REPORT.md).

Available foundations:

- `lens.trace.v0.1` and six canonical event contracts.
- Bounded JSONL reader with exact duplicate handling.
- Structural redaction and residual-secret failure.
- Safe local `validate` and `redact` CLI commands.
- Compiled-process, golden-output, no-network, large-file, and clean-clone evidence.

The worktree was clean when this plan was prepared. No Phase 2 package currently exists.

## 3. Required specification alignment

Implementation must not begin by quietly working around the following gaps.

### 3.1 Trace evidence gap

The six Phase 1 events support basic request, tool, execution, acceptance, and outcome metrics. They
do not provide enough explicit evidence for retry loops, fallback thrashing, context composition,
task failures, or correction duration.

Recommendation: introduce additive `lens.trace.v0.2` events while continuing to accept v0.1. New
events must never be emitted under the old schema identifier.

### 3.2 Product/roadmap conflict

[`PRODUCT_SPEC.md`](../PRODUCT_SPEC.md) lists configuration comparison and Pareto analysis as P0 for
v0.1. [`ROADMAP.md`](../ROADMAP.md) assigns those capabilities to Phase 3/v0.2.

Recommendation: make v0.1 the local analyzer and report milestone, and move P0-07/P0-08 to the v0.2
benchmark milestone. This preserves the roadmap's small, testable sequence and does not weaken the
v0.1 privacy, outcome, metric, finding, or report promise.

### 3.3 Deterministic timestamp conflict

The draft `LensAnalysis` includes `createdAt`, while the determinism requirements prohibit a current
timestamp in deterministic output. A wall-clock creation time would make identical runs differ.

Recommendation: replace `createdAt` in the deterministic artifact with `sourceObservedThrough`,
derived from the maximum accepted `observedAt`. If operational generation time is ever needed, keep
it in a separate non-deterministic publication manifest.

### 3.4 Local-report implementation

The architecture names React and Vite, but the v0.1 report is a read-only, self-contained artifact.
A static TypeScript renderer with inline CSS and inline SVG can provide the required report without
client JavaScript or additional runtime dependencies.

Recommendation: use a pure static renderer for v0.1 with `script-src 'none'`. Revisit an interactive
framework only when filtering or exploration has an approved requirement. Record this refinement in
an ADR before implementation.

Approval of this plan approves these four recommendations. If a maintainer wants a different
resolution, revise the affected specifications and this plan first.

## 4. Scope

### Included

- A backward-compatible `lens.trace.v0.2` evolution for the minimum additional evidence.
- A versioned `lens.analysis.v0.1` JSON contract.
- Exact metric primitives and stable JSON serialization.
- Streaming reduction by trace, session, task, execution, runtime, and model.
- Completeness and limitation reporting.
- Six initial deterministic rules with bounded evidence references.
- `nexus-lens analyze` and `nexus-lens report`.
- Safe atomic publication for JSON and HTML outputs.
- One fictional end-to-end analysis fixture and golden artifacts.
- A self-contained, accessible local HTML report with no external requests.
- Phase 2 security, determinism, clean-clone, and measured performance evidence.

### Explicitly excluded

- Benchmark execution, configuration comparison, and Pareto analysis; these remain Phase 3/v0.2.
- OpenClaw, Hermes Agent, Pi, provider, or OpenTelemetry adapters.
- Networked pricing lookup or provider APIs.
- Hosted storage, telemetry, dashboards, accounts, or multi-tenancy.
- Automatic routing, remediation, agent execution, or model calls.
- SQLite, a daemon, file watching, background collection, or recursive trace discovery.
- Prompt, completion, hidden-reasoning, source-code, tool-argument, or tool-result capture.
- Customer traces, private Nexus contracts, or proprietary outcome data.
- Public npm publication.

## 5. Proposed trace-contract evolution

### 5.1 Compatibility

- Keep `lens.trace.v0.1` parsing and serialization byte-stable.
- Add `lens.trace.v0.2`; do not reinterpret a v0.1 payload.
- Reader and redaction packages accept both supported minor versions.
- A single file may not mix schema minor versions unless an explicit bundle rule is approved. The
  proposed default is to reject a mixed-version trace with a stable schema diagnostic.
- Unknown event types remain rejected. Namespaced `extensions` remain the only forward-extension
  location.
- Bump affected pre-stable package versions and add a migration note.

### 5.2 Minimum new v0.2 events

Payload names below are proposed contracts, not permission to store raw content.

| Event                 | Required safe metadata                                                                                                                 | Analysis enabled                                              |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| `task.completed`      | `durationMs`                                                                                                                           | Completed-task counts and cost-per-completed-task denominator |
| `task.failed`         | `durationMs`, `causeCode`, `timeout`                                                                                                   | Task failure and timeout rates                                |
| `request.failed`      | `provider`, `model`, `requestClass`, `durationMs`, `causeCode`, `timeout`; optional cost triplet                                       | Request failure, timeout, and priced-failure cost             |
| `execution.failed`    | `durationMs`, `causeCode`, `timeout`                                                                                                   | Execution failure and timeout rates                           |
| `context.measured`    | `totalUnits`, `systemUnits`, `historyUnits`, `toolSchemaUnits`, `toolResultUnits`, `measurementMethod`                                 | Context composition and tool-schema dominance                 |
| `tool.catalog_loaded` | `toolCount`, `schemaUnits`, `measurementMethod`                                                                                        | Corroborating evidence for tool-schema analysis               |
| `retry.started`       | `retryNumber`, `causeCode`, `strategyId`, `priorEventId`, `accumulatedCostIncluded`                                                    | Explicit retry counts and unchanged-strategy loops            |
| `route.selected`      | `runtimeId`, `modelId`, `infrastructure`, `reasonCodes`, `policyVersion`, `routerVersion`                                              | Safe route correlation without configuration contents         |
| `fallback.started`    | `fallbackNumber`, `fromRouteEventId`, `toRouteEventId`, `causeCode`, `priorExecutionId`, `accumulatedCostIncluded`                     | Fallback counts and route-switch sequence                     |
| `fallback.completed`  | `fallbackNumber`, `fromRouteEventId`, `toRouteEventId`, `status`                                                                       | Fallback success rate                                         |
| `result.corrected`    | `resultId`, `correctionClass`, `correctorType`, `correctionDurationMs`, `acceptedAfterCorrection`, bounded categorical `qualityLabels` | Correction rate and human-time reporting                      |

All identifiers and categorical labels use the existing machine-safe identifier contract.
`causeCode`, `strategyId`, route references, reason codes, and quality labels are bounded metadata—not
free-form error text, prompts, plans, corrections, or hashes of low-entropy business data. Route
references identify `route.selected` event IDs so a fallback chain can be reconstructed without
copying route configuration. Reference integrity failures become completeness limitations; they do
not cause the analyzer to invent missing route evidence.

`request.failed` cost fields follow the existing all-or-none `estimatedCostMicros`, `currency`, and
`pricingVersion` rule. Missing cost remains unavailable. Explicit zero remains priced zero.

### 5.3 Deferred events

`cache.observed`, subagent lifecycle events, approvals, and detailed result rejection may be added
only when their reducer and rule contracts are ready. They are not needed for the initial six rules
below and should not become unused schema surface.

## 6. Analysis artifact contract

Create `packages/report-model` only when its schema and codec are implemented. It will be consumed
by the analyzer, CLI, and local report.

### 6.1 Top-level shape

```typescript
interface LensAnalysisJson {
  schemaVersion: 'lens.analysis.v0.1';
  analysisId: string;
  analyzerVersion: string;
  ruleSetVersions: string[];
  traceDigest: string;
  configurationDigest: string;
  sourceObservedThrough: string;
  scope: AnalysisScopeJson;
  completeness: CompletenessProfileJson;
  metrics: MetricCollectionJson;
  findings: FindingJson[];
  limitations: LimitationJson[];
}
```

Configuration comparisons remain absent until Phase 3. Do not serialize an empty placeholder field
that implies implemented comparison behavior.

### 6.2 Exact metric values

Every metric has an explicit kind and availability state. JSON must not use floating-point values
for counts, units, durations, money, ratios, or quality.

```typescript
type MetricValueJson =
  | { kind: 'count' | 'units' | 'bytes' | 'duration_ms'; value: string }
  | { kind: 'money_micros'; value: string; currency: string; pricingVersions: string[] }
  | { kind: 'ratio'; numerator: string; denominator: string }
  | { kind: 'exact_decimal'; significand: string; scale: string; unit: string }
  | { kind: 'unavailable'; reasonCode: string };
```

- Non-negative values are canonical decimal strings.
- Ratios remain exact numerator/denominator pairs. Display rounding belongs to the report layer.
- Money is never summed across currencies.
- Pricing-version provenance is sorted and retained.
- Outcome values are grouped by comparable `outcomeType` and `unit`.
- Unavailable differs from zero and must include a stable reason code.

### 6.3 Deterministic identity

- `traceDigest`: SHA-256 over each redacted canonical event followed by one LF, in accepted input
  order.
- `configurationDigest`: SHA-256 over canonical analyzer configuration JSON.
- `analysisId`: stable identifier derived from the trace digest, configuration digest, analyzer
  version, and sorted rule-set versions.
- `sourceObservedThrough`: maximum accepted `observedAt`.
- Stable field order is owned by explicit serializers, not object insertion accidents.
- No wall clock, random ID, absolute path, hostname, username, or temporary filename enters the
  analysis artifact.

## 7. Streaming reducer

Create `packages/analyzer-core` when Batch 8 begins. It receives only successfully redacted,
validated internal events.

### 7.1 State model

Maintain bounded maps keyed by approved operational IDs:

- Trace and source provenance.
- Sessions.
- Tasks.
- Executions.
- Runtime/model request aggregates.
- Outcome groups.
- Rule-specific bounded state.

Do not retain raw JSON lines, unknown extension content, or complete events after the owning reducer
and rules have consumed them. Evidence collections retain only stable event IDs and are capped per
finding and per rule.

The reader's 250,000-event-ID ceiling bounds the MVP input population. Analyzer-specific map and
evidence limits must fail explicitly rather than dropping state or disabling a rule.

### 7.2 Ordering

Reducers should be commutative where possible. Order-dependent rules use canonical `sequence` and
event IDs, not filesystem timing.

The analyzer tracks the last sequence per trace. If a required sequence is non-monotonic, it records
a completeness limitation and suppresses affected order-dependent findings. It must not silently
sort the entire trace in memory or manufacture an order.

### 7.3 Core Phase 2 metrics

When evidence permits, produce:

- Distinct sessions, tasks, executions, completed/failed tasks, requests, and tool calls.
- Accepted results, corrected results, and recorded outcomes.
- Input, output, cached-input, and reasoning units.
- Tool request/response bytes and tool success rate.
- Request, execution, and task durations, including exact nearest-rank median and p95.
- Completion, request-failure, execution-failure, retry, fallback, fallback-success, acceptance,
  correction, and timeout ratios.
- Total observed provider cost grouped by currency.
- Cost per completed task and accepted result only when the entire eligible request population is
  priced in one currency and the denominator is positive.
- Outcome economics only within comparable outcome type/unit groups with complete cost evidence.

The analyzer reports a metric as unavailable when required events, pricing, denominators, ordering,
or comparable units are missing.

## 8. Initial standard rules

Create `packages/rules-standard` only with implemented descriptors, evaluators, positive/negative/
boundary/missing-evidence fixtures, and stable output serializers.

The initial rule-set version is `lens.rules.standard.v0.1`. These six rules satisfy the first local
report slice:

| Rule                              | Initial deterministic condition                                                                                        | Required evidence                                        |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| `observability.missing_outcome`   | A completed task has neither an acceptance nor outcome record                                                          | Task/execution completion and outcome/acceptance linkage |
| `observability.unpriced_usage`    | At least one eligible completed or failed request lacks the full cost triplet                                          | Request events                                           |
| `context.tool_schema_dominance`   | Tool-schema units are at least 25% of total context and at least 10,000 units                                          | `tool.catalog_loaded` plus `context.measured`            |
| `workflow.model_mediated_polling` | The same tool operation completes at least three times in one execution with a model request between consecutive polls | Ordered request and tool completion events               |
| `reliability.retry_loop`          | At least three retries in one execution share `causeCode` and `strategyId`                                             | `retry.started`                                          |
| `reliability.fallback_thrashing`  | At least two fallbacks occur without a final accepted result, or a route returns to an already failed route            | Route/fallback events plus acceptance                    |

Every finding includes stable rule/version, bounded evidence event IDs, observed and threshold metric
values, confidence, recommendation, guardrail where applicable, limitations, and
`autoApplied: false`.

Defaults are versioned fixture thresholds, not universal operational truths. Configuration may
override thresholds only within documented safe bounds, and the configuration digest must change.

The remaining draft standard rules are deferred until their evidence contracts are implemented.
`content.raw_sensitive_capture` remains a pre-analysis fail-closed security gate rather than a
finding produced from unsafe content.

## 9. CLI contracts

### Analyze

```text
nexus-lens analyze <trace> --out <analysis.json> [--config <config.json>] [--force] [--json]
```

- Reads one explicit canonical JSONL file.
- Runs the Phase 1 reader and mandatory redaction before reduction.
- Loads only an explicit local configuration file; no ambient discovery.
- Publishes analysis JSON only after the entire trace and analysis validate successfully.
- Reuses the CLI's exclusive sibling temporary-file and atomic publication protocol.
- Never creates a normalized trace unless separately requested by an approved future command.

### Report

```text
nexus-lens report <analysis.json> --out <report.html> [--force] [--json]
```

- Accepts only a strictly validated `lens.analysis.v0.1` artifact.
- Makes no network request and embeds no remote resource.
- Does not accept trace JSON or untrusted arbitrary HTML.
- Preserves the analysis file and existing report on failure.

Existing exit categories remain stable:

- `0`: success.
- `1`: usage, schema, semantic, or analysis failure.
- `2`: security or policy failure.
- `3`: input/output failure.
- `4`: resource limit.

Adding commands, result fields, diagnostics, or output protocols requires a CLI package version bump
and migration note.

## 10. Local report contract

The report is an artifact viewer, not a dashboard.

Required sections:

1. Scope, provenance, versions, completeness, and limitations.
2. Outcome and acceptance summary.
3. Cost and usage, with unavailable values stated plainly.
4. Reliability and latency.
5. Findings ordered by severity, rule ID, and finding ID.
6. Evidence references and human-review guardrails.
7. Privacy statement confirming no raw prompt/tool content is displayed.

Security requirements:

- One UTF-8 HTML file with all CSS and SVG inline.
- No script for v0.1; CSP includes `default-src 'none'; style-src 'unsafe-inline'; img-src data:`.
- No external links generated from trace or analysis data.
- Context-aware escaping for every text and attribute location.
- No `innerHTML` path for analysis-derived content.
- No CDN, remote font, analytics, beacon, update check, fetch, WebSocket, or form submission.
- No absolute source paths, hostnames, usernames, prompts, tool payloads, or matched secrets.
- Accessibility: semantic headings, tables with captions/headers, non-color status labels, and
  readable print output.

Inline SVG charts are generated only from validated exact metrics and include text alternatives.

## 11. Batch sequence

Each batch requires an owner commit before the next begins.

### Batch 6 — Contract alignment and trace v0.2

**Implementation status:** Complete and locally verified on 2026-09-06.

- Add ADR-0004 for deterministic artifact time/identity, schema evolution, and the static report.
- Align Product, Architecture, Analysis, Roadmap, Testing, Privacy, and CLI specifications.
- Implement dual-version trace schema parsing/serialization.
- Implement only the eleven minimum v0.2 events from Section 5.
- Extend redaction, reader, CLI validation, fixtures, and migration notes.
- Prove v0.1 behavior is unchanged and mixed minor versions fail explicitly.

Exit: all Phase 1 tests plus v0.2 contract/redaction/CLI tests pass; no analyzer package exists yet.

### Batch 7 — Report model and exact metric primitives

**Implementation status:** Complete and locally verified on 2026-09-07.

- Implement `packages/report-model`.
- Add `lens.analysis.v0.1`, metric, completeness, limitation, finding, configuration, and codec
  contracts.
- Add rational/exact-decimal helpers and stable canonical serialization.
- Add artifact identity/digest helpers.
- Add valid/invalid/round-trip/golden contract tests and migration note.

Exit: report-model has at least two genuine upcoming consumers defined; no trace analysis occurs yet.

### Batch 8 — Streaming analyzer core

**Implementation status:** Complete and locally verified on 2026-09-07.

- Implement `packages/analyzer-core`.
- Refactor the internal CLI pipeline to expose redacted internal events without reparsing JSON.
- Implement bounded aggregation, ordering/completeness logic, core metrics, and analysis identity.
- Add currency, explicit-zero, missing-pricing, missing-outcome, partial-trace, and duration percentile
  tests.

Exit: synthetic traces reduce to deterministic metrics without rules or HTML.

### Batch 9 — Standard deterministic rules

**Implementation status:** Complete and locally verified on 2026-09-10.

- Implement `packages/rules-standard` and the six Section 8 rules.
- Add rule descriptors, safe threshold configuration, stable findings, evidence caps, and ordering.
- Add positive, negative, boundary, and missing-evidence tests for every rule.
- Add a labeled fictional rule fixture set and golden findings.

Exit: repeated analysis produces byte-identical metrics and findings.

### Batch 10 — Analyze CLI and golden analysis

**Implementation status:** Complete, locally verified, reviewed, and committed.

- Add `analyze` arguments, diagnostics, JSON status output, and safe artifact publication.
- Add end-to-end fictional traces covering success, unavailable values, partial evidence, security
  rejection, output preservation, and resource failure.
- Commit a reviewed golden `analysis.json`.
- Extend compiled-process and no-network tests.

Exit: a clean clone can produce byte-identical `analysis.json` offline.

### Batch 11 — Self-contained local report

**Implementation status:** Complete, locally verified, reviewed, and committed on 2026-09-13.

- Implement `packages/local-report` or `apps/local-report` only after confirming its actual consumer
  boundary.
- Add strict analysis input validation, static HTML rendering, inline CSS/SVG, CSP, escaping, and
  print/accessibility behavior.
- Add `report` CLI publication.
- Commit a fictional golden report or a stable structural snapshot strategy.
- Test injection strings, remote URL absence, CSP, file preservation, and offline opening.

Exit: `report.html` answers the required questions without JavaScript or external requests.

### Batch 12 — Phase 2 release evidence

**Implementation status:** Complete and locally verified on 2026-09-13; owner review/commit pending.

- Run full clean-clone verification on the supported local reference environment.
- Measure 100,000-event analysis/report generation and peak memory.
- Prove CLI and report no-network behavior.
- Audit fixtures, artifacts, licenses, dependencies, and repository secrets.
- Produce a Phase 2 completion report with compatibility and limitations.
- Keep packages private until public-release owner inputs and CI review are complete.

Exit: local v0.1 evidence is complete; public release remains a separate maintainer decision.

Measured results, exact hashes, compatibility, limitations, dependency review, and remaining release
decisions are recorded in the
[Phase 2 completion report](../evidence/PHASE_2_COMPLETION_REPORT.md).

## 12. Test matrix

### Contract

- Every v0.2 event has valid, missing-field, wrong-type, boundary, and unknown-field cases.
- v0.1 fixtures remain byte-stable.
- Analysis JSON rejects binary floating-point metrics, unknown fields, unsafe identifiers, invalid
  currencies, unsorted/duplicate evidence, and unsupported versions.

### Reducer and exact arithmetic

- Explicit zero versus unavailable pricing.
- Multiple currencies remain separate.
- Mixed pricing versions retain provenance.
- Zero denominators yield unavailable metrics.
- Outcome types/units are not combined incorrectly.
- Nearest-rank median/p95 boundaries.
- Incomplete and non-monotonic traces suppress unsupported conclusions.

### Rules

- Positive, negative, exact-threshold boundary, and missing-evidence case for all six rules.
- Stable finding IDs, sorting, evidence caps, and `autoApplied: false`.
- Configuration override changes the configuration digest and expected finding only.

### Integration and security

- JSONL -> redaction -> analysis -> HTML.
- Stable CLI exits and path-free diagnostics.
- Source and existing outputs survive every late failure.
- Strong secret and prohibited content fail before analysis.
- HTML/script/attribute/URL injection fixtures render only escaped text.
- No external URL/resource/form/script exists in the report.
- Common Node network entry points remain denied throughout analysis/report subprocesses.
- Identical input/config/version produces byte-identical JSON and HTML.

## 13. Performance and resource acceptance

The analyzer must stream events and avoid retaining the input file. For the documented reference
machine:

- Analyze 100,000 valid events within a measured, reported local test budget.
- Keep peak resident memory under 512 MiB.
- Cap every map, percentile sample, finding list, evidence list, diagnostic list, and configuration
  collection.
- Generate the report from bounded analysis JSON rather than rereading the trace.
- Refuse analysis/report artifacts above documented byte/item/depth limits.

The first honest measurement establishes the wall-clock baseline. Do not invent a target before the
implementation can be measured, and do not market the engineering budget as a service-level
commitment.

## 14. Dependency and supply-chain policy

- Reuse Node built-ins, Zod, Vitest, and existing tooling where sufficient.
- Do not add a decimal library unless bigint/rational helpers cannot satisfy a reviewed requirement.
- Do not add React/Vite or a chart library for the static v0.1 report under this plan.
- Any new package requires exact pinning, lockfile review, license compatibility, install-script
  review, and justification in the batch handoff.
- No dependency may add telemetry, remote assets, or runtime network access.

## 15. Privacy and security impact

Analysis receives only redacted canonical events. Reducers and rules must not access pre-redaction
objects. Artifacts contain operational identifiers and aggregates, so they remain potentially
sensitive local files and must use owner-only temporary-file permissions during publication.

Neither analysis nor report generation may read ambient credentials, recurse through directories,
discover unrelated files, or include absolute input/output paths. Findings cite only approved event
IDs. Errors contain stable codes and fixed safe messages.

## 16. Compatibility and migrations

Required migration records:

- `lens.trace.v0.2` event additions and v0.1 compatibility.
- `lens.analysis.v0.1` initial contract.
- Analyzer configuration `lens.config.analysis.v0.1`.
- `lens.rules.standard.v0.1` thresholds and semantics.
- CLI command/package version change.

No batch may silently change an existing schema ID, diagnostic meaning, rule threshold, finding ID,
metric formula, or output publication behavior.

## 17. Rollback

- Every batch is independently revertible.
- v0.1 parsing remains covered before v0.2 code merges.
- No migration rewrites an operator's source trace.
- Analysis and report outputs are derived artifacts and never replace the source.
- A failed batch is reverted by its batch commit; do not reset or rewrite shared history.
- No public artifact is published during these batches, so no package deprecation is required.

## 18. Phase 2 completion criteria

Phase 2 is locally complete only when:

1. `lens.trace.v0.1` remains supported and its golden fixtures remain unchanged.
2. The approved v0.2 evidence events validate, redact, and serialize deterministically.
3. `lens.analysis.v0.1` round-trips through strict validation and explicit serialization.
4. Required metrics preserve exact arithmetic and unavailable states.
5. All six initial rules pass positive, negative, boundary, and missing-evidence fixtures.
6. `analyze` produces byte-identical golden JSON on repeated clean-clone runs.
7. `report` produces safe, self-contained HTML with no script or external request.
8. Injection, secret, path, output-preservation, resource, and no-network tests pass.
9. A 100,000-event measured run stays below 512 MiB on the reference machine.
10. Documentation, migrations, manifests, fixture provenance, license, and secret scans pass.
11. The completion report states cross-platform gaps and remaining public-release decisions.

## 19. Approval boundary and immediate next action

The maintainer authorized Batches 6–12 separately. Batches 6–11 are reviewed and committed. Batch
12 completes the approved local Phase 2 evidence and now stops for owner review and commit. This
approval does not authorize a public release, Phase 3 benchmark/Pareto work, runtime adapters,
network access, automatic remediation, or Nexus Platform integration.

After Batch 12 is reviewed and committed, the owner must choose the next separately authorized
action: close remaining public-release gates or plan Phase 3. Neither begins automatically.
