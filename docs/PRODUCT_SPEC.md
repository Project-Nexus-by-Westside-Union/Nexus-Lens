# Nexus Lens Product Specification

**Version:** 0.1 draft  
**Status:** Implementation baseline  
**Owner:** Westside Union / Project Nexus  
**Audience:** Maintainers, contributors, coding agents, runtime-adapter authors

## 1. Product definition

Nexus Lens is an open-source, local-first observability and efficiency analyzer for heterogeneous AI-agent runtimes. It converts runtime-specific telemetry into a versioned neutral trace and evaluates whether work completed at an acceptable balance of cost, quality, latency, reliability, and human intervention.

The MVP is deliberately read-only. It observes and recommends; it does not execute tasks, mutate runtime configuration, change routing, or contact external providers unless the operator explicitly invokes an adapter that requires it.

## 2. Problem statement

Operators commonly have one or more of these gaps:

- Provider bills show consumption but not business or engineering outcomes.
- Runtime traces use incompatible event shapes.
- A cheaper model may fail more often, require more retries, or need more human correction.
- A more capable model may be wasteful for predictable work.
- Repeated context, oversized tool schemas, polling loops, and fallback churn can increase cost without improving results.
- Cross-runtime comparisons are unreliable when outcome and quality definitions change between tests.
- Raw prompts and tool responses may contain data that must not leave the operator’s environment.

## 3. Product principles

1. **Outcome before volume.** The primary unit is accepted work completed, not raw token count.
2. **Neutral by design.** No model provider or runtime owns the canonical schema.
3. **Local by default.** Analysis and report generation work without a hosted account.
4. **Explainable recommendations.** Every finding states the evidence, rule, impact estimate, confidence, and remediation.
5. **Raw content is optional.** Metrics should work without storing prompts, hidden reasoning, credentials, or full tool payloads.
6. **Observation before automation.** Humans approve routing or configuration changes.
7. **Quality constrains optimization.** A lower cost is not an improvement if acceptance, safety, or reliability degrades.
8. **Version everything.** Schema, pricing, analyzer rules, benchmark sets, and configuration are independently versioned.

## 4. Target users

### Primary

- AI platform engineers comparing agent/model configurations.
- Developers operating OpenClaw, Hermes Agent, Pi, local models, or custom runtimes.
- Small teams trying to understand agent cost and reliability without adopting a hosted observability service.
- Nexus maintainers validating routing decisions and provider-cost efficiency.

### Secondary

- FinOps and engineering leaders evaluating unit economics.
- Runtime authors who want a neutral export format.
- Researchers creating reproducible agent-workload benchmarks.

## 5. Core jobs to be done

- “Show me what this agent task actually cost and whether it succeeded.”
- “Explain why this session was expensive.”
- “Compare two runtime/model combinations on the same real work.”
- “Find repeated context, retry loops, or tool overhead that did not add value.”
- “Give me a report I can inspect locally without uploading private traces.”
- “Export a machine-readable recommendation that another system may review.”

## 6. MVP user journey

1. Operator exports runtime telemetry or starts with a supported sample.
2. An adapter maps source events to the Nexus Lens trace contract.
3. The validator rejects invalid or incompatible records with line-level errors.
4. The redactor removes configured content and identifiers.
5. The analyzer derives metrics and applies deterministic detection rules.
6. The operator receives `analysis.json` and a self-contained `report.html`.
7. The report shows findings, evidence references, uncertainty, configuration comparisons, and suggested changes.
8. The operator decides whether to change a runtime, model, prompt, tool-loading strategy, cache policy, or workflow.

## 7. Functional requirements

### P0 — Required for v0.1

