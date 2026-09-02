# Nexus Lens Agent and Engineering Rules

**Version:** 1.0  
**Status:** Non-negotiable repository instructions

## Product invariants

1. Nexus Lens is an observability and efficiency analyzer, not an agent harness.
2. The v0.1 product is local-first and read-only.
3. Analysis must remain useful without a Nexus Platform account.
4. Runtime-specific behavior belongs behind adapters.
5. Canonical analysis operates only on the neutral versioned trace contract.
6. Quality, reliability, policy, and privacy constrain cost optimization.
7. Recommendations are explainable and never auto-applied in v0.1.
8. Missing cost, outcome, or quality data remains unavailable; it is never treated as zero.
9. Prompt bodies, hidden reasoning, credentials, and full tool payloads are excluded by default.
10. The project must not copy Uber’s source code, text, diagrams, internal metrics, or visual assets.

## Open-source boundary

- Do not add a mandatory dependency on the private Nexus Platform repository.
- Do not commit private Nexus contracts unless explicitly approved for public release.
- Do not commit customer traces, prompts, memories, credentials, tenant policies, or proprietary routing data.
- Commercial multi-tenant collection, automatic enforcement, and proprietary outcome intelligence remain outside this repository.

## Architecture rules

- Use strict TypeScript.
- Validate all external input at the boundary.
- Use decimal strings/bigint/rational arithmetic for counts and money; no binary floating-point currency math.
- Use explicit serializers/parsers at JSON boundaries.
- Stream large JSONL inputs.
- Redact before persistence or analysis.
- Fail closed when redaction or validation is uncertain.
- Keep rule output deterministic and versioned.
- Preserve stable ordering and evidence references.
- Adapters cannot bypass canonical validation or mandatory redaction.
- No outbound network calls or telemetry by default.
- The local HTML report must be self-contained, escaped, and governed by a strict CSP.

## Scope controls

Do not add any of the following without an approved ADR:

- Agent execution.
- Model proxying.
- Automatic routing changes.
- Automatic remediation.
- Hosted control plane.
- Multi-tenant storage.
- Context graph.
- Tool marketplace.
- Raw prompt/content capture.
- Background telemetry.

## Repository behavior

- Inspect existing work before editing.
- Preserve unrelated user changes.
- Use small, reviewable commits.
- Update specs, fixtures, tests, and migration notes together.
- Record material contract/architecture decisions in ADRs.
- Pin dependencies and commit lockfiles.
- Do not create empty packages merely to match a future diagram.
- Generated outputs must be reproducible and clearly marked.

## Testing requirements

- Every schema event has valid and invalid fixtures.
- Every standard rule has positive, negative, boundary, and missing-evidence tests.
- Monetary arithmetic has exact round-trip tests.
- Security fixtures include secrets and HTML injection.
- Identical input/configuration/version yields identical analysis JSON.
- A release cannot rely only on coverage percentage.

## Required completion report

Every coding-agent handoff states:

- Outcome achieved.
- Files changed.
- Public contracts or schema versions changed.
- Rules/thresholds changed.
- Tests/checks run and results.
- Privacy/security impact.
- Network/telemetry impact.
- Compatibility impact.
- Known limitations.
- Rollback method.
- Remaining maintainer decision.

Do not claim completion when required verification was not run.

