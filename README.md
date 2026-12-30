# Nexus Lens

> Open-source, local-first observability, efficiency analysis, and benchmark comparison for AI agents.

Nexus Lens helps developers and engineering teams evaluate whether AI-agent workflows actually deliver accepted outcomes efficiently—without uploading private traces, prompts, or credentials to a third-party service.

Instead of optimizing blindly for raw token spend, Nexus Lens ties **cost, latency, reliability, retries, tool overhead, fallbacks, and human correction effort** directly to **accepted work completed under your quality and policy guardrails**.

---

## Core principles

- **Local-first and offline by default:** Runs entirely on your machine with zero outbound network calls and zero telemetry.
- **Read-only and advisory:** Never executes agent tasks, proxies model calls, or mutates production routing (`autoApplied: false`).
- **Privacy by design:** Prompt bodies, hidden reasoning, credentials, and raw tool payloads are excluded by default; mandatory structural redaction runs before analysis and fails closed on residual secrets.
- **Exact arithmetic:** Counts, durations, ratios, and monetary micros use exact `bigint` and rational arithmetic—never binary floating-point currency math.
- **Honest missing evidence:** Missing cost, outcome, quality, or statistical confidence data stays explicitly `unavailable`; it is never silently treated as zero.
- **Tradeoffs, not manufactured winners:** Configuration benchmarks apply hard quality/policy guardrails first and report the exact **Pareto non-dominated set**, never an opaque weighted score.

---

## What you can do today (`v0.2`)

### 1. Single-trace validation, redaction, analysis, and offline HTML reporting (`v0.1`)

- **Validate** canonical JSONL traces (`lens.trace.v0.1` and `lens.trace.v0.2`, rejecting mixed versions and conflicting duplicates).
- **Redact** traces deterministically with structural allowlisting and residual-secret scanning.
- **Analyze** streaming traces into a deterministic `lens.analysis.v0.1` JSON artifact with exact operational, cost, outcome, latency, reliability, and human-correction metrics plus six explainable anti-pattern rules:
  - Missing outcome
  - Unpriced usage
  - Tool-schema dominance
  - Model-mediated polling
  - Retry loop
  - Fallback thrashing
- **Render** a self-contained, script-free offline HTML report (`script-src 'none'` CSP, zero external requests).

### 2. Multi-configuration benchmark comparison and Pareto frontier (`v0.2`)

- **Validate** strict `lens.benchmark.suite.v0.1` JSON benchmark suites (safe case/configuration metadata, declared currency, fixed dimension directions, and hard guardrails).
- **Compare** two or more candidate configurations across an explicit local run-set manifest (`lens.benchmark.run-set.v0.1`) referencing `lens.analysis.v0.1` artifacts—enforcing complete case/configuration/repetition matrix matching, compatibility checks, exact aggregates, descriptive uncertainty, hard eligibility guardrails, and exact multi-dimensional Pareto dominance.
- **Render** a self-contained, script-free offline HTML benchmark comparison report showing non-dominated tradeoffs, dominance witnesses, guardrail results, per-case breakdowns, and explicit limitations.

---

## Quick start

### Prerequisites

- **Node.js** `>= 22.0.0`
- **pnpm** `>= 10.0.0`

### Install and build

```bash
pnpm install --frozen-lockfile
pnpm build
```

### Analyze a trace and generate an offline HTML report

Run the full trace pipeline against the included synthetic example ([sample-session.jsonl](examples/traces/sample-session.jsonl)):

```bash
mkdir -p .lens

# 1. Validate the canonical trace
pnpm lens validate ./examples/traces/sample-session.jsonl

# 2. Produce a redacted canonical trace
pnpm lens redact ./examples/traces/sample-session.jsonl --out ./.lens/redacted.jsonl

# 3. Analyze metrics, completeness, and standard anti-pattern findings
pnpm lens analyze ./examples/traces/sample-session.jsonl --out ./.lens/analysis.json

# 4. Generate a self-contained local HTML report
pnpm lens report ./.lens/analysis.json --out ./.lens/report.html
```

Open `.lens/report.html` directly in any browser—no local server or internet connection required.

### Compare candidate configurations with a Pareto frontier

Run the benchmark comparison workflow against the included 10-case fictional suite ([fictional-support-triage](examples/benchmarks/fictional-support-triage/PROVENANCE.md)):

```bash
mkdir -p .lens

# 1. Validate the benchmark suite contract
pnpm lens benchmark validate ./examples/benchmarks/fictional-support-triage/suite.json

# 2. Compare candidate configurations across all matched runs
pnpm lens benchmark compare \
  ./examples/benchmarks/fictional-support-triage/suite.json \
  --runs ./examples/benchmarks/fictional-support-triage/run-set.json \
  --out ./.lens/comparison.json

# 3. Generate a self-contained comparison HTML report
pnpm lens benchmark report ./.lens/comparison.json --out ./.lens/comparison-report.html
```