| ID    | Requirement              | Acceptance condition                                                                                                   |
| ----- | ------------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| P0-01 | JSONL import             | Imports a conforming fixture and reports exact line/field errors for invalid records.                                  |
| P0-02 | Versioned validation     | Rejects unsupported major schema versions; preserves unknown forward-compatible extension fields.                      |
| P0-03 | Deterministic redaction  | Produces the same redacted output for the same input/configuration; never modifies the source file.                    |
| P0-04 | Derived metrics          | Calculates cost, duration, request count, input/output units, retries, tool calls, fallback count, and outcome status. |
| P0-05 | Outcome economics        | Calculates cost per completed and accepted outcome when the required outcome records exist.                            |
| P0-06 | Anti-pattern detection   | Runs at least six explainable rules with evidence and configurable thresholds.                                         |
| P0-07 | Configuration comparison | Compares at least two configurations on the same benchmark cases.                                                      |
| P0-08 | Pareto analysis          | Identifies non-dominated configurations using declared quality, cost, latency, and reliability measures.               |
| P0-09 | Local JSON output        | Writes a versioned analysis artifact without requiring network access.                                                 |
| P0-10 | Local HTML output        | Creates a self-contained report viewable from disk with no external CDN calls.                                         |
| P0-11 | Privacy-safe defaults    | Prompt bodies, hidden reasoning, credentials, and full tool payloads are absent unless explicitly enabled.             |
| P0-12 | Synthetic example        | Ships a small fictional trace and expected analysis snapshot.                                                          |

### P1 — Candidate for v0.2

- OpenAI-compatible trace adapter.
- OpenClaw adapter using documented/exported events.
- Hermes Agent adapter using documented/exported events.
- Configurable pricing catalogs with effective dates and currency metadata.
- Session directory import.
- Baseline comparison against an earlier analysis.
- SARIF-style findings export for CI annotations.
- Report filtering by runtime, model, task type, repository, team, or date.
- Optional local SQLite index for repeated analysis.

### P2 — Later

- Pi adapter.
- OpenTelemetry ingestion/export mapping.
- Real-time local guidance.
- Policy-as-code for efficiency budgets.
- Signed trace bundles and provenance verification.
- Hosted fleet view as a separate commercial Nexus capability.
- Human-approved routing recommendation export to Nexus Platform.

## 8. Report requirements

The first report view must answer:

1. Did the workload complete and was the result accepted?
2. What did it cost, how long did it take, and how many model/tool interactions occurred?
3. What changed compared with the selected baseline?
4. Which findings have the greatest supported impact?
5. Which configurations are Pareto efficient for this workload?
6. Which recommendations are safe to consider, and what quality guardrail applies?

Every finding displays:

- Finding ID and rule version.
- Severity: `info`, `low`, `medium`, or `high`.
- Evidence event references.
- Observed value and threshold.
- Estimated avoidable cost or work, when supportable.
- Confidence and limitations.
- Suggested remediation.
- Explicit statement that Nexus Lens did not apply the change.

## 9. Success measures

The project should measure its own product quality using:

- Trace validation accuracy on fixtures.
- Analyzer determinism.
- False-positive rate on labeled rule fixtures.
- Percentage of findings with inspectable evidence.
- Adapter conformance pass rate.
- Report generation success rate.
- Time and memory needed to analyze fixed-size trace sets.
- Reproducibility of benchmark results.
- Maintainer-reviewed remediation usefulness.

Do not optimize project success around the total number of tokens observed or the number of findings generated.

## 10. Non-functional requirements

- Node.js 22+ and pnpm 10+ to align with the current Nexus engineering baseline.
- TypeScript strict mode.
- No telemetry or network calls by default.
- Streaming JSONL processing for large files.
- Stable ordering of derived output for reproducible diffs.
- Integer micro-units or decimal strings for money; never binary floating point.
- Cross-platform support for macOS, Linux, and Windows where dependencies allow.
- All shipped examples use fictional data.
- A full local analysis should fail safely without corrupting input artifacts.

## 11. Open-source/commercial boundary

Open source:

- Trace schema and validators.
- CLI and local report.
- Basic adapters.
- Deterministic analyzer rules.
- Benchmark runner.
- Human-readable and machine-readable recommendations.

Commercial Nexus Platform:

- Managed multi-tenant collection.
- Customer fleet dashboard.
- Automatic budget and policy enforcement.
- Automatic runtime/model routing and remediation.
- Managed connectors, credentials, and tenant governance.
- Proprietary aggregated outcome intelligence with consent.

The open-source project remains independently useful.

## 12. Scope decisions requiring maintainer approval

- Final product and package names.
- License and contributor agreement.
- First supported runtime adapter.
- Whether optional local SQLite enters v0.1 or v0.2.
- Whether prompt text support ships at all, even behind explicit opt-in.
- Stable public schema release criteria.
