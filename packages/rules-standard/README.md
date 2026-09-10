# `@nexus-lens/rules-standard`

Versioned, deterministic findings for the local Nexus Lens analyzer.

## Boundary

The package consumes only successful redaction results through the analyzer rule-set interface. It
does not read files, retain raw trace content, call models, make network requests, modify traces, or
apply recommendations. `@nexus-lens/analyzer-core` owns metric reduction and artifact assembly;
this package owns the semantics of `lens.rules.standard.v0.1`.

## Rules

| Rule                              | Default condition                                           | Severity | Order dependent |
| --------------------------------- | ----------------------------------------------------------- | -------- | --------------- |
| `observability.missing_outcome`   | Completed task has neither acceptance nor outcome evidence  | Info     | No              |
| `observability.unpriced_usage`    | At least one terminal request lacks its cost triplet        | Medium   | No              |
| `context.tool_schema_dominance`   | Tool schemas are at least 25% of context and 10,000 units   | Low      | Yes             |
| `workflow.model_mediated_polling` | Three same-operation polls have model requests between them | Medium   | Yes             |
| `reliability.retry_loop`          | Three retries share cause and strategy within an execution  | High     | No              |
| `reliability.fallback_thrashing`  | Two fallbacks lack acceptance, or a failed route is reused  | High     | Yes             |

Defaults are fixture thresholds, not claims that every workflow should use those limits. Supported
overrides are embedded in the analyzer configuration and therefore change its configuration digest.
Count thresholds are bounded from 2 through 100. Tool-schema share is bounded from 1% through 100%,
its denominator is capped at 1,000,000, and the unit threshold is bounded from 1 through
1,000,000,000.

## Use

```typescript
import { analyzeRedactedEvents } from '@nexus-lens/analyzer-core';
import {
  createStandardAnalyzerConfiguration,
  createStandardRuleSet,
} from '@nexus-lens/rules-standard';

const configuration = createStandardAnalyzerConfiguration();
const analysis = analyzeRedactedEvents(redactedEvents, {
  configuration,
  ruleSets: [createStandardRuleSet(configuration)],
});
```

The configuration's enabled rule IDs must exactly match the IDs exposed by the supplied rule sets.
Rule-set versions participate in analysis identity. Evidence references and findings are capped by
the analyzer configuration; internal state and retained evidence have hard ceilings and fail closed.

## Ordering and missing evidence

Order-dependent rules are suppressed when analyzer-core observes a non-monotonic sequence. Rules do
not manufacture missing evidence: an absent price is not zero, completion is not acceptance, and a
context measurement without a preceding tool catalog does not prove schema dominance.

## Compatibility and rollback

Changing rule meaning, defaults, or identity requires a rule-version bump and fixture update.
Changing the set contract requires a rule-set-version bump. To roll back Batch 9, use analyzer-core
`0.0.1` with an empty rule configuration and remove this package; no stored trace migration is
required.
