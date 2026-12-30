# Nexus Lens Development Roadmap

**Roadmap type:** Milestone and evidence based  
**Rule:** Do not commit calendar dates until maintainers confirm staffing and availability.

## North star

Make agent efficiency inspectable across runtimes by connecting provider/internal cost to accepted outcomes, reliability, latency, and human correction—without requiring operators to upload private traces.

## Phase 0 — Repository and decisions

### Scope

- Confirm product/repository/package name.
- Approve licensing and contribution model.
- Create monorepo scaffold and CI.
- Approve ADR-0001 through ADR-0003.
- Establish source formatting, linting, typecheck, test, and release conventions.
- Define public security contact.

### Exit criteria

- Clean repository with required root documents.
- `pnpm check` runs on an empty/minimal scaffold.
- No production analyzer code before the trace schema review.
- License and third-party policy approved.

## Phase 1 — Neutral trace vertical slice (v0.0.x)

**Implementation status:** Complete and verified locally as of 2026-09-05. See
[the Phase 1 completion report](evidence/PHASE_1_COMPLETION_REPORT.md). Public release gates remain.

### Scope

- Implement canonical trace envelope and initial standard events.
- Implement explicit JSON serializers/parsers.
- Build streaming JSONL validator.
- Add deterministic redaction.
- Ship synthetic valid, invalid, sensitive, and incomplete fixtures.
- Implement `nexus-lens validate` and `nexus-lens redact`.

### Demonstration

```text
synthetic runtime export
-> canonical JSONL
-> validation diagnostics
-> redacted JSONL
```

### Exit criteria

- Contract tests cover every initial event.
- Invalid major versions and conflicting duplicates fail.
- Secret and HTML-injection fixtures are safe.
- Identical inputs produce identical normalized output.

## Phase 2 — Analysis and local report MVP (v0.1.0)

**Implementation status:** Complete and verified locally as of 2026-09-13. See the
[Phase 2 completion report](evidence/PHASE_2_COMPLETION_REPORT.md). `lens.trace.v0.2` adds the explicit evidence needed by
the six initial rules while homogeneous v0.1 input remains supported. `lens.analysis.v0.1` and
`lens.config.analysis.v0.1` now define exact, deterministic artifact boundaries before reduction
begins. The bounded streaming reducer now produces deterministic core metrics, completeness profiles,
and six versioned evidence-linked standard findings. The local `analyze` command now publishes
byte-identical canonical artifacts offline with safe failure preservation. The local `report`
command now validates `lens.analysis.v0.1` strictly and publishes a deterministic, self-contained,
script-free HTML report with no external requests. The exact 100,000-event analysis/report
measurement, repeat-run hashes, clean-clone gate, and repository audit are complete. No public
release is approved; the completion report records the remaining owner decisions.

### Scope

- Implement session/task/execution reduction.
- Calculate core operational and outcome metrics.
- Implement at least six standard anti-pattern rules.
- Generate versioned `analysis.json`.
- Build self-contained local HTML report.
- Add `nexus-lens analyze` and `nexus-lens report` (implemented); consider `nexus-lens doctor` later.
- Add no-network and large-file integration tests.

The six initial rules are missing outcome, unpriced usage, tool-schema dominance, model-mediated
polling, retry loop, and fallback thrashing. Configuration comparison and Pareto analysis remain
Phase 3 work.

### Demonstration

```text
neutral trace
-> local analysis
-> evidence-linked findings
-> private self-contained HTML report
```

### Exit criteria

- P0 product requirements pass.
- Findings are deterministic and evidence-linked.
- Missing outcomes/pricing remain unavailable rather than zero.
- Report opens offline and makes zero network requests.
- Public fixtures and documentation contain no private Nexus/customer data.

## Phase 3 — Benchmark and configuration comparison (v0.2.0)

**Implementation status:** Complete and verified locally as of 2026-12-30. See the
[Phase 3 completion report](evidence/PHASE_3_COMPLETION_REPORT.md) and
[ADR-0005](adr/ADR-0005-phase3-benchmark-comparison-contracts.md). Strict
`lens.benchmark.suite.v0.1`, `lens.benchmark.run-set.v0.1`, and `lens.benchmark.comparison.v0.1`
contracts, additive analyzer correction-duration metrics (`analyzerVersion: 0.2.0`), streaming
comparability/guardrail/Pareto evaluation, `benchmark validate`/`compare`/`report` CLI commands,
offline comparison HTML reporting, a 10-case fictional benchmark suite, and 10,000-run performance
evidence are implemented and verified. Public release remains an owner decision.

### Scope

- Implement benchmark suite validator.
- Support result import for at least two configurations.
- Add quality/cost/latency/reliability comparison.
- Implement Pareto frontier.
- Add human-correction-aware unit economics.
- Ship a fictional public benchmark suite.

### Exit criteria

- Case-set mismatches fail.
- Pareto calculations pass golden tests.
- Reports show sample size and uncertainty.
- No single “best” configuration is asserted when tradeoffs remain.

## Phase 4 — Runtime adapters (v0.3.x)

### Sequence

1. Neutral JSONL reference adapter.
2. OpenAI-compatible/provider trace adapter where stable documented exports exist.
3. OpenClaw adapter.
4. Hermes Agent adapter.
5. Pi adapter.

### Adapter gate

An adapter ships only when:

- Its source format is documented or fixture-permitted.
- It has a license/provenance review.
- It passes adapter conformance tests.
- Unsupported data is disclosed.
- It does not require customer credentials for offline export parsing.

## Phase 5 — Workflow integration and real-time local guidance (v0.4+)

Potential scope:

- OpenTelemetry mapping.
- CI report/SARIF export.
- Baseline regression detection.
- Optional local index.
- Real-time local findings from streaming traces.
- Human-approved recommendation export.

Automatic remediation remains outside the open-source analyzer unless separately approved through an ADR and protected by explicit user authorization.

## Commercial Nexus integration track

This track occurs in the private Nexus Platform repository and must not block the standalone open-source tool:

1. Map Nexus usage/audit/runtime events to the public trace schema.
2. Run Lens analysis locally against synthetic Nexus traces.
3. Add private tenant-scoped collection and report ingestion.
4. Add human-reviewed routing recommendations.
5. Add automatic routing/enforcement only after measured safety and outcome gates.

## Deferred ideas

- Fleet-wide hosted observability.
- Proprietary outcome graph.
- Automated skill improvement.
- Context graph.
- Autonomous route/model switching.
- Marketplace for rule/adapter packages.

Deferral prevents the public repository from becoming another broad control plane before the neutral trace and analysis contract prove useful.

## Release naming

- `0.0.x`: trace/scaffold experiments.
- `0.1.0`: local analyzer + report MVP.
- `0.2.0`: benchmark comparison.
- `0.3.x`: adapters.
- `1.0.0`: stable trace/report contracts and published compatibility policy.

## Go/no-go review at each phase

Ask:

- Does this phase remain useful without Nexus Platform?
- Does it preserve local-first privacy?
- Is the finding/outcome evidence inspectable?
- Are quality and reliability treated as constraints on cost optimization?
- Are new dependencies justified?
- Does the release avoid hidden commercial lock-in?