Add `--json` to any command for machine-readable output, or `--force` to safely replace an existing output file atomically.

---

## CLI reference

```text
nexus-lens validate <file> [--json] [--max-errors <1-99>]
nexus-lens redact <file> --out <path> [--force] [--json]
nexus-lens analyze <file> --out <analysis.json> [--config <config.json>] [--force] [--json]
nexus-lens report <analysis.json> --out <report.html> [--force] [--json]
nexus-lens benchmark validate <suite.json> [--json]
nexus-lens benchmark compare <suite.json> --runs <run-set.json> --out <comparison.json> [--force] [--json]
nexus-lens benchmark report <comparison.json> --out <report.html> [--force] [--json]
```

| Exit code | Meaning                                                                |
| --------- | ---------------------------------------------------------------------- |
| `0`       | Success                                                                |
| `1`       | Usage, syntax, schema, matrix mismatch, or duplicate failure           |
| `2`       | Security, policy, path-safety, compatibility, or redaction failure     |
| `3`       | Input/output failure (missing file, existing target without `--force`) |
| `4`       | Resource-limit failure                                                 |

---

## Repository layout

| Package                    | Responsibility                                                              |
| -------------------------- | --------------------------------------------------------------------------- |
| `packages/trace-schema`    | Canonical `lens.trace.v0.1` / `v0.2` schemas and exact codecs               |
| `packages/trace-reader`    | Bounded streaming JSONL reader with line diagnostics                        |
| `packages/redaction`       | Deterministic structural minimization and residual-secret scanning          |
| `packages/report-model`    | Strict `lens.analysis.v0.1` and `lens.config.analysis.v0.1` contracts       |
| `packages/analyzer-core`   | Bounded streaming metric reducer (exact counts, cost, latency, corrections) |
| `packages/rules-standard`  | Six deterministic, evidence-linked anti-pattern rules                       |
| `packages/benchmark-model` | Strict `lens.benchmark.suite/run-set/comparison.v0.1` contracts             |
| `packages/benchmark-core`  | Comparability gates, exact aggregates, guardrails, and Pareto engine        |
| `packages/local-report`    | Self-contained, script-free static HTML renderers (analysis & comparison)   |
| `apps/cli`                 | `nexus-lens` command-line interface and atomic output publisher             |

---

## Development and verification

Run the full local verification suite (formatting, ESLint, strict TypeScript, unit/contract/subprocess tests, builds, doc-link checks, license checks, and secret scanning):

```bash
pnpm check
```

Run clean-clone offline verification or local performance benchmarks:

```bash
pnpm evidence:clean-clone
pnpm perf:measure:phase3
```

---

## Explicit non-goals

- Running agent tasks or executing arbitrary benchmark runners
- Acting as a model proxy or agent gateway
- Automatically changing production routing or remediation policies
- Uploading raw prompts, completions, or customer content
- Replacing provider billing records or currency conversion
- Hosting a multi-tenant SaaS control plane

---

## Roadmap and status

- **Phase 1 (`v0.0.x`):** Neutral trace schema, streaming reader, mandatory redaction, `validate` & `redact` CLI — _Complete and verified locally_ ([Phase 1 report](docs/evidence/PHASE_1_COMPLETION_REPORT.md))
- **Phase 2 (`v0.1.0`):** Streaming analyzer, 6 standard rules, `analyze` & offline HTML `report` CLI — _Complete and verified locally_ ([Phase 2 report](docs/evidence/PHASE_2_COMPLETION_REPORT.md))
- **Phase 3 (`v0.2.0`):** Import-only benchmark suites, matched run-set comparison, guardrails, exact Pareto frontier, and offline comparison HTML report — _Complete and verified locally_ ([Phase 3 report](docs/evidence/PHASE_3_COMPLETION_REPORT.md))
- **Phase 4 (`v0.3.x`):** Runtime adapters (neutral JSONL reference, provider exports, OpenClaw, Hermes Agent, Pi) — _Planned_
- **Phase 5 (`v0.4+`):** OpenTelemetry mapping, CI/SARIF export, regression tracking — _Planned_

All packages remain private pending final naming/trademark clearance and public release approval. See [`docs/DOCUMENT_INDEX.md`](docs/DOCUMENT_INDEX.md) for the complete architecture, specification, ADR, and migration documentation set.

---

## Open-source boundary and attribution

Nexus Lens is developed and maintained by **Nexus Research** and is licensed under the [Apache License 2.0](LICENSE) (see [NOTICE](NOTICE) for required redistribution attribution). It is designed to stand alone with no mandatory dependency on the commercial Nexus Platform.

Its efficiency methodology is inspired by Uber Engineering’s article [“Running a Software Factory Efficiently at Uber Scale”](https://www.uber.com/ca/en/blog/efficient-software-factory/) and is an independent implementation containing no Uber code, text, diagrams, or assets.
