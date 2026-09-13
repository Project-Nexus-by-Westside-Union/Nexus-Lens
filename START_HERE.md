# Project Nexus Lens — Start Here

- **Package version:** 1.0
- **Status:** Active repository — Phase 1 and Phase 2 Batches 6–12 implemented and verified locally
- **Owner:** Westside Union / Project Nexus
- **Product name:** “Nexus Lens” is provisional until naming and trademark checks are complete.

## What this repository is

Nexus Lens is a proposed open-source, local-first observability and efficiency toolkit for AI-agent workloads. It converts runtime-specific execution records into a neutral trace format, evaluates cost and operational efficiency against completed outcomes, identifies avoidable waste patterns, compares runtime/model configurations, and produces a self-contained local report.

It is **not** another agent harness and it does not execute, control, or automatically reroute customer work in the first release.

## Read in this order

1. [`README.md`](README.md) — public product explanation and quick-start target.
2. [`docs/PRODUCT_SPEC.md`](docs/PRODUCT_SPEC.md) — users, requirements, boundaries, and acceptance criteria.
3. [`docs/SYSTEM_ARCHITECTURE.md`](docs/SYSTEM_ARCHITECTURE.md) — implementation architecture and package boundaries.
4. [`docs/TRACE_SCHEMA_SPEC.md`](docs/TRACE_SCHEMA_SPEC.md) — canonical v0.1/v0.2 trace contract.
5. [`docs/TRACE_READER_SPEC.md`](docs/TRACE_READER_SPEC.md) — bounded streaming, limits, and diagnostic behavior.
6. [`docs/REDACTION_SPEC.md`](docs/REDACTION_SPEC.md) — structural minimization, identifier policy, and residual-secret handling.
7. [`docs/CLI_SPEC.md`](docs/CLI_SPEC.md) — commands, exit codes, safe output publication, and JSON diagnostics.
8. [`docs/REPORT_MODEL_SPEC.md`](docs/REPORT_MODEL_SPEC.md) — analysis/configuration JSON, exact values, completeness, and deterministic identity.
9. [`docs/LOCAL_REPORT_SPEC.md`](docs/LOCAL_REPORT_SPEC.md) — deterministic static HTML, CSP, escaping, accessibility, and limits.
10. [`docs/ANALYSIS_ENGINE_SPEC.md`](docs/ANALYSIS_ENGINE_SPEC.md) — metrics, detection rules, and recommendations.
11. [`docs/BENCHMARKING_SPEC.md`](docs/BENCHMARKING_SPEC.md) — workload evaluation and Pareto comparison.
12. [`docs/PRIVACY_AND_SECURITY.md`](docs/PRIVACY_AND_SECURITY.md) — local-first and safe telemetry requirements.
13. [`docs/evidence/PHASE_1_COMPLETION_REPORT.md`](docs/evidence/PHASE_1_COMPLETION_REPORT.md) — Batch 5 evidence, measured limits, and remaining gates.
14. [`docs/evidence/PHASE_2_COMPLETION_REPORT.md`](docs/evidence/PHASE_2_COMPLETION_REPORT.md) — Batch 12 performance, determinism, security, audit, compatibility, and release evidence.
15. [`docs/adr/ADR-0004-phase2-contract-evolution-and-static-report.md`](docs/adr/ADR-0004-phase2-contract-evolution-and-static-report.md) — approved Phase 2 contract decisions.
16. [`docs/plans/PHASE_2_ANALYSIS_AND_LOCAL_REPORT_IMPLEMENTATION_PLAN.md`](docs/plans/PHASE_2_ANALYSIS_AND_LOCAL_REPORT_IMPLEMENTATION_PLAN.md) — implemented Phase 2 batches and review boundaries.
17. [`docs/plans/PHASE_3_BENCHMARK_AND_CONFIGURATION_COMPARISON_IMPLEMENTATION_PLAN.md`](docs/plans/PHASE_3_BENCHMARK_AND_CONFIGURATION_COMPARISON_IMPLEMENTATION_PLAN.md) — proposed Phase 3 contracts, exact comparison semantics, batches, and approval boundary.
18. [`docs/ROADMAP.md`](docs/ROADMAP.md) — milestone sequence and release gates.
19. [`docs/NEXUS_PLATFORM_INTEGRATION.md`](docs/NEXUS_PLATFORM_INTEGRATION.md) — the clean boundary with the commercial Nexus Platform.
20. [`AGENTS.md`](AGENTS.md) — non-negotiable coding-agent rules.

## Current action

Review the
[Phase 3 benchmark and configuration comparison plan](docs/plans/PHASE_3_BENCHMARK_AND_CONFIGURATION_COMPARISON_IMPLEMENTATION_PLAN.md).
It proposes import-only local comparison, separate suite/run-set/comparison contracts, exact
Pareto semantics, descriptive uncertainty, and Batches 13–19. Phase 3 implementation, runtime
adapters, public publication, and Nexus Platform integration require separate authorization. Do
not copy private Nexus Platform source code, customer traces, or proprietary routing data into this
repository.

## Licence

Apache-2.0 is the approved project licence. Keep the official [`LICENSE`](LICENSE) text unmodified. Exact project attribution and final name/package publication remain gated as described in [`LICENSE_RECOMMENDATION.md`](LICENSE_RECOMMENDATION.md).
