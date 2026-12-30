# Nexus Lens System Architecture

**Version:** 0.1 draft  
**Status:** Phases 1–3 (`v0.2.0` target: trace pipeline, analyzer, static report, and import-only benchmark comparison) implemented and verified locally; Phase 4 runtime adapters remain proposed
**Owner:** Nexus Lens Maintainers

## 1. Architectural objective

Build a standalone, local-first analysis pipeline that accepts traces from multiple AI-agent runtimes without becoming an execution harness, model proxy, or second Nexus control plane.

The core must remain runtime-neutral. Runtime-specific parsing lives in adapters. Deterministic metrics and findings operate only on the canonical trace contract.

## 2. Context and trust boundaries

```text
Runtime export / JSONL / adapter
              |
              v
     Input boundary (untrusted)
              |
       schema validation
              |
       configurable redaction
              |
              v
        Canonical trace stream
              |
      +-------+---------+
      |                 |
      v                 v
 metric reducer    rule engine
      |                 |
      +-------+---------+
              |
              v
       analysis artifact
              |
      +-------+---------+
      |                 |
      v                 v
 local HTML report   JSON/SARIF export
```

Trust boundaries:

1. **Input boundary:** Every source trace is untrusted. Validate structure, size, encoding, and field limits.
2. **Content boundary:** Prompt bodies, tool payloads, paths, identifiers, and environment values may be sensitive.
3. **Adapter boundary:** Adapter packages cannot change analyzer semantics or bypass redaction.
4. **Report boundary:** HTML output must escape untrusted content and make no network requests.
5. **Commercial integration boundary:** Nexus Platform integration is an explicit adapter/export path, not a hidden dependency.

## 3. Technology baseline

Use the same general engineering baseline as Project Nexus without importing its private implementation:

- Node.js 22+
- pnpm 10+
- TypeScript strict mode
- pnpm workspaces + Turborepo
- Zod for runtime validation and inferred types
- Vitest for unit, contract, and integration tests
- Static TypeScript renderer for the self-contained local report
- ESLint + Prettier

Technology choices are replaceable through ADRs. Avoid adding databases, queues, telemetry collectors, or hosted services to v0.1 unless an approved requirement cannot be met without them.

## 4. Recommended repository structure

```text
project-nexus-lens/
├── apps/
│   └── cli/
├── packages/
│   ├── trace-schema/
│   ├── trace-reader/
│   ├── redaction/
│   ├── analyzer-core/
│   ├── rules-standard/
│   ├── benchmark-core/
│   ├── report-model/
│   ├── local-report/
│   ├── adapter-sdk/
│   └── adapters/
│       └── neutral-jsonl/
├── examples/
│   ├── traces/
│   └── benchmarks/
├── docs/
│   └── adr/
├── tests/
│   ├── contract/
│   ├── integration/
│   └── fixtures/
├── AGENTS.md
├── CONTRIBUTING.md
├── GOVERNANCE.md
├── SECURITY.md
├── package.json
├── pnpm-workspace.yaml
├── turbo.json
└── README.md
```

Do not create every placeholder package on day one. The initial scaffold may combine packages until a boundary has two genuine consumers. Preserve the conceptual boundaries even if physical extraction is deferred.

## 5. Component responsibilities

### `trace-schema`

- Defines the canonical event envelope and event payload schemas.
- Owns schema-version parsing and compatibility behavior.
- Exposes explicit JSON serializers/parsers.
- Uses decimal strings or bigint internally for integer units and monetary micros.
- Contains no runtime-specific names in canonical required fields.
- Accepts explicit `lens.trace.v0.1` and `lens.trace.v0.2` contracts without reinterpreting v0.1.

### `trace-reader`

- Streams JSONL input line by line.
- Enforces file, line, record, and field-size limits.
- Produces structured diagnostics with line numbers.
- Does not mutate source files.
- Requires one supported schema version per file and fails closed on mixed v0.1/v0.2 input.

### `redaction`

- Applies deterministic structural allowlisting before analysis.
- Removes credential/content fields, then scans for residual strong secrets.
- Preserves required correlation IDs by default and can remove nullable IDs by policy.
- Defines a protected-key HMAC boundary without accepting public or literal salts.
- Emits a category/count-only summary without revealing removed values.
- Records the redaction policy version in the analysis artifact.

### `adapter-sdk`

