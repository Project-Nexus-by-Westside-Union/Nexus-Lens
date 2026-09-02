# Archived Antigravity Prompt — Repository Bootstrap and Plan Only

**Status:** Completed historical bootstrap instruction. The current reviewed plan is under `docs/plans/`. Do not rerun this prompt as the active implementation instruction.

---

You are preparing the initial repository structure for a new open-source Project Nexus tool. The provisional name is **Nexus Lens**.

Nexus Lens is a local-first, read-only observability and efficiency analyzer for AI-agent workloads. It is not an agent harness, model proxy, customer dashboard, or hosted control plane. It will normalize runtime traces, calculate outcome-level efficiency, detect explainable waste patterns, compare configurations, and produce local JSON/HTML reports.

## First instruction: audit and plan only

Before changing files:

1. Read every root Markdown file.
2. Read every file under `docs/`, including ADRs.
3. Treat `AGENTS.md` as non-negotiable.
4. Inspect the repository and report its exact current state.
5. Identify contradictions, missing decisions, unsafe assumptions, and naming/license gates.
6. Produce an implementation plan for **Phase 0 and Phase 1 only**.

Do **not** write production code, install dependencies, create packages, generate a lockfile, commit, push, publish, or alter licensing during this first task. I will review and approve the plan before implementation.

## Required planning output

Create `docs/plans/INITIAL_REPOSITORY_AND_TRACE_VERTICAL_SLICE_PLAN.md` containing:

- Objective and non-goals.
- Proposed smallest physical repo structure.
- Exact root toolchain and pinned-version selection process.
- Trace-schema event types included in the first vertical slice.
- JSON boundary and exact monetary/unit representation.
- Redaction pipeline.
- CLI behavior for `validate` and `redact`.
- Synthetic fixture matrix.
- Unit, contract, integration, and security tests.
- CI checks.
- Dependency and license review.
- Step-by-step implementation batches, each independently testable.
- Files expected to be created or changed per batch.
- Risks, rollback, and decision gates.
- Explicit list of deferred work.

Also create `docs/plans/OPEN_DECISIONS.md` with only decisions that genuinely require owner approval. Do not use open questions to avoid decisions already established in the specifications.

## Mandatory constraints

- Node.js 22+, pnpm 10+, TypeScript strict, pnpm workspaces, Turborepo, Zod, Vitest, ESLint, and Prettier are the target baseline.
- No outbound network calls or analytics by default.
- No prompt bodies, hidden reasoning, credentials, full tool payloads, or real customer data.
- All examples and tests use fictional data.
- Use decimal strings at JSON boundaries and bigint/decimal-safe arithmetic internally for large counts and monetary micros.
- Missing values remain unavailable; never coerce them to zero.
- Runtime-specific parsing belongs behind adapters.
- No private Project Nexus Platform source code may be copied into this repository.
- Do not copy Uber code, article text, diagrams, metrics, or visual assets. The Uber article is methodology inspiration only.
- Do not implement OpenClaw, Hermes Agent, Pi, OpenTelemetry, a hosted service, automatic routing, automatic remediation, a context graph, or raw content capture in the first vertical slice.
- The initial local HTML report is Phase 2, not Phase 1.
- Do not add empty placeholder packages merely to match the target diagram.

## Proposed first vertical slice to plan

The first slice should prove:

```text
synthetic canonical JSONL
-> streaming validation
-> deterministic redaction
-> validated/redacted JSONL
-> exact diagnostics and tests
```

It should include only the smallest event subset necessary to prove the contract, such as:

- `session.started`
- `request.completed`
- `tool.call_completed`
- `execution.completed`
- `result.accepted`
- `outcome.recorded`

You may recommend a different minimal set only if you explain why it better proves the specified contract.

## Completion response

When the planning task is finished, report:

- Files created.
- Key decisions encoded.
- Decisions still awaiting approval.
- Risks found.
- Verification performed.
- Confirmation that no production code, dependency installation, commit, push, or publication occurred.

Stop and wait for approval.

---
