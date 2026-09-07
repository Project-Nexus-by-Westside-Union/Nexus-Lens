# Nexus Lens Trace Schema Specification

**Schema IDs:** `lens.trace.v0.1`, `lens.trace.v0.2`
**Package version:** `0.0.2`
**Status:** Pre-stable dual-version contract; Batch 6 implemented
**Compatibility:** Pre-stable; breaking changes allowed until v1.0 with migration notes

## 1. Purpose

The trace contract provides a runtime-neutral record of agent work suitable for local observability, efficiency analysis, reproducible benchmarking, and export to other systems.

The contract records operational facts and declared outcomes. It does not require prompts, hidden reasoning, credentials, or full tool payloads.

## 2. Event envelope

Every JSONL line is one event:

```json
{
  "schemaVersion": "lens.trace.v0.1",
  "eventId": "evt_01J...",
  "traceId": "trc_01J...",
  "sessionId": "ses_01J...",
  "taskId": "tsk_01J...",
  "executionId": "exe_01J...",
  "parentExecutionId": null,
  "sequence": "42",
  "occurredAt": "2026-09-01T16:25:31.421Z",
  "observedAt": "2026-09-01T16:25:31.590Z",
  "source": {
    "adapterId": "neutral-jsonl",
    "adapterVersion": "0.1.0",
    "runtimeId": "example-runtime",
    "runtimeVersion": "1.2.3"
  },
  "eventType": "request.completed",
  "dataClassification": "internal",
  "payload": {}
}
```

### Required envelope fields

| Field                | Type           | Rule                                                                       |
| -------------------- | -------------- | -------------------------------------------------------------------------- |
| `schemaVersion`      | string         | Exact supported schema ID required.                                        |
| `eventId`            | string         | Globally unique within the trace bundle.                                   |
| `traceId`            | string         | Groups related work across sessions/executions.                            |
| `sessionId`          | string         | Groups one interactive or managed-agent session.                           |
| `taskId`             | string or null | Stable unit of requested work when known.                                  |
| `executionId`        | string or null | One runtime attempt.                                                       |
| `parentExecutionId`  | string or null | Parent attempt when the runtime declares one.                              |
| `sequence`           | decimal string | Non-negative monotonic source sequence; string avoids JSON precision loss. |
| `occurredAt`         | ISO 8601 UTC   | Source event time.                                                         |
| `observedAt`         | ISO 8601 UTC   | Adapter observation time.                                                  |
| `source`             | object         | Adapter/runtime provenance.                                                |
| `eventType`          | string         | Exact standard event supported by the selected schema.                     |
| `dataClassification` | enum           | `public`, `internal`, `confidential`, `restricted`.                        |
| `payload`            | object         | Event-specific validated content.                                          |

Optional extension fields must be placed under `extensions` and use a reverse-domain or project namespace.

## 3. Standard event types

`lens.trace.v0.1` recognizes exactly these six events:

1. `session.started`
2. `request.completed`
3. `tool.call_completed`
4. `execution.completed`
5. `result.accepted`
6. `outcome.recorded`

`lens.trace.v0.2` inherits those six unchanged payload contracts and recognizes eleven additional
events:

1. `task.completed`
2. `task.failed`
3. `request.failed`
4. `execution.failed`
5. `context.measured`
6. `tool.catalog_loaded`
7. `retry.started`
8. `route.selected`
9. `fallback.started`
10. `fallback.completed`
11. `result.corrected`

All other names below are reserved and rejected until their payload contracts, fixtures, migration
notes, and consuming behavior are implemented. Namespaced event types are not an escape hatch;
forward-compatible data belongs under the envelope's namespaced `extensions` object.

### Lifecycle

- `trace.started`
- `trace.completed`
- `session.started`
- `session.completed`
- `task.created`
- `task.completed`
- `task.failed`
- `execution.started`
- `execution.completed`
- `execution.failed`
- `execution.cancelled`

### Model requests

- `request.started`
- `request.completed`
- `request.failed`
- `cache.observed`
- `context.measured`

### Tools and subagents

- `tool.catalog_loaded`
- `tool.call_started`
- `tool.call_completed`
- `tool.call_failed`
- `subagent.started`
- `subagent.completed`
- `subagent.failed`

### Routing and resilience

- `route.selected`
- `fallback.started`
- `fallback.completed`
- `retry.started`
- `approval.requested`
- `approval.resolved`

### Quality and outcomes

- `result.produced`
- `result.accepted`
- `result.corrected`
- `result.rejected`
- `outcome.recorded`

### Supported payload contracts

All supported payloads are strict objects. Unknown canonical payload fields are rejected rather
than silently retained.

