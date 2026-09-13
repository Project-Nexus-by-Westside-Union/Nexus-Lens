# Nexus Lens Report Model Specification

- **Document version:** 0.1.0
- **Package:** `@nexus-lens/report-model@0.0.1`
- **Artifact schema:** `lens.analysis.v0.1`
- **Configuration schema:** `lens.config.analysis.v0.1`
- **Status:** Batch 7 contract implemented and consumed by analyzer core, CLI, and Batch 11 local report

## 1. Purpose and boundary

The report model is the shared, runtime-neutral boundary between analysis producers and artifact
consumers. It owns strict schemas, exact numeric representations, explicit parsers/serializers,
canonical ordering, completeness metadata, finding/limitation structures, and deterministic
identity helpers.

The real consumers are:

1. `analyzer-core`, implemented in Batch 8, as the producer of `LensAnalysis`.
2. The local report renderer, implemented in Batch 11, as a strict consumer of `lens.analysis.v0.1`.
3. The CLI, implemented in Batch 10, as the canonical analysis serializer and safe artifact
   publication boundary.

The report-model package does
not read traces, calculate metrics, execute rules, render HTML, call models, or make network calls.

## 2. Top-level analysis artifact

```typescript
interface LensAnalysisJson {
  schemaVersion: 'lens.analysis.v0.1';
  analysisId: string;
  analyzerVersion: string;
  ruleSetVersions: string[];
  traceDigest: string;
  configurationDigest: string;
  sourceObservedThrough: string;
  scope: AnalysisScopeJson;
  completeness: CompletenessProfileJson;
  metrics: MetricCollectionJson;
  findings: FindingJson[];
  limitations: LimitationJson[];
}
```

All canonical objects are strict. Unknown fields fail validation. The JSON artifact contains no
wall-clock generation time, absolute path, machine name, user name, random identifier, or temporary
filename.

`analysisId`, `traceDigest`, and `configurationDigest` use lowercase `sha256:` plus 64 hexadecimal
characters. Parsing rejects an `analysisId` that does not match the embedded identity inputs.

## 3. Scope

```typescript
interface AnalysisScopeJson {
  inputKind: 'canonical_jsonl';
  traceSchemaVersion: 'lens.trace.v0.1' | 'lens.trace.v0.2';
  redactionPolicyVersion: string;
  eventCount: string;
  sourceObservedFrom: string;
}
```

- `eventCount` is a canonical positive decimal integer string.
- `sourceObservedFrom` is the minimum accepted event `observedAt`.
- Top-level `sourceObservedThrough` is the maximum accepted event `observedAt`.
- Start cannot be later than observed-through.
- The initial artifact represents one homogeneous canonical JSONL stream. Mixed trace schema
  versions already fail at the reader boundary.
- Empty input cannot produce an analysis artifact because it has no input-derived observation
  interval.

## 4. Completeness profile

Every artifact carries these six dimensions in this exact order:

1. `lifecycle`
2. `usage`
3. `pricing`
4. `outcomes`
5. `quality`
6. `routing`

Each dimension records `observed`, `eligible`, stable `reasonCodes`, and one state:

- `complete`: eligible is positive, observed equals eligible, and no reason code exists.
- `partial`: observed is positive but lower than eligible, with at least one reason code.
- `unavailable`: observed is zero, with at least one reason code. Eligible may be zero when the
  trace contains no applicable population.

Observed counts cannot exceed eligible counts. Reason codes are machine-safe, sorted, and unique.
This prevents the report from treating absent pricing, outcome, quality, or routing evidence as a
numeric zero.

## 5. Exact metric values

```typescript
type MetricValueJson =
  | { kind: 'count' | 'units' | 'bytes' | 'duration_ms'; value: string }
  | {
      kind: 'money_micros';
      value: string;
      currency: string;
      pricingVersions: string[];
    }
  | { kind: 'ratio'; numerator: string; denominator: string }
  | { kind: 'exact_decimal'; significand: string; scale: string; unit: string }
  | { kind: 'unavailable'; reasonCode: string };
```

- Counts, units, bytes, durations, monetary micros, ratio parts, and decimal scale are canonical
  decimal strings in JSON and `bigint` internally.
- Scalar and money values are non-negative.
- Ratio numerators are non-negative and denominators are positive. Ratios are not rounded in the
  artifact.
- An exact decimal stores a canonical signed significand, a scale from 0 through 128, and a
  machine-safe unit. Stored precision is preserved; display rounding belongs to the renderer.
