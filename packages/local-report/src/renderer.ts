import {
  parseLensAnalysis,
  parseLensAnalysisJsonText,
  serializeLensAnalysis,
  type AvailableMetricValue,
  type Finding,
  type LensAnalysis,
  type Metric,
  type MetricValue,
} from '@nexus-lens/report-model';

import { BoundedHtmlBuilder } from './html-builder.js';
import { LOCAL_REPORT_LIMITS } from './limits.js';

export const LOCAL_REPORT_RENDERER_VERSION = '0.1.0' as const;

const DOCUMENT_START = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; script-src 'none'; connect-src 'none'; font-src 'none'; object-src 'none'; frame-src 'none'; base-uri 'none'; form-action 'none'">
<title>Nexus Lens analysis report</title>
<style>
:root{color-scheme:light;--ink:#17202a;--muted:#5d6874;--line:#d7dee5;--surface:#fff;--canvas:#f3f6f8;--accent:#116466;--accent-soft:#e5f3f2;--high:#8f1d2c;--medium:#8a5500;--low:#315b7d;--info:#4c5662;--warning:#7a4b00;--error:#8f1d2c}
*{box-sizing:border-box}
html{font-family:Inter,ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif;line-height:1.5;background:var(--canvas);color:var(--ink)}
body{margin:0}
header,main,footer{max-width:1180px;margin:0 auto;padding-left:28px;padding-right:28px}
header{padding-top:48px;padding-bottom:30px}
h1,h2,h3,p{margin-top:0}
h1{font-size:clamp(2rem,5vw,3.6rem);line-height:1.05;letter-spacing:-.035em;margin-bottom:14px}
h2{font-size:1.5rem;letter-spacing:-.015em;margin-bottom:18px}
h3{font-size:1.08rem;margin-bottom:8px}
.eyebrow{color:var(--accent);font-size:.78rem;font-weight:750;letter-spacing:.12em;text-transform:uppercase;margin-bottom:12px}
.lede{max-width:760px;color:var(--muted);font-size:1.08rem}
.panel{background:var(--surface);border:1px solid var(--line);border-radius:16px;padding:24px;margin-bottom:22px;break-inside:avoid}
.summary-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px;margin-bottom:22px}
.summary-card{background:var(--surface);border:1px solid var(--line);border-radius:14px;padding:18px;min-width:0}
.summary-label{display:block;color:var(--muted);font-size:.78rem;font-weight:700;letter-spacing:.06em;text-transform:uppercase;margin-bottom:7px}
.summary-value{font-size:1.35rem;font-weight:750;overflow-wrap:anywhere}
.meta-grid,.finding-facts{display:grid;grid-template-columns:minmax(150px,.35fr) 1fr;gap:7px 18px;margin:0}
dt{color:var(--muted);font-weight:650}
dd{margin:0;overflow-wrap:anywhere}
code{font-family:"SFMono-Regular",Consolas,"Liberation Mono",monospace;font-size:.88em;overflow-wrap:anywhere}
.badge{display:inline-block;border:1px solid currentColor;border-radius:999px;padding:2px 9px;font-size:.74rem;font-weight:750;letter-spacing:.04em;text-transform:uppercase}
.status-complete{color:var(--accent)}.status-partial{color:var(--warning)}.status-unavailable{color:var(--error)}
.severity-high{color:var(--high)}.severity-medium{color:var(--medium)}.severity-low{color:var(--low)}.severity-info{color:var(--info)}
.completeness-layout{display:grid;grid-template-columns:minmax(0,1.2fr) minmax(330px,.8fr);gap:22px;align-items:start}
.completeness-list{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.completeness-item{border:1px solid var(--line);border-radius:10px;padding:13px}
.completeness-item p{color:var(--muted);margin:7px 0 0;font-size:.88rem;overflow-wrap:anywhere}
.chart{width:100%;height:auto;border:1px solid var(--line);border-radius:12px;background:#fbfcfd}
.chart-track{fill:#e7ecef}.chart-complete{fill:#167c76}.chart-partial{fill:#b36b00}.chart-unavailable{fill:#a83b48}.chart-label{fill:var(--ink);font-size:13px}.chart-value{fill:var(--muted);font-size:12px}
table{width:100%;border-collapse:collapse;font-size:.9rem}
caption{text-align:left;color:var(--muted);padding:0 0 12px}
th,td{text-align:left;vertical-align:top;border-bottom:1px solid var(--line);padding:10px 9px;overflow-wrap:anywhere}
th{font-size:.76rem;letter-spacing:.05em;text-transform:uppercase;color:var(--muted)}
tr:last-child td{border-bottom:0}
.unavailable{font-weight:700;color:var(--error)}
.muted,.note{color:var(--muted)}
.empty{border:1px dashed var(--line);border-radius:10px;padding:16px;color:var(--muted)}
.findings{display:grid;gap:14px}
.finding{border:1px solid var(--line);border-left:5px solid currentColor;border-radius:12px;padding:18px;break-inside:avoid}
.finding-header{display:flex;gap:12px;justify-content:space-between;align-items:flex-start}
.finding p{margin-bottom:12px}
.review-only{font-weight:700;color:var(--accent)}
.inline-list{display:flex;flex-wrap:wrap;gap:6px 12px;padding-left:19px;margin:4px 0 0}
.limitations{display:grid;gap:10px}
.limitation{border:1px solid var(--line);border-radius:10px;padding:14px;break-inside:avoid}
details{border-top:1px solid var(--line);margin-top:18px;padding-top:14px}
summary{cursor:pointer;font-weight:700}
.metric-table-wrap{overflow-x:auto;margin-top:14px}
footer{color:var(--muted);padding-top:8px;padding-bottom:48px;font-size:.86rem}
.print-note{display:none}
@media(max-width:850px){.summary-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.completeness-layout{grid-template-columns:1fr}.meta-grid,.finding-facts{grid-template-columns:1fr}.meta-grid dt,.finding-facts dt{margin-top:6px}}
@media(max-width:520px){header,main,footer{padding-left:16px;padding-right:16px}.summary-grid,.completeness-list{grid-template-columns:1fr}.panel{padding:18px}.finding-header{display:block}.finding-header .badge{margin-bottom:9px}}
@media print{:root{--canvas:#fff}header,main,footer{max-width:none;padding-left:0;padding-right:0}.panel,.summary-card{box-shadow:none}.panel{break-inside:auto}.finding,.limitation,.summary-card,.completeness-item{break-inside:avoid}details{display:block}details>summary{display:none}details>.metric-table-wrap{display:block}.print-note{display:block}.chart{max-width:720px}}
</style>
</head>
<body>
`;

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function formatExactDecimal(significand: bigint, scale: bigint): string {
  const negative = significand < 0n;
  const digits = (negative ? -significand : significand).toString(10);
  const places = Number(scale);
  if (places === 0) {
    return (negative ? '-' : '') + digits;
  }
  const padded = digits.padStart(places + 1, '0');
  const whole = padded.slice(0, -places);
  const fraction = padded.slice(-places);
  return (negative ? '-' : '') + whole + '.' + fraction;
}

function formatMoney(value: bigint, currency: string): string {
  const whole = value / 1_000_000n;
  const fraction = (value % 1_000_000n).toString(10).padStart(6, '0');
  return `${currency} ${whole.toString(10)}.${fraction}`;
}

function formatRatio(numerator: bigint, denominator: bigint): string {
  const percentageHundredths = (numerator * 10_000n + denominator / 2n) / denominator;
  const percentageWhole = percentageHundredths / 100n;
  const percentageFraction = (percentageHundredths % 100n).toString(10).padStart(2, '0');
  return `${numerator.toString(10)} / ${denominator.toString(10)} (${percentageWhole.toString(10)}.${percentageFraction}%)`;
}

function formatAvailableMetricValue(value: AvailableMetricValue): string {
  switch (value.kind) {
    case 'count':
      return value.value.toString(10);
    case 'units':
      return `${value.value.toString(10)} units`;
    case 'bytes':
      return `${value.value.toString(10)} bytes`;
    case 'duration_ms':
      return `${value.value.toString(10)} ms`;
    case 'money_micros':
      return `${formatMoney(value.value, value.currency)} · pricing ${value.pricingVersions.join(', ')}`;
    case 'ratio':
      return formatRatio(value.numerator, value.denominator);
    case 'exact_decimal':
      return `${formatExactDecimal(value.significand, value.scale)} ${value.unit}`;
  }
}

function formatMetricValue(value: MetricValue): string {
  if (value.kind === 'unavailable') {
    return `Unavailable — ${value.reasonCode}`;
  }
  return formatAvailableMetricValue(value);
}

function metricLabels(metric: Metric): string {
  if (metric.labels.length === 0) {
    return 'Overall';
  }
  return metric.labels.map((label) => `${label.name}=${label.value}`).join(', ');
}

function metricIdentity(metric: Metric): string {
  return `${metric.metricId}\u0000${metricLabels(metric)}`;
}

function uniqueMetrics(metrics: readonly Metric[]): readonly Metric[] {
  const seen = new Set<string>();
  const result: Metric[] = [];
  for (const metric of metrics) {
    const identity = metricIdentity(metric);
    if (!seen.has(identity)) {
      seen.add(identity);
      result.push(metric);
    }
  }
  return result;
}

function metricsMatching(
  analysis: LensAnalysis,
  exactIds: readonly string[],
  prefixes: readonly string[],
): readonly Metric[] {
  return uniqueMetrics(
    analysis.metrics.items.filter(
      (metric) =>
        exactIds.includes(metric.metricId) ||
        prefixes.some((prefix) => metric.metricId.startsWith(prefix)),
    ),
  );
}

function firstMetric(analysis: LensAnalysis, metricId: string): Metric | undefined {
  return analysis.metrics.items.find((metric) => metric.metricId === metricId);
}

function summaryValue(analysis: LensAnalysis, metricId: string, fallback: string): string {
  const metric = firstMetric(analysis, metricId);
  return metric === undefined ? fallback : formatMetricValue(metric.value);
}

function appendSummaryCard(builder: BoundedHtmlBuilder, label: string, value: string): void {
  builder.append(
    `<div class="summary-card"><span class="summary-label">${escapeHtml(label)}</span><div class="summary-value">${escapeHtml(value)}</div></div>`,
  );
}

function renderMetricTable(
  builder: BoundedHtmlBuilder,
  caption: string,
  emptyMessage: string,
  metrics: readonly Metric[],
): void {
  if (metrics.length === 0) {
    builder.append(`<p class="empty">${escapeHtml(emptyMessage)}</p>`);
    return;
  }
  builder.append(
    `<div class="metric-table-wrap"><table><caption>${escapeHtml(caption)}</caption><thead><tr><th scope="col">Metric</th><th scope="col">Scope</th><th scope="col">Recorded value</th></tr></thead><tbody>`,
  );
  for (const metric of metrics) {
    const unavailableClass = metric.value.kind === 'unavailable' ? ' class="unavailable"' : '';
    builder.append(
      `<tr><td><code>${escapeHtml(metric.metricId)}</code></td><td>${escapeHtml(metricLabels(metric))}</td><td${unavailableClass}>${escapeHtml(formatMetricValue(metric.value))}</td></tr>`,
    );
  }
  builder.append('</tbody></table></div>');
}

function chartWidth(observed: bigint, eligible: bigint): string {
  if (eligible === 0n) return '0';
  const width = (observed * 240n) / eligible;
  return (width > 240n ? 240n : width).toString(10);
}

function renderCompleteness(builder: BoundedHtmlBuilder, analysis: LensAnalysis): void {
  builder.append(
    '<section class="panel" aria-labelledby="completeness-heading"><h2 id="completeness-heading">Evidence completeness</h2><div class="completeness-layout"><div class="completeness-list">',
  );
  for (const dimension of analysis.completeness.dimensions) {
    const reasons =
      dimension.reasonCodes.length === 0
        ? 'No missing-evidence reason recorded.'
        : `Reason: ${dimension.reasonCodes.join(', ')}`;
    builder.append(
      `<div class="completeness-item"><span class="badge status-${dimension.status}">${escapeHtml(dimension.status)}</span><h3>${escapeHtml(dimension.dimension)}</h3><p>${dimension.observed.toString(10)} of ${dimension.eligible.toString(10)} eligible · ${escapeHtml(reasons)}</p></div>`,
    );
  }
  const chartHeight = 36 + analysis.completeness.dimensions.length * 42;
  builder.append(
    `</div><svg class="chart" role="img" aria-labelledby="completeness-chart-title completeness-chart-description" viewBox="0 0 640 ${chartHeight}"><title id="completeness-chart-title">Evidence completeness by dimension</title><desc id="completeness-chart-description">Bars show observed evidence against eligible evidence. Every status and value is also written as text.</desc>`,
  );
  analysis.completeness.dimensions.forEach((dimension, index) => {
    const y = 28 + index * 42;
    const barY = y - 13;
    builder.append(
      `<text class="chart-label" x="12" y="${y}">${escapeHtml(dimension.dimension)}</text><rect class="chart-track" x="180" y="${barY}" width="240" height="16" rx="4"></rect><rect class="chart-${dimension.status}" x="180" y="${barY}" width="${chartWidth(dimension.observed, dimension.eligible)}" height="16" rx="4"></rect><text class="chart-value" x="438" y="${y}">${dimension.observed.toString(10)} / ${dimension.eligible.toString(10)} · ${escapeHtml(dimension.status)}</text>`,
    );
  });
  builder.append('</svg></div></section>');
}

function formatImpact(finding: Finding): string {
  if (finding.impact === undefined) {
    return 'No impact estimate recorded.';
  }
  if (finding.impact.status === 'not_estimated') {
    return `Not estimated — ${finding.impact.reasonCode}`;
  }
  return `${finding.impact.basis}; ${formatAvailableMetricValue(finding.impact.value)}; eligible population ${finding.impact.eligiblePopulation.toString(10)}; baseline ${finding.impact.baselineConfigurationId}; alternative ${finding.impact.alternativeConfigurationId}`;
}

function renderFindings(builder: BoundedHtmlBuilder, analysis: LensAnalysis): void {
  builder.append(
    '<section class="panel" aria-labelledby="findings-heading"><h2 id="findings-heading">Findings and review guardrails</h2><p class="note">Findings are evidence-linked observations for human review. Nexus Lens does not apply changes automatically.</p>',
  );
  if (analysis.findings.length === 0) {
    builder.append(
      '<p class="empty">No configured finding threshold was met in this analysis. This does not prove that the workflow is optimal.</p></section>',
    );
    return;
  }
  builder.append('<div class="findings">');
  for (const finding of analysis.findings) {
    builder.append(
      `<article class="finding severity-${finding.severity}"><div class="finding-header"><div><p class="eyebrow"><code>${escapeHtml(finding.ruleId)}</code> · ${escapeHtml(finding.ruleVersion)}</p><h3>${escapeHtml(finding.title)}</h3></div><span class="badge severity-${finding.severity}">${escapeHtml(finding.severity)}</span></div><p>${escapeHtml(finding.observation)}</p><dl class="finding-facts"><dt>Finding ID</dt><dd><code>${escapeHtml(finding.findingId)}</code></dd><dt>Confidence</dt><dd>${escapeHtml(finding.confidence)}</dd><dt>Observed</dt><dd>${escapeHtml(formatMetricValue(finding.observed))}</dd><dt>Threshold</dt><dd>${escapeHtml(finding.threshold === undefined ? 'Not recorded' : formatMetricValue(finding.threshold))}</dd><dt>Impact</dt><dd>${escapeHtml(formatImpact(finding))}</dd><dt>Recommendation</dt><dd>${escapeHtml(finding.recommendation)}</dd><dt>Guardrail</dt><dd>${escapeHtml(finding.guardrail ?? 'No rule-specific guardrail recorded; human review is still required.')}</dd><dt>Limitation references</dt><dd>${escapeHtml(finding.limitations.length === 0 ? 'None' : finding.limitations.join(', '))}</dd><dt>Application status</dt><dd class="review-only">Review only · not applied automatically</dd></dl><h3>Evidence event references</h3><ul class="inline-list">`,
    );
    for (const evidenceId of finding.evidenceEventIds) {
      builder.append(`<li><code>${escapeHtml(evidenceId)}</code></li>`);
    }
    builder.append('</ul></article>');
  }
  builder.append('</div></section>');
}

function renderLimitations(builder: BoundedHtmlBuilder, analysis: LensAnalysis): void {
  builder.append(
    '<section class="panel" aria-labelledby="limitations-heading"><h2 id="limitations-heading">Limitations</h2>',
  );
  if (analysis.limitations.length === 0) {
    builder.append(
      '<p class="empty">No additional top-level limitation was recorded. Review the evidence-completeness section before drawing conclusions.</p></section>',
    );
    return;
  }
  builder.append('<div class="limitations">');
  for (const limitation of analysis.limitations) {
    const targets =
      limitation.targetIds.length === 0 ? 'Entire analysis' : limitation.targetIds.join(', ');
    builder.append(
      `<article class="limitation severity-${limitation.severity === 'warning' ? 'medium' : limitation.severity === 'error' ? 'high' : 'info'}"><div class="finding-header"><h3>${escapeHtml(limitation.code)}</h3><span class="badge">${escapeHtml(limitation.severity)}</span></div><p>${escapeHtml(limitation.message)}</p><dl class="finding-facts"><dt>Limitation ID</dt><dd><code>${escapeHtml(limitation.limitationId)}</code></dd><dt>Scope</dt><dd>${escapeHtml(limitation.scope)}</dd><dt>Targets</dt><dd>${escapeHtml(targets)}</dd></dl></article>`,
    );
  }
  builder.append('</div></section>');
}

function renderProvenance(builder: BoundedHtmlBuilder, analysis: LensAnalysis): void {
  const ruleSets =
    analysis.ruleSetVersions.length === 0
      ? 'No rule set enabled'
      : analysis.ruleSetVersions.join(', ');
  builder.append(
    `<section class="panel" aria-labelledby="provenance-heading"><h2 id="provenance-heading">Scope and provenance</h2><dl class="meta-grid"><dt>Analysis schema</dt><dd><code>${escapeHtml(analysis.schemaVersion)}</code></dd><dt>Analysis ID</dt><dd><code>${escapeHtml(analysis.analysisId)}</code></dd><dt>Analyzer version</dt><dd><code>${escapeHtml(analysis.analyzerVersion)}</code></dd><dt>Report renderer</dt><dd><code>${LOCAL_REPORT_RENDERER_VERSION}</code></dd><dt>Rule sets</dt><dd>${escapeHtml(ruleSets)}</dd><dt>Trace schema</dt><dd><code>${escapeHtml(analysis.scope.traceSchemaVersion)}</code></dd><dt>Redaction policy</dt><dd><code>${escapeHtml(analysis.scope.redactionPolicyVersion)}</code></dd><dt>Input kind</dt><dd>${escapeHtml(analysis.scope.inputKind)}</dd><dt>Observed interval</dt><dd>${escapeHtml(analysis.scope.sourceObservedFrom)} through ${escapeHtml(analysis.sourceObservedThrough)}</dd><dt>Trace digest</dt><dd><code>${escapeHtml(analysis.traceDigest)}</code></dd><dt>Configuration digest</dt><dd><code>${escapeHtml(analysis.configurationDigest)}</code></dd></dl></section>`,
  );
}

export function renderLensReport(source: LensAnalysis): string {
  const analysis = parseLensAnalysis(serializeLensAnalysis(source));
  const builder = new BoundedHtmlBuilder(LOCAL_REPORT_LIMITS.htmlBytes);
  builder.append(DOCUMENT_START);
  builder.append(
    `<header><p class="eyebrow">Nexus Lens · local analysis</p><h1>Agent workflow evidence, without the guesswork.</h1><p class="lede">A deterministic, read-only report of recorded outcomes, cost, usage, reliability, latency, findings, and evidence completeness. Missing evidence is shown as unavailable—not silently treated as zero.</p></header><main><section class="summary-grid" aria-label="Analysis summary">`,
  );
  appendSummaryCard(builder, 'Events analyzed', analysis.scope.eventCount.toString(10));
  appendSummaryCard(
    builder,
    'Tasks completed',
    summaryValue(analysis, 'activity.tasks_completed', 'Not recorded'),
  );
  appendSummaryCard(
    builder,
    'Accepted results',
    summaryValue(analysis, 'activity.results_accepted', 'Not recorded'),
  );
  appendSummaryCard(builder, 'Findings for review', analysis.findings.length.toString(10));
  builder.append('</section>');

  renderProvenance(builder, analysis);
  renderCompleteness(builder, analysis);

  builder.append(
    '<section class="panel" aria-labelledby="outcomes-heading"><h2 id="outcomes-heading">Outcomes and acceptance</h2><p class="note">Completion, acceptance, correction, and business-outcome evidence are reported separately.</p>',
  );
  renderMetricTable(
    builder,
    'Recorded outcome and acceptance metrics',
    'Outcome and acceptance metrics are unavailable because none were recorded.',
    metricsMatching(
      analysis,
      ['activity.outcomes_recorded', 'activity.results_accepted', 'activity.results_corrected'],
      ['outcomes.', 'quality.'],
    ),
  );
  builder.append('</section>');

  builder.append(
    '<section class="panel" aria-labelledby="cost-heading"><h2 id="cost-heading">Cost and usage</h2><p class="note">Money is rendered from exact micros. Missing price evidence remains explicitly unavailable.</p>',
  );
  renderMetricTable(
    builder,
    'Recorded cost, pricing, and usage metrics',
    'Cost and usage metrics are unavailable because none were recorded.',
    metricsMatching(analysis, [], ['cost.', 'pricing.', 'usage.']),
  );
  builder.append('</section>');

  builder.append(
    '<section class="panel" aria-labelledby="reliability-heading"><h2 id="reliability-heading">Reliability and latency</h2><p class="note">Rates retain their exact numerator and denominator; the percentage is rounded to two decimal places for display only.</p>',
  );
  renderMetricTable(
    builder,
    'Recorded reliability and latency metrics',
    'Reliability and latency metrics are unavailable because none were recorded.',
    metricsMatching(analysis, [], ['reliability.', 'duration.', 'latency.']),
  );
  builder.append('</section>');

  renderFindings(builder, analysis);
  renderLimitations(builder, analysis);

  builder.append(
    '<section class="panel" aria-labelledby="privacy-heading"><h2 id="privacy-heading">Privacy and interpretation</h2><p>This report displays validated aggregate metrics, operational identifiers, evidence references, findings, and declared limitations. It does not display raw prompts, completions, hidden reasoning, credentials, tool arguments, tool results, source file paths, hostnames, or usernames.</p><p class="review-only">Nexus Lens is read-only. Recommendations require human review and are never applied automatically.</p></section>',
  );

  builder.append(
    '<section class="panel" aria-labelledby="inventory-heading"><h2 id="inventory-heading">Metric inventory</h2><p class="note">The sections above prioritize decision-relevant evidence. This appendix preserves every validated metric in canonical order.</p><details><summary>Show all recorded metrics</summary><p class="print-note">All recorded metrics</p>',
  );
  renderMetricTable(
    builder,
    'Complete canonical metric inventory',
    'No metrics were recorded.',
    analysis.metrics.items,
  );
  builder.append('</details></section></main>');
  builder.append(
    `<footer><p>Generated locally by Nexus Lens report renderer ${LOCAL_REPORT_RENDERER_VERSION}. No network request, telemetry event, or runtime change is part of report generation.</p></footer></body></html>`,
  );
  return builder.finish();
}

export function renderLensReportJsonText(jsonText: string): string {
  return renderLensReport(parseLensAnalysisJsonText(jsonText));
}
