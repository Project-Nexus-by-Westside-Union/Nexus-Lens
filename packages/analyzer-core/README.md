# `@nexus-lens/analyzer-core`

Bounded, deterministic streaming reduction for Nexus Lens traces.

## Boundary

The public consume method accepts `RedactionSuccess`, not a raw `TraceEvent`. Callers must validate
and redact each event before analysis. The package retains aggregates and bounded identifiers only;
it does not retain raw JSON lines, prompt/completion content, tool arguments, or tool results.

Batch 9 adds a rule-set plugin boundary. Configured rule IDs must exactly match the rule IDs exposed
by the supplied rule sets. Rule sets receive the same successful redaction results as the analyzer,
and their findings/evidence are checked against configured output limits. Standard deterministic
rules remain a separate package.

## Metric semantics

- Durations use exact nearest-rank p50 and p95 over terminal request, execution, and task events.
- Request workload groups use runtime, provider, model, and `requestClass`. The trace contract does
  not yet declare a separate task-type field.
- Usage covers completed requests because failed-request events do not contain unit counts.
- Observed provider costs are summed separately by currency and retain every pricing version.
- Per-completed-task and per-accepted-result cost require every terminal request to be priced in one
  currency and a positive denominator.
- Cost per outcome unit additionally requires exactly one comparable outcome type/unit group and a
  positive observed outcome value.
- Explicit zero values remain available zeroes. Missing evidence is emitted as `unavailable` with a
  stable reason code.
- Acceptance and correction rates use the union of observed accepted/corrected result IDs as the
  known-result denominator.
- Retry rate is retry starts per terminal request. Fallback rate is fallback starts per terminal
  execution. Timeout-failure rate is timeout-marked failures per observed failure event.

## Ordering and limits

Commutative reducers do not reorder the input. A non-monotonic sequence creates a completeness
limitation so later order-dependent rules can remain suppressed. Events, entity maps, request and
outcome groups, cost groups, and percentile samples are bounded. Exceeding a limit throws an
`AnalyzerError`; data is never silently dropped.

The returned artifact is normalized through the strict `lens.analysis.v0.1` serializer/parser and
contains deterministic trace, configuration, and analysis identities.