- Currency uses a three-letter uppercase ISO 4217 code.
- Money keeps at least one sorted, unique pricing-version reference. Cross-currency totals are not
  representable as one `money_micros` value.
- `unavailable` always includes a stable reason code and remains distinct from explicit zero.

Metrics are stored as `{ metricId, labels, value }`. Labels are sorted by unique label name. The
collection is sorted and unique by `metricId` plus its complete label set. The hard artifact ceiling
is 100,000 metric entries.

## 6. Findings, impact, and limitations

Every finding carries a stable finding/rule identity, rule version, severity, bounded human text,
one or more unique evidence event IDs, observed value, optional threshold, confidence,
recommendation, optional guardrail, limitation references, and `autoApplied: false`.

Findings are ordered by severity (`high`, `medium`, `low`, `info`), rule ID, then finding ID. A
finding may cite at most 256 evidence events. It may never contain or auto-apply a runtime change.

Impact is explicit:

- `not_estimated` supplies a stable reason code.
- `estimated` supplies observed/modeled basis, an exact available metric value, baseline and
  alternative configuration IDs, eligible population, a quality/reliability guardrail, and stated
  limitations.

The v0.1 analyzer must use `not_estimated` whenever no defensible counterfactual exists.
Configuration comparison and Pareto ranking remain Phase 3 work.

Top-level limitations have a stable ID/code, severity, scope, bounded message, and sorted target
IDs. Finding limitation references must resolve. Metric, finding, and completeness targets must
exist in the artifact. An analysis-scoped limitation has no target IDs.

## 7. Analyzer configuration contract

`lens.config.analysis.v0.1` contains:

- Redaction policy version.
- Sorted unique enabled rule IDs.
- Sorted unique rule parameters keyed by rule ID and parameter ID.
- Exact numeric, boolean, or machine-safe identifier parameter values.
- Positive hard limits for metrics, findings, limitations, and evidence references.

Parameters may target only enabled rules. Configured limits cannot exceed the package's hard
artifact ceilings. Empty rule configuration is valid so Batch 8 can produce metrics before Batch 9
implements rules. The configuration contract does not execute rules and does not represent a
configuration comparison.

## 8. Deterministic serialization and identity

Explicit serializers own field order and canonical collection sorting. They do not rely on caller
object insertion order or locale-dependent comparison.

Identity inputs are:

```text
traceDigest
+ configurationDigest
+ analyzerVersion
+ sorted unique ruleSetVersions
-> analysisId
```

- `traceDigest` is SHA-256 over each redacted canonical event JSON followed by one LF, in accepted
  input order.
- `configurationDigest` is SHA-256 over canonical `lens.config.analysis.v0.1` JSON.
- `analysisId` is SHA-256 over the versioned identity document containing those values.

`TraceDigestAccumulator` accepts canonical internal `TraceEvent` values and serializes them through
the trace-schema codec. It cannot prove that a caller redacted an event first; Batch 8 must preserve
the mandatory redaction boundary before invoking it.

## 9. Privacy and security

The artifact contains approved operational identifiers, aggregates, evidence IDs, and bounded
generated explanations, so it remains potentially sensitive local data. It contains no raw prompt,
completion, hidden reasoning, credential, tool argument, tool result, file path, or customer trace
content by design.

Strict parsing, bounded arrays/text/numbers, semantic reference checks, exact arithmetic, and
configuration ceilings reduce ambiguity and resource abuse. Artifact publication permissions and
atomic file replacement are CLI responsibilities, implemented for analysis in Batch 10.

## 10. Compatibility and versioning

`lens.analysis.v0.1` and `lens.config.analysis.v0.1` are initial pre-stable contracts. Consumers
must pin the package and explicitly declare accepted schema IDs. Breaking field, semantic, ordering,
metric, or identity changes require a new schema identifier, fixtures, tests, and migration note.

This package accepts analysis artifacts that describe either homogeneous `lens.trace.v0.1` or
`lens.trace.v0.2` input. It does not change either trace schema.

## 11. Package non-goals and delivery boundaries

- No trace reduction or derived metric calculation.
- No rule evaluation or threshold behavior.
- No CLI command implementation inside this package. The Batch 10 CLI consumes its serializer;
  the Batch 11 CLI and local renderer consume its strict parser and canonical serializer.
- No HTML rendering inside this package; `@nexus-lens/local-report` owns that boundary.
- No runtime adapter, model call, network access, telemetry, hosted service, or automatic action.
