# Nexus Lens Document Index

| Document                                                                           | Purpose                                                              | Owner                                         | Status                        |
| ---------------------------------------------------------------------------------- | -------------------------------------------------------------------- | --------------------------------------------- | ----------------------------- |
| `START_HERE.md`                                                                    | Repository entry point and reading order                             | Product + Engineering                         | Current                       |
| `README.md`                                                                        | Public project overview                                              | Product                                       | Draft for v0.1                |
| `docs/PRODUCT_SPEC.md`                                                             | Product scope, requirements, and acceptance criteria                 | Product                                       | Baseline                      |
| `docs/SYSTEM_ARCHITECTURE.md`                                                      | Components, data flow, package boundaries, and technology choices    | Architecture                                  | Phase 2 implemented           |
| `docs/TRACE_SCHEMA_SPEC.md`                                                        | Canonical event model and compatibility contract                     | Architecture                                  | Batch 6 dual-version contract |
| `docs/migrations/lens.trace.v0.1.md`                                               | Initial pre-stable trace-contract implementation note                | Architecture + Engineering                    | Current                       |
| `docs/migrations/lens.trace.v0.2.md`                                               | Additive v0.2 event contracts and migration guidance                 | Architecture + Engineering                    | Current                       |
| `docs/TRACE_READER_SPEC.md`                                                        | Bounded JSONL reader, limits, and diagnostic contract                | Engineering + Security                        | Batch 6 dual-version update   |
| `docs/migrations/trace-reader-v0.0.1.md`                                           | Initial trace-reader implementation and compatibility note           | Engineering                                   | Current                       |
| `docs/migrations/trace-reader-v0.0.2.md`                                           | Dual-version reader and mixed-version failure                        | Engineering                                   | Current                       |
| `docs/REDACTION_SPEC.md`                                                           | Structural filtering, identifier policy, and safe summary            | Engineering + Security                        | Batch 6 v0.2 policy update    |
| `docs/migrations/redaction-v0.0.1.md`                                              | Initial redaction policy implementation and compatibility note       | Engineering + Security                        | Current                       |
| `docs/migrations/redaction-v0.0.2.md`                                              | v0.2 allowlists and redaction-policy migration                       | Engineering + Security                        | Current                       |
| `docs/CLI_SPEC.md`                                                                 | CLI commands, exit codes, diagnostics, and safe output protocol      | Engineering + Security                        | Phase 2 / CLI v0.0.4          |
| `docs/migrations/cli-v0.0.1.md`                                                    | Initial CLI implementation and compatibility note                    | Engineering                                   | Current                       |
| `docs/migrations/cli-v0.0.2.md`                                                    | Dual-version CLI behavior and rollback                               | Engineering                                   | Current                       |
| `docs/migrations/cli-v0.0.3.md`                                                    | Analyze command, compatibility, privacy, and rollback                | Engineering + Security                        | Current                       |
| `docs/migrations/cli-v0.0.4.md`                                                    | Report command, compatibility, privacy, and rollback                 | Engineering + Security                        | Current                       |
| `docs/migrations/cli-v0.0.5.md`                                                    | Benchmark CLI subcommands, path containment, and rollback            | Engineering + Security                        | Current                       |
| `docs/REPORT_MODEL_SPEC.md`                                                        | Analysis/configuration contracts, exact values, and identity         | Architecture + Engineering                    | Phase 2 implemented           |
| `docs/migrations/lens.analysis.v0.1.md`                                            | Initial analysis-artifact contract and compatibility note            | Architecture + Engineering                    | Current                       |
| `docs/migrations/lens.config.analysis.v0.1.md`                                     | Initial analyzer-configuration contract and compatibility note       | Architecture + Engineering                    | Current                       |
| `docs/migrations/analyzer-core-v0.0.1.md`                                          | Initial bounded streaming analyzer implementation and rollback       | Engineering                                   | Current                       |
| `docs/migrations/analyzer-core-v0.0.2.md`                                          | Rule-plugin boundary, compatibility, and rollback                    | Engineering                                   | Current                       |
| `docs/migrations/analyzer-core-v0.0.3.md`                                          | Additive human-correction duration metrics (`analyzerVersion 0.2`)   | Engineering                                   | Current                       |
| `docs/migrations/rules-standard-v0.0.1.md`                                         | Initial six-rule implementation, defaults, and rollback              | Engineering + Data                            | Current                       |
| `docs/ANALYSIS_ENGINE_SPEC.md`                                                     | Derived metrics, anti-pattern rules, and recommendations             | Engineering + Data                            | Batch 9 rules implementation  |
| `docs/LOCAL_REPORT_SPEC.md`                                                        | Static HTML rendering, CSP, escaping, accessibility, and limits      | Engineering + Security                        | Phase 2 implemented/evidenced |
| `docs/migrations/local-report-v0.0.1.md`                                           | Initial local-report package, compatibility, and rollback            | Engineering + Security                        | Current                       |
| `docs/migrations/local-report-v0.0.2.md`                                           | Static benchmark comparison report renderer and compatibility        | Engineering + Security                        | Current                       |
| `docs/migrations/lens.benchmark.suite.v0.1.md`                                     | Initial benchmark suite JSON contract and safety boundary            | Architecture + Engineering                    | Current                       |
| `docs/migrations/lens.benchmark.run-set.v0.1.md`                                   | Initial local benchmark run-set manifest contract                    | Architecture + Engineering                    | Current                       |
| `docs/migrations/lens.benchmark.comparison.v0.1.md`                                | Initial deterministic benchmark comparison contract                  | Architecture + Engineering                    | Current                       |
| `docs/BENCHMARKING_SPEC.md`                                                        | Workload benchmark format and Pareto evaluation                      | Engineering + Evaluation                      | Baseline                      |
| `docs/PRIVACY_AND_SECURITY.md`                                                     | Threat boundaries, redaction, and safe defaults                      | Security                                      | Phase 2 evidence update       |
| `docs/TESTING_AND_RELEASE.md`                                                      | Test strategy, fixtures, versioning, and release gates               | Engineering                                   | Batch 12 evidence update      |
| `docs/evidence/PHASE_1_COMPLETION_REPORT.md`                                       | Batch 5 verification, measured limits, and remaining gates           | Engineering + Security                        | Current                       |
| `docs/evidence/PHASE_2_COMPLETION_REPORT.md`                                       | Batch 12 performance, determinism, audit, compatibility, and gates   | Engineering + Security                        | Current                       |
| `docs/evidence/PHASE_3_COMPLETION_REPORT.md`                                       | Phase 3 benchmark comparison, Pareto, and 10k-run evidence           | Engineering + Security                        | Current                       |
| `docs/plans/PHASE_2_ANALYSIS_AND_LOCAL_REPORT_IMPLEMENTATION_PLAN.md`              | Phase 2 contracts, batches, gates, and approval boundary             | Product + Engineering + Security              | Implemented through Batch 12  |
| `docs/plans/PHASE_3_BENCHMARK_AND_CONFIGURATION_COMPARISON_IMPLEMENTATION_PLAN.md` | Phase 3 contracts, exact comparison semantics, batches, and gates    | Product + Engineering + Evaluation + Security | Implemented through Batch 19  |
| `docs/ROADMAP.md`                                                                  | Milestones, sequencing, and exit criteria                            | Product + Engineering                         | Phase 3 planning update       |
| `docs/NEXUS_PLATFORM_INTEGRATION.md`                                               | Open-source/commercial boundary and contract mapping                 | Nexus Architecture                            | Baseline                      |
| `docs/REPOSITORY_AND_BUILD_GUIDE.md`                                               | Recommended monorepo and development workflow                        | Engineering                                   | Current package layout update |
| `docs/adr/ADR-0001-local-first-read-only-mvp.md`                                   | Decision: local-first, read-only initial product                     | Architecture                                  | Approved                      |
| `docs/adr/ADR-0002-neutral-versioned-trace-contract.md`                            | Decision: neutral versioned trace schema                             | Architecture                                  | Approved                      |
| `docs/adr/ADR-0003-open-core-boundary.md`                                          | Decision: standalone OSS and commercial boundary                     | Product + Architecture                        | Approved                      |
| `docs/adr/ADR-0004-phase2-contract-evolution-and-static-report.md`                 | Decision: trace v0.2, deterministic identity, static report          | Architecture + Security                       | Approved                      |
| `docs/adr/ADR-0005-phase3-benchmark-comparison-contracts.md`                       | Decision: import-only benchmark contracts, exact Pareto, uncertainty | Architecture + Evaluation + Security          | Approved                      |
| `AGENTS.md`                                                                        | Non-negotiable rules for coding agents                               | Engineering Governance                        | Current                       |
| `CONTRIBUTING.md`                                                                  | Contribution workflow and review expectations                        | Maintainers                                   | Draft                         |
| `SECURITY.md`                                                                      | Vulnerability reporting and sensitive-data guidance                  | Security                                      | Draft                         |
| `GOVERNANCE.md`                                                                    | Maintainer and decision model                                        | Maintainers                                   | Draft                         |
| `ANTIGRAVITY_REPO_BOOTSTRAP_PROMPT.md`                                             | Historical prompt used for repository creation                       | Engineering                                   | Archived                      |

## Source hierarchy

When implementation details conflict, use this order:

1. Approved ADRs.
2. `AGENTS.md` non-negotiable rules.
3. `TRACE_SCHEMA_SPEC.md` for public compatibility behavior.
4. `TRACE_READER_SPEC.md` for bounded input and diagnostic behavior.
5. `REDACTION_SPEC.md` for filtering, identifier, and secret-handling behavior.
6. `CLI_SPEC.md` for command, exit-code, diagnostics, and output-publication behavior.
7. `REPORT_MODEL_SPEC.md` for analysis/configuration shape, exact values, ordering, and identity.
8. `ANALYSIS_ENGINE_SPEC.md` for metric and finding semantics.
9. `LOCAL_REPORT_SPEC.md` for deterministic HTML, CSP, escaping, accessibility, and renderer limits.
10. `PRODUCT_SPEC.md` for user-facing scope and acceptance.
11. `SYSTEM_ARCHITECTURE.md` for internal structure.
12. Roadmap and build guides.

Do not silently resolve a conflict by choosing the easiest implementation. Record a new ADR or request a maintainer decision.
