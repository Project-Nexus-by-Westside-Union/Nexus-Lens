# Project Nexus Lens — Start Here

**Package version:** 1.0  
**Status:** Development baseline  
**Owner:** Westside Union / Project Nexus  
**Product name:** “Nexus Lens” is provisional until naming and trademark checks are complete.

## What this repository is

Nexus Lens is a proposed open-source, local-first observability and efficiency toolkit for AI-agent workloads. It converts runtime-specific execution records into a neutral trace format, evaluates cost and operational efficiency against completed outcomes, identifies avoidable waste patterns, compares runtime/model configurations, and produces a self-contained local report.

It is **not** another agent harness and it does not execute, control, or automatically reroute customer work in the first release.

## Read in this order

1. [`README.md`](README.md) — public product explanation and quick-start target.
2. [`docs/PRODUCT_SPEC.md`](docs/PRODUCT_SPEC.md) — users, requirements, boundaries, and acceptance criteria.
3. [`docs/SYSTEM_ARCHITECTURE.md`](docs/SYSTEM_ARCHITECTURE.md) — implementation architecture and package boundaries.
4. [`docs/TRACE_SCHEMA_SPEC.md`](docs/TRACE_SCHEMA_SPEC.md) — canonical trace contract.
5. [`docs/ANALYSIS_ENGINE_SPEC.md`](docs/ANALYSIS_ENGINE_SPEC.md) — metrics, detection rules, and recommendations.
6. [`docs/BENCHMARKING_SPEC.md`](docs/BENCHMARKING_SPEC.md) — workload evaluation and Pareto comparison.
7. [`docs/PRIVACY_AND_SECURITY.md`](docs/PRIVACY_AND_SECURITY.md) — local-first and safe telemetry requirements.
8. [`docs/ROADMAP.md`](docs/ROADMAP.md) — milestone sequence and release gates.
9. [`docs/NEXUS_PLATFORM_INTEGRATION.md`](docs/NEXUS_PLATFORM_INTEGRATION.md) — the clean boundary with the commercial Nexus Platform.
10. [`AGENTS.md`](AGENTS.md) — non-negotiable coding-agent rules.

## Recommended first action

Create a new public repository and copy this package into its root. Do not copy the private Nexus Platform source code into the public repository. Use [`ANTIGRAVITY_REPO_BOOTSTRAP_PROMPT.md`](ANTIGRAVITY_REPO_BOOTSTRAP_PROMPT.md) to ask Antigravity for an implementation plan and scaffold proposal before it writes production code.

## Licensing gate

Apache-2.0 is the current recommendation, not a completed legal decision. Confirm the project name, ownership, third-party licenses, contributor policy, and patent posture before publishing a `LICENSE` file or accepting external contributions. See [`LICENSE_RECOMMENDATION.md`](LICENSE_RECOMMENDATION.md).

