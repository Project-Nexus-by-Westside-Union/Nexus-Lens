# Nexus Lens Repository and Build Guide

## 1. Repository creation

Recommended repository name while naming is provisional:

```text
project-nexus-lens
```

Before making it public:

- Confirm name/domain/package availability.
- Approve license and ownership.
- Configure private security contact.
- Ensure the first commit contains only synthetic data.

## 2. Root files

Copy these package files into the new repository root:

```text
START_HERE.md
README.md
AGENTS.md
CONTRIBUTING.md
GOVERNANCE.md
SECURITY.md
LICENSE_RECOMMENDATION.md
ANTIGRAVITY_REPO_BOOTSTRAP_PROMPT.md
docs/
examples/
```

After licensing approval, add the actual `LICENSE` file. Do not commit `LICENSE_RECOMMENDATION.md` as if it were the license.

## 3. Scaffold target

```text
apps/cli
packages/trace-schema
packages/trace-reader
packages/redaction
packages/analyzer-core
packages/rules-standard
packages/benchmark-core
packages/report-model
packages/local-report
packages/adapter-sdk
packages/adapters/neutral-jsonl
tests/contract
tests/integration
tests/fixtures
```

Antigravity should propose the smallest physical package set for the first vertical slice. Empty placeholder packages are not progress.

## 4. Root toolchain target

```json
{
  "private": true,
  "packageManager": "pnpm@10",
  "engines": {
    "node": ">=22",
    "pnpm": ">=10"
  },
  "scripts": {
    "build": "turbo run build",
    "lint": "eslint . --max-warnings 0",
    "format": "prettier --check .",
    "typecheck": "turbo run typecheck",
    "test": "vitest run",
    "check": "pnpm format && pnpm lint && pnpm typecheck && pnpm test"
  }
}
```

Pin exact tool versions in the implemented `package.json` and commit the lockfile.

## 5. First vertical slice

Implement in this order:

1. `trace-schema`: envelope + `session.started`, `request.completed`, `tool.call_completed`, `execution.completed`, `result.accepted`, `outcome.recorded`.
2. `neutral-jsonl`: identity adapter proving the adapter contract.
3. `trace-reader`: streaming validation with line diagnostics.
4. `redaction`: structural minimization, identifier policy, and residual-secret scanning.
5. `analyzer-core`: task/session grouping and core counts/cost/duration.
6. `rules-standard`: `missing_outcome` and `unpriced_usage` first.
7. `cli`: `validate` and `analyze`.
8. `local-report`: minimal offline summary.

Do not begin runtime-specific adapters until this slice is tested end to end.

## 6. Branch and review policy

- Protected `main`.
- Small, reviewable pull requests.
- ADR for material contract or architecture changes.
- Contract changes include migration notes and fixtures.
- Generated files are reproducible and identified.
- A coding agent may not self-approve or merge its own contract change.

## 7. CI target

Required checks:

- Format.
- Lint.
- Typecheck.
- Unit tests.
- Contract fixtures.
- Integration test for CLI pipeline.
- Secret scan.
- Dependency/license scan.
- Build local report.
- Verify generated report has no external network references.

## 8. Artifact conventions

```text
.lens/
├── normalized.jsonl
├── analysis.json
├── report.html
└── manifest.json
```

`.lens/` should be ignored by default because it may contain private derived data. Synthetic fixtures live under version control in `examples/` and `tests/fixtures/`.

## 9. Local development target

```bash
corepack enable
pnpm install --frozen-lockfile
pnpm check
pnpm --filter @nexus-lens/cli dev -- validate examples/traces/sample-session.jsonl
```

Command and package names remain subject to naming review.

## 10. Documentation rule

The spec is not decorative. Update documentation, schema fixtures, tests, and changelog together whenever a public behavior changes.