| Event                 | Required payload fields                                                                                                                                                                                             |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `session.started`     | `sessionClass`: `interactive`, `managed`, `scheduled`, or `batch`                                                                                                                                                   |
| `request.completed`   | `provider`, `model`, `requestClass`, `inputUnits`, `outputUnits`, `cachedInputUnits`, `reasoningUnits`, `durationMs`, `finishReason`; optional cost triplet described below                                         |
| `tool.call_completed` | `toolId`, `callId`, `operation`, `durationMs`, `requestBytes`, `responseBytes`, `success`, `contentStored`; `resultRows` and `contentDigest` are optional                                                           |
| `execution.completed` | `status` equal to `completed`, and `durationMs`                                                                                                                                                                     |
| `result.accepted`     | `resultId`, `acceptedBy` (`human`, `customer`, `operator`, or `policy`), and `correctionRequired`                                                                                                                   |
| `outcome.recorded`    | `outcomeType`, `status`, exact-decimal `value`, `unit`, `qualityScore`, `qualityScale` equal to `0_to_1`, `evidenceRefs`, and `grader` containing `type` (`human`, `automated`, or `hybrid`) plus bounded `version` |

The v0.2-only contracts are:

| Event                 | Required payload fields                                                                                                             |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `task.completed`      | `durationMs`                                                                                                                        |
| `task.failed`         | `durationMs`, `causeCode`, `timeout`                                                                                                |
| `request.failed`      | `provider`, `model`, `requestClass`, `durationMs`, `causeCode`, `timeout`; optional all-or-none cost triplet                        |
| `execution.failed`    | `durationMs`, `causeCode`, `timeout`                                                                                                |
| `context.measured`    | `totalUnits`, `systemUnits`, `historyUnits`, `toolSchemaUnits`, `toolResultUnits`, `measurementMethod`                              |
| `tool.catalog_loaded` | `toolCount`, `schemaUnits`, `measurementMethod`                                                                                     |
| `retry.started`       | positive `retryNumber`, `causeCode`, `strategyId`, `priorEventId`, `accumulatedCostIncluded`                                        |
| `route.selected`      | `runtimeId`, `modelId`, `infrastructure`, non-empty unique `reasonCodes`, `policyVersion`, `routerVersion`                          |
| `fallback.started`    | positive `fallbackNumber`, distinct `fromRouteEventId`/`toRouteEventId`, `causeCode`, `priorExecutionId`, `accumulatedCostIncluded` |
| `fallback.completed`  | positive `fallbackNumber`, distinct `fromRouteEventId`/`toRouteEventId`, `status` (`succeeded` or `failed`)                         |
| `result.corrected`    | `resultId`, `correctionClass`, `correctorType`, `correctionDurationMs`, `acceptedAfterCorrection`, unique bounded `qualityLabels`   |

Initial boundary limits are centralized in `packages/trace-schema/src/limits.ts`:

| Value class                     |           Limit |
| ------------------------------- | --------------: |
| IDs and enum-like names         | 128 UTF-8 bytes |
| Versions and reason strings     | 256 UTF-8 bytes |
| Numeric strings                 | 128 UTF-8 bytes |
| Extension keys                  | 128 UTF-8 bytes |
| Individual extension strings    |    64 KiB UTF-8 |
| Extension nesting               |       32 levels |
| Traversed extension items       |           4,096 |
| Evidence references per outcome |             256 |
| Reason codes or quality labels  |              64 |

Operational identifiers use a conservative machine-safe character set and reject markup. Adapter
versions require SemVer. External `runtimeVersion` values are bounded strings and deliberately do
not require SemVer.

## 4. Usage and monetary representation

Never use binary floating-point values for money or large unit counts.

```json
{
  "eventType": "request.completed",
  "payload": {
    "provider": "provider-a",
    "model": "model-family-version",
    "requestClass": "primary",
    "inputUnits": "25430",
    "outputUnits": "1920",
    "cachedInputUnits": "19000",
    "reasoningUnits": "0",
    "durationMs": "8421",
    "estimatedCostMicros": "18340",
    "currency": "USD",
    "pricingVersion": "provider-a-2026-08-01",
    "finishReason": "complete"
  }
}
```

Rules:

- Counts and durations are non-negative decimal strings at the JSON boundary.
- `estimatedCostMicros` is provider/internal cost, not customer credits.
- `currency` is an ISO 4217 code when monetary cost is present.
- `pricingVersion` is required when estimated cost is present.
- Missing pricing remains missing; do not replace it with zero.
- Provider-native token categories may appear under a namespaced extension.
- `currency` and `pricingVersion` are both required when `estimatedCostMicros` exists and are both
  omitted when provider cost is unavailable.
- Explicit `"estimatedCostMicros": "0"` is valid and remains distinct from an unavailable cost.

## 5. Context and tool-catalog events

```json
{
  "eventType": "context.measured",
  "payload": {
    "totalUnits": "68420",
    "systemUnits": "9200",
    "historyUnits": "18100",
    "toolSchemaUnits": "37400",
    "toolResultUnits": "3720",
    "measurementMethod": "provider_reported"
  }
}
```

The five classified context categories may sum to less than `totalUnits` when a provider has
additional categories, but they may not exceed it. `measurementMethod` is one of
`provider_reported`, `runtime_reported`, or `adapter_estimated`. `tool.catalog_loaded` records only
`toolCount`, `schemaUnits`, and that measurement method. `cache.observed` remains reserved and is
not accepted by either supported schema.

