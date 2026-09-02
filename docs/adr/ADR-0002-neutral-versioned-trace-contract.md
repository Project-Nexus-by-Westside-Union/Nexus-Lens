# ADR-0002: Neutral, versioned trace contract

**Status:** Proposed

## Context

OpenClaw, Hermes Agent, Pi, provider APIs, and custom runtimes use different event shapes. An analyzer coupled to any one source cannot make reliable cross-runtime comparisons.

## Decision

Create a public canonical JSONL event contract with explicit schema versions. Runtime-specific fields remain in adapters or namespaced extensions. The analyzer consumes only validated canonical events.

## Consequences

- Adapters absorb source churn.
- Findings and benchmarks become portable.
- Public compatibility requires fixtures and migration notes.
- Some runtime-specific detail may be unavailable unless represented in extensions.

## Rejected alternatives

- Use one runtime’s native trace as canonical.
- Parse source logs directly inside analyzer rules.
- Require OpenTelemetry as the only input before the MVP proves the event model.