```typescript
interface LensAdapter {
  descriptor(): AdapterDescriptor;
  canRead(source: SourceDescriptor): Promise<DetectionResult>;
  read(source: SourceDescriptor, options: AdapterReadOptions): AsyncIterable<CanonicalTraceEvent>;
}
```

Requirements:

- Adapters map only documented or user-provided runtime exports.
- Adapter output must pass the canonical validator.
- Adapters never send network traffic unless the user invokes an explicitly networked adapter.
- Adapters cannot read provider credentials from ambient environment variables without explicit configuration.

### `analyzer-core`

- Implemented in Batch 8 and extended in Batch 9 as `@nexus-lens/analyzer-core@0.0.2`.
- Accepts only successful redaction results through its normal streaming API.
- Reduces events into bounded session, execution, task, request-group, cost, result, and outcome
  state without retaining raw lines or full events.
- Computes exact counts, units, bytes, ratios, money, outcome values, completeness, and nearest-rank
  duration percentiles with deterministic arithmetic.
- Records non-monotonic sequence limitations without sorting or manufacturing order.
- Fails closed on entity/group/sample limits and rule consumption/finalization failures.
- Requires configured rule IDs to exactly match unique, versioned rule-set plugins and verifies each
  finding belongs to the plugin that emitted it.
- Separates observations from recommendations.
- Does not know how the source runtime stores data.

### `rules-standard`

- Implemented in Batch 9 as `@nexus-lens/rules-standard@0.0.1` with rule set
  `lens.rules.standard.v0.1`.
- Ships the six versioned deterministic rules defined by `ANALYSIS_ENGINE_SPEC.md`.
- Declares required evidence, ordering dependencies, safe threshold bounds, and fixture defaults.
- Uses bounded state, stable finding identities, canonical evidence/order, and exact metric values.
- Suppresses order-dependent rules when sequence order is unreliable and never invents missing data.
- Never performs model calls.
- Cannot edit traces or runtime configuration.

### `benchmark-model`

- Implemented in Phase 3 as `@nexus-lens/benchmark-model@0.0.1`.
- Owns strict `lens.benchmark.suite.v0.1`, `lens.benchmark.run-set.v0.1`, and
  `lens.benchmark.comparison.v0.1` JSON contracts, exact codecs, path-safety validators, resource
  ceilings, and deterministic SHA-256 identity helpers.
- Contains no filesystem, aggregation, Pareto, HTML, or CLI behavior.

### `benchmark-core`

- Implemented in Phase 3 as `@nexus-lens/benchmark-core@0.0.1` (`comparatorVersion: 0.2.0`).
- Streams matched `lens.analysis.v0.1` artifacts without retaining full analyses in memory.
- Enforces complete matrix coverage, analysis/trace/redaction/rule-set compatibility, currency
  isolation, exact `bigint`/rational/decimal aggregates, descriptive uncertainty (with inferential
  confidence intervals explicitly unavailable), hard eligibility guardrails, and exact Pareto
  dominance (`selectionPolicy: non_dominated_set_only`, `autoApplied: false`).
- Performs no agent execution, runner invocation, filesystem access, or network calls.

### `report-model`

- Implemented in Batch 7 as `@nexus-lens/report-model@0.0.1`.
- Defines strict `lens.analysis.v0.1` and `lens.config.analysis.v0.1` JSON contracts.
- Owns exact metric codecs, completeness, findings, limitations, canonical ordering, and
  deterministic SHA-256 identity helpers.
- Keeps evidence references stable across the analyzer, CLI, and local report.
- Contains no trace reduction, rule evaluation, React, HTML rendering, or CLI behavior.

### `local-report`

- Implemented in Batch 11 as `@nexus-lens/local-report@0.0.1` with renderer version `0.1.0`.
- Strictly validates and canonically reserializes `lens.analysis.v0.1` before rendering.
- Builds one self-contained HTML file.
- Uses a deterministic static TypeScript renderer with inline CSS and inline SVG.
- Contains no client JavaScript; its CSP includes `script-src 'none'`.
- Performs no external fetches.
- Escapes all untrusted content.
- Shows source scope, schema/rule versions, and limitations.
- Preserves exact integer, monetary, ratio, and exact-decimal semantics in display.
- Enforces a 128 MiB UTF-8 output ceiling before publication.
- Does not display raw prompt/tool content by default.

### `cli`

Implemented commands through Phase 3 (`@nexus-lens/cli@0.0.5`):

