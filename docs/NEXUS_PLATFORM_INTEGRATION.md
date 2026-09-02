# Nexus Lens Integration with Project Nexus Platform

**Status:** Boundary specification  
**Repositories:** Separate public Nexus Lens repository and private/commercial Nexus Platform repository

## 1. Strategic relationship

Nexus Lens is a standalone open-source observability and efficiency analyzer. Nexus Platform is a neutral agent control plane that owns tenant identity, task state, policy, permissions, memory, audit, usage, runtime/model routing, connectors, and customer-facing response coordination.

Lens may analyze Nexus Platform events. It does not replace the Nexus Usage Ledger, Audit Ledger, policy engine, runtime router, or dashboard.

## 2. Source contract mapping

The current Nexus Platform contracts already contain useful source fields:

| Nexus Platform concept         | Lens concept                                                                  |
| ------------------------------ | ----------------------------------------------------------------------------- |
| `tenantId`                     | Hashed or omitted analysis scope identifier; never public by default          |
| `taskId`                       | `taskId`                                                                      |
| `executionId`                  | `executionId`                                                                 |
| Audit `correlationId`          | `traceId` or extension correlation reference                                  |
| Runtime usage event            | `request.completed` usage fields                                              |
| Runtime health                 | Configuration/runtime reliability context                                     |
| Task/execution audit events    | Lifecycle events                                                              |
| Tool requested/executed/failed | Tool call events                                                              |
| Approval events                | Approval events                                                               |
| Usage `estimatedCostMicros`    | Provider/internal cost micros                                                 |
| Usage `pricingVersion`         | Lens pricing version                                                          |
| Nexus customer credits         | **Not** provider cost; omit from public trace core or use a private extension |

## 3. Required distinction: internal cost vs customer credits

Nexus Platform explicitly separates:

- Internal provider usage/cost for reconciliation and margin analysis.
- Customer-facing Nexus AI Credits.

Nexus Lens analyzes provider/internal cost and operational efficiency. It must never infer or display customer Nexus Credit balances from provider cost. A private Nexus report may join these layers under Nexus policy, but the public schema keeps them semantically distinct.

## 4. Integration adapter

Recommended private package:

```text
@nexus/lens-export-adapter
```

Responsibilities:

- Read approved Nexus audit, task, runtime, tool, and usage events.
- Map them to the public Lens trace schema.
- Hash tenant/user identifiers using tenant-scoped salts.
- Remove customer content and private policy details.
- Preserve event and pricing versions.
- Attach Nexus-specific fields only under a namespaced extension.
- Produce a trace-bundle manifest and digest.

The package belongs in the private Nexus Platform repository unless maintainers decide the source contracts are public.

## 5. Data flow

```text
Nexus task/audit/usage events
        |
private Lens export adapter
        |
redacted public trace contract
        |
Nexus Lens analyzer
        |
analysis JSON + findings
        |
human review
        |
optional import into Nexus admin console
```

No automatic production routing change occurs in the open-source step.

## 6. Proprietary outcome intelligence boundary

The commercial platform may combine consented, de-identified evidence across deployments to improve routing intelligence. The open-source project provides the neutral observation format and deterministic local analysis.

Customer-derived aggregation requires:

- Explicit contractual authority/consent.
- De-identification and minimum cohort policy.
- Tenant isolation.
- Data-retention and deletion controls.
- Clear separation of raw customer records from aggregate benchmarks.
- No use of customer memory or content merely because telemetry exists.

## 7. Importing recommendations into Nexus

A future recommendation export may include:

- Workload/task class.
- Current configuration ID.
- Candidate configuration ID.
- Expected cost/latency/reliability/quality change.
- Evidence window and sample size.
- Policy constraints.
- Analyzer/rule versions.
- Confidence and expiry.

Nexus Platform must re-evaluate tenant policy, runtime health, pricing freshness, and human approval before applying it.

## 8. Dashboard boundary

Nexus customer dashboard continues to show business work and customer-facing Nexus AI Credits, not raw provider tokens or internal provider pricing.

Lens findings belong initially in the Westside Union super-admin/engineering view. A customer-facing efficiency view may later translate findings into plain language and business outcomes without exposing sensitive platform economics.

## 9. What must not cross repositories

- Customer data, prompts, memories, or credentials.
- Private routing algorithms.
- Tenant-specific policies.
- Stripe/billing secrets.
- Proprietary aggregate outcome datasets.
- Private runtime configuration.

Only public contracts, synthetic fixtures, reusable generic adapters, and approved documentation should enter the public repository.

## 10. Initial integration acceptance test

Using fictional Nexus data:

1. Create one task with two executions: primary failure and successful fallback.
2. Record request usage with exact micro-cost and pricing versions.
3. Record one tool call, one approval, one accepted result, and one achieved outcome.
4. Export through the private adapter.
5. Validate with Nexus Lens.
6. Verify cost includes the failed attempt and fallback.
7. Verify no tenant/customer content appears.
8. Generate a local report with evidence-linked findings.
