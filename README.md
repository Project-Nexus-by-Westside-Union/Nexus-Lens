# Nexus Lens

> Open-source observability and efficiency analysis for AI agents.

Nexus Lens helps developers and operators understand whether an AI-agent workflow is delivering useful outcomes efficiently. It reads execution traces from different agent runtimes, normalizes them into one portable format, and produces a local report covering cost, latency, reliability, retries, tool use, corrections, fallbacks, and completed outcomes.

## Why it exists

Agent teams often measure provider tokens or total spend without knowing which work actually completed, which runtime performed best, where repeated context created waste, or when an expensive configuration improved quality enough to justify itself.

Nexus Lens changes the unit of analysis from **tokens consumed** to **accepted work completed under the required quality and policy constraints**.

## Initial product promise

```text
Runtime trace
    -> neutral Nexus trace
    -> local deterministic analysis
    -> private HTML/JSON report
    -> human-reviewed recommendation
```

## MVP capabilities

- Import neutral JSONL traces.
- Validate and version trace records.
- Redact configured sensitive fields before analysis.
- Calculate session, request, execution, task, and outcome metrics.
- Detect common efficiency anti-patterns using explainable rules.
- Generate a self-contained local HTML report and machine-readable JSON result.
- Support adapter packages without making any runtime a core dependency.

Configuration comparison and Pareto analysis are planned for Phase 3/v0.2, after the local analyzer
and report have shipped and matched benchmark inputs are available.

## Explicit non-goals for v0.1

- Running agent tasks.
- Acting as a model proxy or agent gateway.
- Automatically changing production routing.
- Uploading raw prompts or customer content.
- Replacing provider billing records.
- Building a hosted multi-tenant control plane.
- Reproducing Uber’s internal software factory, context graph, dashboards, code, or assets.

## Current command-line experience

```bash
pnpm build
pnpm lens validate ./examples/traces/sample-session.jsonl
pnpm lens validate ./examples/traces/sample-session.jsonl --json
mkdir -p ./.lens
pnpm lens redact ./examples/traces/sample-session.jsonl --out ./.lens/redacted.jsonl
pnpm lens analyze ./examples/traces/sample-session.jsonl --out ./.lens/analysis.json
pnpm lens report ./.lens/analysis.json --out ./.lens/report.html
```

`validate`, `redact`, `analyze`, and `report` are implemented for homogeneous `lens.trace.v0.1` and
`lens.trace.v0.2` files. Mixed schema versions fail explicitly. The strict `lens.analysis.v0.1` report model,
`lens.config.analysis.v0.1` configuration contract, bounded streaming analyzer, and six deterministic
standard rules are implemented as private workspace packages. `analyze` runs the same mandatory
redaction pipeline, defaults to the standard rule set, and publishes deterministic analysis JSON
atomically. `report` strictly validates that artifact and publishes a deterministic, self-contained
HTML report with inline CSS/SVG, a restrictive Content Security Policy, no client JavaScript, and no
external requests. Benchmarks and runtime adapters remain later phases.
See the
[Phase 1 completion report](docs/evidence/PHASE_1_COMPLETION_REPORT.md) for the tested boundaries,
performance measurement, limitations, and remaining public-release gates. The `nexus-lens`
product/executable name remains provisional until naming review is complete.

Phase 2's analyzer/report evidence, including the exact 100,000-event measurement, deterministic
output hashes, compatibility notes, dependency audit, and remaining release decisions, is in the
[Phase 2 completion report](docs/evidence/PHASE_2_COMPLETION_REPORT.md).

## Relationship to Project Nexus

Nexus Lens is designed to stand alone as an open-source tool. It can also provide a public telemetry and analysis foundation for the commercial Nexus Platform.

The open-source project owns the neutral trace specification, local CLI, local reports, basic adapters, benchmark runner, and explainable recommendations. The commercial Nexus Platform may add hosted fleet management, tenant controls, automatic policy enforcement, automatic routing, proprietary outcome intelligence, and managed remediation.

No open-source deployment should require a Nexus subscription.

## Design inspiration and attribution

The methodology is informed by Uber Engineering’s article [“Running a Software Factory Efficiently at Uber Scale”](https://www.uber.com/ca/en/blog/efficient-software-factory/), particularly its focus on decomposing cost, evaluating outcome-denominated efficiency, benchmarking real workloads, comparing configurations across quality and cost, and identifying session-level waste patterns.

Nexus Lens is an independent implementation. Do not copy Uber source code, article text, internal metrics, diagrams, visual assets, or trademarks.

## Documentation

See [`docs/DOCUMENT_INDEX.md`](docs/DOCUMENT_INDEX.md) for the complete development documentation set.

## Project status

Phase 1 Batches 0–5 and Phase 2 Batches 6–12 are implemented and verified locally. The repository
baseline, dual-version trace schema, bounded reader, redaction package, local validation/redaction
CLI, exact report model, deterministic artifact identity, bounded streaming reduction, core exact
metrics, completeness logic, versioned standard findings, local analysis CLI, contract/golden tests, compiled-process matrix, no-network guard,
static local report, report structural snapshot, clean-clone check, and near-1 GiB Phase 1 performance
evidence are present. Batch 12 adds exact 100,000-event analysis/report measurement, deterministic
repeat-run evidence, and the final local Phase 2 audit. No production or public release has been
approved; packages remain private pending the decisions listed in the completion report.