```text
nexus-lens validate <trace>
nexus-lens redact <trace> --out <path>
nexus-lens analyze <trace> --out <analysis.json> [--config <config.json>]
nexus-lens report <analysis.json> --out <report.html>
nexus-lens benchmark validate <suite.json>
nexus-lens benchmark compare <suite.json> --runs <run-set.json> --out <comparison.json>
nexus-lens benchmark report <comparison.json> --out <report.html>
```

`analyze` composes the trace reader, mandatory redaction, bounded analyzer core, optional standard
rules, report-model serializer, and atomic output publisher. It consumes each successfully redacted
internal event without persisting or reparsing an intermediate trace. With no explicit configuration,
it uses the complete standard rule configuration. An explicit configuration is bounded to 1 MiB,
strictly validated, and never discovered from ambient state.

`report` accepts only strict `lens.analysis.v0.1` JSON, renders it without network access, and uses
the same protected, owner-only atomic publication boundary as other artifact-producing commands.
Its input is capped at 64 MiB. Later phases may add `benchmark` and `doctor`; they are not accepted
by the Batch 11 CLI.

CLI requirements:

- Non-zero exit codes for validation, security, or generation failures.
- `--json` diagnostics for automation.
- No analytics or update checks by default.
- Never overwrite input or an existing output unless `--force` is passed.
- Reject source/output identity through lexical, real-path, and device/inode checks.
- For `analyze`, reject configuration/output identity through the same checks.
- For `report`, reject analysis/output identity through the same checks.
- Publish redacted or analysis output only after an exclusive owner-only sibling temporary file is
  flushed and closed.
- Publish report output through the same protocol only after complete in-memory rendering succeeds.

## 6. Data flow

### Import and analysis

1. Resolve explicit input path.
2. Detect or require adapter ID.
3. Read source incrementally.
4. Normalize to canonical events.
5. Validate every event.
6. Redact before persistence or analysis.
7. Require one schema minor version per file and preserve source sequence with documented handling
   for late or non-monotonic events.
8. Reduce events into derived entities.
9. Calculate metrics.
10. Run configured rules.
11. Serialize and atomically publish a stable analysis artifact.
12. Optionally generate local HTML.

### Idempotency

- Every canonical event has a stable `eventId`.
- Duplicate event IDs are ignored with a diagnostic unless payloads conflict.
- Conflicting duplicates fail analysis by default.
- Analysis ID is derived from the trace bundle digest, configuration digest, analyzer version, and rule-set version.
- Re-running the same inputs and versions produces byte-stable JSON. Deterministic analysis uses
  `sourceObservedThrough`, derived from accepted input, rather than a wall-clock creation time.

## 7. Storage strategy

### v0.1

- Source trace: operator-owned file.
- Normalized trace: optional JSONL.
- Analysis: JSON.
- Report: self-contained HTML.
- No daemon, hosted database, or background collector.

### Later option

A local SQLite index may support repeated analysis and large trace sets. It must remain optional and derived. The source trace and canonical export remain portable; SQLite is never the only copy.

## 8. Extension model

Extensions may add:

- Runtime adapters.
- Pricing catalogs.
- Rule packages.
- Benchmark graders.
- Report sections.

They may not:

- Override canonical validation.
- Disable mandatory redaction silently.
- access secrets through undeclared mechanisms.
- mutate runtime settings during analysis.
- introduce hosted calls without explicit user action.

Each extension has a descriptor containing ID, version, supported schema range, capabilities, network requirement, data-access declaration, and license.

## 9. Failure behavior

- Invalid input: reject with line/field diagnostics.
- Missing outcome records: calculate operational metrics but label outcome economics unavailable.
- Missing pricing: preserve usage units and mark monetary metrics unavailable.
- Partial trace: report incompleteness; do not infer completion.
- Unknown event: reject; namespaced `extensions` are the only forward-extension surface.
- Report rendering error: keep valid analysis JSON and return non-zero status.
- Redaction failure: fail closed; do not continue with raw content.

## 10. Performance targets for v0.1

Targets are engineering budgets, not public service commitments:

- Stream a 1 GB JSONL trace without loading the entire file into memory.
- Keep peak memory under 512 MB for the standard large-fixture test.
- Produce deterministic JSON for identical fixtures.
- Generate a report for 100,000 events within the local integration-test budget selected by maintainers.

Exact wall-clock targets must be established on a documented reference machine before release.

## 11. Architectural non-goals

- No context graph in v0.1.
- No thousand-tool registry.
- No autonomous skill rewriting.
- No agent chat interface.
- No customer dashboard.
- No multi-tenant SaaS.
- No automated production remediation.
