# ADR-0001: Local-first, read-only MVP

**Status:** Proposed  
**Decision owners:** Nexus Lens maintainers

## Context

Agent traces may contain sensitive code, customer data, tool results, and provider economics. The earliest product value is understanding waste and outcomes, not automatically changing production systems.

## Decision

The v0.1 product reads explicit local trace inputs, analyzes them locally, and writes local JSON/HTML artifacts. It makes no network calls or telemetry submissions by default and exposes no production mutation API.

## Consequences

Positive:

- Faster trust and adoption.
- Lower security and operational risk.
- Independent usefulness outside Nexus Platform.
- Easier deterministic testing.

Tradeoffs:

- No fleet-wide live view.
- Operators export traces manually.
- Automatic savings/remediation are deferred.

## Revisit when

Real users demonstrate that a local daemon or managed collector is necessary and a new threat/privacy review is complete.

