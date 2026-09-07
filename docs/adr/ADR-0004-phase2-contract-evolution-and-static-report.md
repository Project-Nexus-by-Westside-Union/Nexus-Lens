# ADR-0004: Phase 2 Contract Evolution and Static Report

**Status:** Approved

## Context

The six-event `lens.trace.v0.1` contract proves the local validation and redaction boundary, but it
does not explicitly represent task/request/execution failures, context composition, tool-catalog
size, retries, routing, fallbacks, or result corrections. Those facts are required for the first
deterministic reliability and efficiency rules. Reinterpreting old payloads would make v0.1
semantics unstable.

The draft analysis model also included a wall-clock `createdAt`, which conflicts with byte-stable
output for identical inputs. The architecture named React and Vite for a report whose approved v0.1
requirements are a static, read-only, self-contained HTML artifact.

## Decision

1. Add `lens.trace.v0.2` as an additive, explicit schema version. Continue to parse and serialize
   `lens.trace.v0.1` without changing its event or payload semantics.
2. Accept exactly one supported trace schema version per input file. Reject a file that mixes v0.1
   and v0.2 with the terminal `SCHEMA_MIXED_TRACE_VERSION` diagnostic.
3. Add only the eleven v0.2 events required by the approved Phase 2 analysis plan. Reserved event
   names remain invalid until separately specified and implemented.
4. Replace deterministic-analysis `createdAt` with `sourceObservedThrough`, derived from the maximum
   accepted `observedAt`. Any future operational publication time belongs in a separate,
   non-deterministic publication manifest.
5. Build the v0.1 local report as deterministic static TypeScript that emits one HTML file with
   inline CSS and inline SVG, no client JavaScript, and a `script-src 'none'` CSP. An interactive
   framework requires a later approved use case and ADR.
6. Keep configuration comparison and Pareto analysis in Phase 3/v0.2. They are not v0.1 release
   requirements.

## Consequences

- Producers must deliberately opt into v0.2 and may not emit new events under v0.1.
- Reader, redaction, and CLI packages move to `0.0.2`; the structural policy becomes
  `lens.redaction.v0.2`.
- A mixed-version export must be split or migrated before analysis. No implicit conversion occurs.
- Identical v0.1 inputs retain identical canonical event bytes.
- Phase 2 analysis can use explicit evidence without guessing failures, retries, route changes, or
  correction work.
- The report dependency and attack surface remain small; interactivity is deferred.

## Rejected alternatives

- Add new event types beneath the `lens.trace.v0.1` identifier.
- Silently normalize v0.1 and v0.2 into a mixed in-memory stream.
- Use the current wall clock in deterministic `analysis.json`.
- Require React/Vite before the report has an approved interactive requirement.
- Pull benchmark comparison and Pareto analysis into the first analyzer release.

## Rollback

Pin all packages and the CLI to `0.0.1`, accept only `lens.trace.v0.1`, and continue using the Phase
1 six-event fixture set. Do not relabel v0.2 data as v0.1. No source trace needs modification.
