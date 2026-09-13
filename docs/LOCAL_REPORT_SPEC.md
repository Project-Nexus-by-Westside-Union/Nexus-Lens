# Nexus Lens Local Report Specification

- **Package:** `@nexus-lens/local-report@0.0.1`
- **Renderer version:** `0.1.0`
- **Input contract:** `lens.analysis.v0.1`
- **Status:** Phase 2 Batch 11 implemented; private workspace package

## 1. Purpose and boundary

The local report is a deterministic, read-only artifact viewer for one strictly validated Nexus
Lens analysis. It turns exact metrics, evidence completeness, findings, and limitations into one
portable UTF-8 HTML file that opens without a server or network connection.

It is not a dashboard, trace explorer, hosted service, configuration editor, or remediation tool.
It does not read source traces, execute agents, call models, change routes, or apply recommendations.

## 2. Required report sections

Every report contains these semantic sections:

1. Summary cards for event scope, completed tasks, accepted results, and findings.
2. Scope and provenance, including schema, analyzer, renderer, rule-set, redaction, digest, and
   source-observation information.
3. Evidence completeness for lifecycle, usage, pricing, outcomes, quality, and routing.
4. Outcome and acceptance metrics.
5. Cost and usage metrics.
6. Reliability and latency metrics.
7. Findings, recommendations, evidence event references, guardrails, impact status, and an explicit
   review-only statement.
8. Top-level limitations and their declared targets.
9. Privacy and interpretation statement.
10. Complete canonical metric inventory.

An absent metric population is stated plainly. A metric with `kind: unavailable` is displayed as
“Unavailable” plus its stable reason code; it is never displayed as zero.

## 3. Exact display rules

- Integer counts, units, bytes, and milliseconds render from `bigint` decimal strings.
- Money renders from integer micros with exactly six fractional digits and retains its currency and
  pricing-version provenance.
- Ratios display the exact numerator and denominator. A percentage rounded to two decimal places is
  a presentation aid only and is calculated with integer arithmetic.
- Exact decimals preserve their declared scale and unit.
- No binary floating-point arithmetic is used for analysis values.

## 4. Determinism

`renderLensReport` validates and canonicalizes the typed analysis through the report-model
serializer/parser before rendering. For unchanged analysis data and package versions it emits the
same HTML bytes. The report contains no wall-clock generation time, random identifier, absolute
path, hostname, username, or machine-specific state.

The Batch 11 structural snapshot records the SHA-256 digest, exact UTF-8 byte length, and required
headings of the complete renderer output. The CLI adds exactly one final LF when publishing the
file.

## 5. Security and privacy contract

- All analysis-derived text is escaped for HTML text context.
- Analysis data is never used to construct an HTML tag, attribute name, CSS declaration, link,
  resource location, or event handler.
- The document contains no client JavaScript, forms, anchors, frames, remote fonts, or remote
  resources.
- The content-security policy is:

```text
default-src 'none'; style-src 'unsafe-inline'; img-src data:; script-src 'none'; connect-src 'none'; font-src 'none'; object-src 'none'; frame-src 'none'; base-uri 'none'; form-action 'none'
```

- CSS and SVG are inline. SVG values are derived only from validated exact completeness counts,
  and the chart includes a title, description, and equivalent visible text.
- The report displays no raw prompts, completions, hidden reasoning, credentials, tool arguments,
  tool results, source paths, hostnames, or usernames by design.
- No network, model, telemetry, analytics, update-check, or hosted-service call exists in the
  renderer.

The output remains potentially sensitive because it contains operational identifiers, aggregate
metrics, evidence IDs, findings, and limitations. Operators must store and share it accordingly.

## 6. Accessibility and print behavior

- The document declares English language and a responsive viewport.
- Sections use semantic headings.
- Data tables include captions and scoped column headers.
- Completeness and severity always have text labels; color is never the only signal.
- The inline SVG has `role="img"`, title, description, and a visible textual equivalent.
- Narrow layouts collapse grids without requiring horizontal page scrolling except within large
  metric tables.
- Print rules remove the canvas background, preserve meaningful group boundaries, and expand the
  metric inventory.

## 7. Resource limits and failure behavior

- `@nexus-lens/local-report` caps the HTML string at 134,217,728 UTF-8 bytes.
- The CLI caps explicit analysis input at 67,108,864 bytes before JSON decoding.
- The report-model contract independently bounds metrics, findings, limitations, labels, evidence,
  text, and exact numeric representations.
- A renderer limit raises `LOCAL_REPORT_RESOURCE_LIMIT` and produces no output.
- Invalid UTF-8, JSON, schema, identity, or semantic references fail before rendering.
- The CLI creates its owner-only sibling temporary file only after strict input validation and
  rendering succeed. It publishes atomically and preserves an existing report after any failure.

These are local engineering bounds, not service-level or performance claims. Batch 12 measured two
independent 100,000-event analysis/report runs below the 512 MiB acceptance budget and recorded the
exact environment, hashes, compatibility, and limitations in the
[Phase 2 completion report](evidence/PHASE_2_COMPLETION_REPORT.md).

## 8. Public API

```typescript
renderLensReport(analysis: LensAnalysis): string;
renderLensReportJsonText(jsonText: string): string;
```

`renderLensReportJsonText` accepts only strict `lens.analysis.v0.1` JSON. Callers that publish to a
filesystem remain responsible for applying an output-safety protocol equivalent to the CLI.

## 9. Known limitations

- English-only labels and prose.
- One analysis artifact per report.
- No interactive filtering, sorting, drill-down, or trace-content viewer.
- No benchmark comparison, Pareto frontier, SARIF, or runtime adapter information.
- Percentage display is rounded to two decimal places, while the exact fraction remains visible.
- Remote/network-filesystem atomicity follows the underlying filesystem guarantees.

See [`local-report-v0.0.1.md`](migrations/local-report-v0.0.1.md) for compatibility and rollback.