## 6. Tool events

```json
{
  "eventType": "tool.call_completed",
  "payload": {
    "toolId": "database.query",
    "callId": "call_01J...",
    "operation": "read",
    "durationMs": "730",
    "requestBytes": "280",
    "responseBytes": "24140",
    "resultRows": "50",
    "success": true,
    "contentStored": false,
    "contentDigest": "sha256:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
  }
}
```

The default trace stores metadata, sizes, digests, status, and timing—not full arguments/results. Secret-bearing environment variables and authorization headers are prohibited.
`contentDigest`, when present, is either `sha256:` or `hmac-sha256:` followed by exactly 64 lowercase
hexadecimal characters. It remains subject to the confidentiality restrictions described above.

## 7. Route, fallback, retry, and approval events

`route.selected` should record configuration IDs and reason codes, not hidden chain-of-thought:

```json
{
  "eventType": "route.selected",
  "payload": {
    "runtimeId": "runtime-a",
    "modelId": "model-b",
    "infrastructure": "local",
    "reasonCodes": ["privacy_fit", "benchmark_preferred"],
    "policyVersion": "policy-17",
    "routerVersion": "router-0.4"
  }
}
```

`retry.started` identifies the prior event, positive retry ordinal, categorical cause and strategy,
and whether accumulated cost is included. A fallback is a paired start/completion record that uses
positive matching ordinals and route-event references. The schema requires the from/to route IDs to
differ. Reference existence and pair integrity are analyzer completeness checks because a streamed
file may be partial.

Approval event names remain reserved and are not accepted in v0.2.

## 8. Results, corrections, and outcomes

### Result status

```json
{
  "eventType": "result.corrected",
  "payload": {
    "resultId": "res_01J...",
    "correctionClass": "material",
    "correctorType": "human",
    "correctionDurationMs": "420000",
    "acceptedAfterCorrection": true,
    "qualityLabels": ["missing_evidence"]
  }
}
```

No corrected text is required. The event captures that correction occurred and how it affected acceptance.

### Outcome record

```json
{
  "eventType": "outcome.recorded",
  "payload": {
    "outcomeType": "review_completed",
    "status": "achieved",
    "value": "1",
    "unit": "review",
    "qualityScore": "0.91",
    "qualityScale": "0_to_1",
    "evidenceRefs": ["evt_01J..."],
    "grader": {
      "type": "human",
      "version": "rubric-3"
    }
  }
}
```

Outcome rules:

- `status`: `achieved`, `partially_achieved`, `not_achieved`, or `unknown`.
- Outcome meaning must be declared by the benchmark/workload, not inferred from event names.
- Monetary business outcomes are optional exact decimals whose meaning is declared by `unit`; they
  require evidence references and must not be conflated with provider cost micros.
- Modeled or estimated values must be labeled as estimates.
- An accepted output and a business outcome are distinct.

## 9. Completeness and confidence

Every analysis derives a completeness profile:

- Lifecycle completeness.
- Usage completeness.
- Pricing completeness.
- Tool-event completeness.
- Outcome completeness.
- Quality-label completeness.

Findings that depend on missing categories must be suppressed or marked unsupported; they may not assume missing values are zero.

## 10. Ordering and late events

- `sequence` establishes source order when available.
- `occurredAt` is not sufficient for strict ordering across clocks.
- Duplicate event IDs with identical canonical payloads are deduplicated.
- Duplicate IDs with conflicting payloads are fatal by default.
- Late events may be included in a new analysis revision.
- No completed outcome is inferred merely because no further events exist.

## 11. Content and privacy prohibitions

Canonical required fields must never include:

- API keys, passwords, tokens, cookies, or authorization headers.
- Hidden reasoning or chain-of-thought.
- Full environment dumps.
- Unredacted customer personal data by default.
- Raw files or binary tool responses.

Optional content capture, if ever implemented, must be opt-in, encrypted at rest where persisted, redacted before reporting, and clearly separated from the core schema.

## 12. Compatibility policy

Before v1.0:

- Every release publishes migration notes.
- Fixtures cover every supported event type.
- Adapters declare exact supported schema ranges.
- A single JSONL file contains exactly one supported schema ID. The reader fails closed with
  `SCHEMA_MIXED_TRACE_VERSION` when v0.1 and v0.2 are mixed.
- v0.1 semantics remain unchanged; v0.2-only events are never emitted under the v0.1 identifier.

At v1.0:

- Major version changes may break compatibility.
- Minor versions add backward-compatible optional fields/event types.
- Patch versions correct validation without changing semantics.
- Unknown namespaced extension data may be preserved subject to redaction and resource limits;
  unknown canonical fields and event types remain invalid.

See [`lens.trace.v0.2` migration notes](migrations/lens.trace.v0.2.md) and
[`ADR-0004`](adr/ADR-0004-phase2-contract-evolution-and-static-report.md).
