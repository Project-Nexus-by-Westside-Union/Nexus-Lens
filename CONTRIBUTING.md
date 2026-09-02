# Contributing to Nexus Lens

Nexus Lens is in pre-release design. Maintainers may change public contracts until v1.0.

## Before contributing

- Read `START_HERE.md`, `AGENTS.md`, and the relevant specification.
- Search open issues and ADRs.
- Do not include private traces, prompts, credentials, customer data, or proprietary code.
- Large feature or contract changes require an issue/design discussion before implementation.

## Pull requests

Keep pull requests focused. Include:

- Problem and intended behavior.
- Files and public contracts changed.
- Test evidence.
- Security/privacy impact.
- Compatibility and migration impact.
- Screenshots only when useful and containing synthetic data.

Contract, rule, or adapter changes require fixtures. Rule changes require positive and negative examples.

## Commit style

Use concise imperative messages. Do not mix mechanical formatting with behavioral changes when avoidable.

## Developer Certificate of Origin

Nexus Lens uses the Developer Certificate of Origin (DCO) as its initial contribution sign-off model. External contributors must certify commits with:

```bash
git commit -s
```

Automated DCO enforcement will be enabled before the repository begins accepting outside contributions.

## Code of conduct

Add an approved code of conduct before public community launch.
