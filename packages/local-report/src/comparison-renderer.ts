import {
  parseBenchmarkComparison,
  parseBenchmarkComparisonJsonText,
  serializeBenchmarkComparison,
  type BenchmarkComparison,
  type ConfigurationComparison,
  type ConfigurationDimensionResult,
  type DescriptiveUncertainty,
} from '@nexus-lens/benchmark-model';
import type { AvailableMetricValue, MetricValue } from '@nexus-lens/report-model';

import { BoundedHtmlBuilder } from './html-builder.js';
import { LOCAL_REPORT_LIMITS } from './limits.js';

export const COMPARISON_REPORT_RENDERER_VERSION = '0.1.0' as const;

const COMPARISON_DOCUMENT_START = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; script-src 'none'; connect-src 'none'; font-src 'none'; object-src 'none'; frame-src 'none'; base-uri 'none'; form-action 'none'">
<title>Nexus Lens benchmark comparison report</title>
<style>
:root{color-scheme:light;--ink:#17202a;--muted:#5d6874;--line:#d7dee5;--surface:#fff;--canvas:#f3f6f8;--accent:#116466;--accent-soft:#e5f3f2;--high:#8f1d2c;--medium:#8a5500;--low:#315b7d;--info:#4c5662;--warning:#7a4b00;--error:#8f1d2c}
*{box-sizing:border-box}
html{font-family:Inter,ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif;line-height:1.5;background:var(--canvas);color:var(--ink)}
body{margin:0}
header,main,footer{max-width:1240px;margin:0 auto;padding-left:28px;padding-right:28px}
header{padding-top:48px;padding-bottom:30px}
h1,h2,h3,p{margin-top:0}
h1{font-size:clamp(2rem,4.6vw,3.4rem);line-height:1.06;letter-spacing:-.035em;margin-bottom:14px}
h2{font-size:1.45rem;letter-spacing:-.015em;margin-bottom:16px}
h3{font-size:1.05rem;margin-bottom:8px}
.eyebrow{color:var(--accent);font-size:.78rem;font-weight:750;letter-spacing:.12em;text-transform:uppercase;margin-bottom:12px}
.lede{max-width:820px;color:var(--muted);font-size:1.06rem}
.panel{background:var(--surface);border:1px solid var(--line);border-radius:16px;padding:24px;margin-bottom:22px;break-inside:avoid}
.summary-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px;margin-bottom:22px}
.summary-card{background:var(--surface);border:1px solid var(--line);border-radius:14px;padding:18px;min-width:0}
.summary-label{display:block;color:var(--muted);font-size:.78rem;font-weight:700;letter-spacing:.06em;text-transform:uppercase;margin-bottom:7px}
.summary-value{font-size:1.35rem;font-weight:750;overflow-wrap:anywhere}
.meta-grid,.facts{display:grid;grid-template-columns:minmax(180px,.35fr) 1fr;gap:7px 18px;margin:0}
dt{color:var(--muted);font-weight:650}
dd{margin:0;overflow-wrap:anywhere}
code{font-family:"SFMono-Regular",Consolas,"Liberation Mono",monospace;font-size:.86em;overflow-wrap:anywhere}
.badge{display:inline-block;border:1px solid currentColor;border-radius:999px;padding:2px 10px;font-size:.74rem;font-weight:750;letter-spacing:.04em;text-transform:uppercase}
.status-non_dominated{color:var(--accent)}.status-dominated{color:var(--warning)}.status-ineligible{color:var(--error)}
.pass{color:var(--accent);font-weight:700}.fail{color:var(--error);font-weight:700}
.severity-error{color:var(--high)}.severity-warning{color:var(--medium)}.severity-info{color:var(--info)}
.chart{width:100%;height:auto;border:1px solid var(--line);border-radius:12px;background:#fbfcfd;margin-bottom:16px}
.chart-track{fill:#e7ecef}.chart-non_dominated{fill:#167c76}.chart-dominated{fill:#b36b00}.chart-ineligible{fill:#a83b48}.chart-label{fill:var(--ink);font-size:13px}.chart-value{fill:var(--muted);font-size:12px}
table{width:100%;border-collapse:collapse;font-size:.88rem}
caption{text-align:left;color:var(--muted);padding:0 0 12px}
th,td{text-align:left;vertical-align:top;border-bottom:1px solid var(--line);padding:10px 9px;overflow-wrap:anywhere}
th{font-size:.75rem;letter-spacing:.05em;text-transform:uppercase;color:var(--muted)}
tr:last-child td{border-bottom:0}
.table-wrap{overflow-x:auto;margin-top:12px}
.unavailable{font-weight:700;color:var(--error)}
.muted,.note{color:var(--muted)}
.subline{display:block;color:var(--muted);font-size:.8rem;margin-top:4px}
.review-only{font-weight:700;color:var(--accent)}
.cards{display:grid;gap:14px}
.card{border:1px solid var(--line);border-left:5px solid currentColor;border-radius:12px;padding:18px;break-inside:avoid}
.card-header{display:flex;gap:12px;justify-content:space-between;align-items:flex-start}
.empty{border:1px dashed var(--line);border-radius:10px;padding:16px;color:var(--muted)}
details{border-top:1px solid var(--line);margin-top:16px;padding-top:12px}
summary{cursor:pointer;font-weight:700}
footer{color:var(--muted);padding-top:8px;padding-bottom:48px;font-size:.86rem}
.print-note{display:none}
@media(max-width:850px){.summary-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.meta-grid,.facts{grid-template-columns:1fr}.meta-grid dt,.facts dt{margin-top:6px}}
@media(max-width:520px){header,main,footer{padding-left:16px;padding-right:16px}.summary-grid{grid-template-columns:1fr}.panel{padding:18px}.card-header{display:block}}
@media print{:root{--canvas:#fff}header,main,footer{max-width:none;padding-left:0;padding-right:0}.panel{break-inside:auto}.card,.summary-card{break-inside:avoid}details{display:block}details>summary{display:none}.print-note{display:block}.chart{max-width:720px}}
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

function formatMoneyMicros(value: bigint, currency: string): string {
  const whole = value / 1_000_000n;
  const fraction = (value % 1_000_000n).toString(10).padStart(6, '0');
  return `${currency} ${whole.toString(10)}.${fraction}`;
}

function formatRatioDecimal(
  numerator: bigint,
  denominator: bigint,
  fractionDigits: number,
): string {
  const scale = 10n ** BigInt(fractionDigits);
  const scaled = (numerator * scale + denominator / 2n) / denominator;
  const whole = scaled / scale;
  const fraction = (scaled % scale).toString(10).padStart(fractionDigits, '0');
  return `${whole.toString(10)}.${fraction}`;
}

function formatAvailableValue(
  value: AvailableMetricValue,
  dimensionId?: string,
  currency?: string,
): string {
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
      return `${formatMoneyMicros(value.value, value.currency)} · pricing ${value.pricingVersions.join(', ')}`;
    case 'ratio': {
      if (dimensionId === 'cost_per_accepted_outcome' && currency !== undefined) {
        const roundedMicros = (value.numerator + value.denominator / 2n) / value.denominator;
        return `${formatMoneyMicros(roundedMicros, currency)} (exact ${value.numerator.toString(10)} / ${value.denominator.toString(10)} micros)`;
      }
      if (dimensionId === 'human_correction_time_ms') {
        return `${formatRatioDecimal(value.numerator, value.denominator, 2)} ms (exact ${value.numerator.toString(10)} / ${value.denominator.toString(10)})`;
      }
      const pct = formatRatioDecimal(value.numerator * 100n, value.denominator, 2);
      return `${value.numerator.toString(10)} / ${value.denominator.toString(10)} (${pct}%)`;
    }
    case 'exact_decimal':
      return `${formatExactDecimal(value.significand, value.scale)} ${value.unit}`;
  }
}

function formatDimensionValue(value: MetricValue, dimensionId?: string, currency?: string): string {
  if (value.kind === 'unavailable') {
    return `Unavailable — ${value.reasonCode}`;
  }
  return formatAvailableValue(value, dimensionId, currency);
}

function formatUncertaintySummary(
  uncertainty: DescriptiveUncertainty,
  dimensionId: string,
  currency?: string,
): string {
  const parts: string[] = [
    `n=${uncertainty.eligibleSamples.toString(10)}`,
    `cases=${uncertainty.caseCoverage.observed.toString(10)}/${uncertainty.caseCoverage.expected.toString(10)}`,
  ];
  if (uncertainty.unavailableSamples > 0n) {
    parts.push(`unavailable=${uncertainty.unavailableSamples.toString(10)}`);
  }
  if (uncertainty.successes !== undefined && uncertainty.failures !== undefined) {
    parts.push(
      `pass=${uncertainty.successes.toString(10)}, fail=${uncertainty.failures.toString(10)}`,
    );
  }
  if (uncertainty.minimum !== undefined && uncertainty.maximum !== undefined) {
    parts.push(
      `range=[${formatAvailableValue(uncertainty.minimum, dimensionId, currency)} .. ${formatAvailableValue(uncertainty.maximum, dimensionId, currency)}]`,
    );
  }
  if (uncertainty.median !== undefined) {
    parts.push(`p50=${formatAvailableValue(uncertainty.median, dimensionId, currency)}`);
  }
  if (uncertainty.p95 !== undefined) {
    parts.push(`p95=${formatAvailableValue(uncertainty.p95, dimensionId, currency)}`);
  }
  parts.push(`CI: unavailable (${uncertainty.inferentialConfidenceInterval.reasonCode})`);
  return parts.join(' · ');
}

function statusLabel(status: ConfigurationComparison['paretoStatus']): string {
  switch (status) {
    case 'non_dominated':
      return 'Non-dominated';
    case 'dominated':
      return 'Dominated';
    case 'ineligible':
      return 'Ineligible';
  }
}

function appendSummaryCard(builder: BoundedHtmlBuilder, label: string, value: string): void {
  builder.append(
    `<div class="summary-card"><span class="summary-label">${escapeHtml(label)}</span><div class="summary-value">${escapeHtml(value)}</div></div>`,
  );
}

function renderFrontierChart(builder: BoundedHtmlBuilder, comparison: BenchmarkComparison): void {
  const total = BigInt(comparison.configurations.length);
  const rows: ReadonlyArray<{
    readonly label: string;
    readonly count: bigint;
    readonly cssClass: string;
  }> = [
    {
      label: 'Non-dominated',
      count: BigInt(comparison.paretoFrontier.nonDominatedConfigurationIds.length),
      cssClass: 'non_dominated',
    },
    {
      label: 'Dominated',
      count: BigInt(comparison.paretoFrontier.dominatedConfigurationIds.length),
      cssClass: 'dominated',
    },
    {
      label: 'Ineligible',
      count: BigInt(comparison.paretoFrontier.ineligibleConfigurationIds.length),
      cssClass: 'ineligible',
    },
  ];
  const chartHeight = 36 + rows.length * 40;
  builder.append(
    `<svg class="chart" role="img" aria-labelledby="frontier-chart-title frontier-chart-desc" viewBox="0 0 640 ${chartHeight}"><title id="frontier-chart-title">Pareto frontier classification</title><desc id="frontier-chart-desc">Counts of non-dominated, dominated, and ineligible configurations across ${total.toString(10)} declared candidates.</desc>`,
  );
  rows.forEach((row, index) => {
    const y = 28 + index * 40;
    const barY = y - 13;
    const width = total === 0n ? 0n : (row.count * 260n) / total;
    builder.append(
      `<text class="chart-label" x="14" y="${y}">${escapeHtml(row.label)}</text><rect class="chart-track" x="170" y="${barY}" width="260" height="16" rx="4"></rect><rect class="chart-${row.cssClass}" x="170" y="${barY}" width="${width.toString(10)}" height="16" rx="4"></rect><text class="chart-value" x="448" y="${y}">${row.count.toString(10)} / ${total.toString(10)}</text>`,
    );
  });
  builder.append('</svg>');
}

function renderScopeAndProvenance(
  builder: BoundedHtmlBuilder,
  comparison: BenchmarkComparison,
): void {
  const ruleSets =
    comparison.scope.ruleSetVersions.length === 0
      ? 'No rule set enabled'
      : comparison.scope.ruleSetVersions.join(', ');
  builder.append(
    `<section class="panel" aria-labelledby="scope-heading"><h2 id="scope-heading">Scope and provenance</h2><dl class="meta-grid"><dt>Comparison schema</dt><dd><code>${escapeHtml(comparison.schemaVersion)}</code></dd><dt>Comparison ID</dt><dd><code>${escapeHtml(comparison.comparisonId)}</code></dd><dt>Comparator version</dt><dd><code>${escapeHtml(comparison.comparatorVersion)}</code></dd><dt>Report renderer</dt><dd><code>${COMPARISON_REPORT_RENDERER_VERSION}</code></dd><dt>Suite</dt><dd>${escapeHtml(comparison.scope.suiteTitle)} (<code>${escapeHtml(comparison.suiteId)}</code> · ${escapeHtml(comparison.suiteVersion)} · ${escapeHtml(comparison.scope.suiteClassification)})</dd><dt>Suite digest</dt><dd><code>${escapeHtml(comparison.suiteDigest)}</code></dd><dt>Run-set digest</dt><dd><code>${escapeHtml(comparison.runSetDigest)}</code></dd><dt>Observed through</dt><dd>${escapeHtml(comparison.sourceObservedThrough)}</dd><dt>Trace / analyzer</dt><dd><code>${escapeHtml(comparison.scope.traceSchemaVersion)}</code> · analyzer <code>${escapeHtml(comparison.scope.analyzerVersion)}</code> · redaction <code>${escapeHtml(comparison.scope.redactionPolicyVersion)}</code></dd><dt>Analysis configuration digest</dt><dd><code>${escapeHtml(comparison.scope.analysisConfigurationDigest)}</code></dd><dt>Rule sets</dt><dd>${escapeHtml(ruleSets)}</dd><dt>Currency and matrix</dt><dd>${escapeHtml(comparison.scope.currency)} · ${comparison.scope.declaredCases.toString(10)} case(s) × ${comparison.scope.declaredConfigurations.toString(10)} configuration(s) × ${comparison.scope.repetitionsPerCase.toString(10)} repetition(s) = ${comparison.scope.importedRuns.toString(10)} imported run(s)</dd></dl></section>`,
  );
}

function renderParetoSection(builder: BoundedHtmlBuilder, comparison: BenchmarkComparison): void {
  builder.append(
    '<section class="panel" aria-labelledby="pareto-heading"><h2 id="pareto-heading">Pareto frontier and dominance evidence</h2><p class="note">Hard constraints are evaluated before dominance. Nexus Lens reports the exact non-dominated set and never selects a single weighted winner or alters production routing.</p>',
  );
  renderFrontierChart(builder, comparison);
  builder.append('<div class="cards">');
  for (const config of comparison.configurations) {
    builder.append(
      `<article class="card status-${config.paretoStatus}"><div class="card-header"><div><p class="eyebrow"><code>${escapeHtml(config.configurationId)}</code> · ${escapeHtml(config.configurationVersion)} · ${escapeHtml(config.infrastructureClass)}</p><h3>${escapeHtml(config.runtimeId)} / ${escapeHtml(config.model)}</h3></div><span class="badge status-${config.paretoStatus}">${escapeHtml(statusLabel(config.paretoStatus))}</span></div><dl class="facts"><dt>Candidate digest</dt><dd><code>${escapeHtml(config.candidateConfigurationDigest)}</code></dd><dt>Coverage</dt><dd>${config.coverage.casesObserved.toString(10)}/${config.coverage.casesDeclared.toString(10)} cases · ${config.coverage.repetitionsObserved.toString(10)}/${config.coverage.repetitionsExpected.toString(10)} runs</dd><dt>Pricing provenance</dt><dd>${escapeHtml(config.pricingCurrency)}${config.pricingVersions.length === 0 ? ' · no priced versions recorded' : ` · ${escapeHtml(config.pricingVersions.join(', '))}`}</dd>`,
    );
    if (!config.eligible) {
      builder.append(
        `<dt>Ineligibility reasons</dt><dd class="fail">${escapeHtml(config.eligibilityReasons.join(', '))}</dd>`,
      );
    } else if (config.paretoStatus === 'dominated') {
      builder.append(
        `<dt>Dominated by</dt><dd>${escapeHtml(config.dominatedBy.join(', '))}</dd><dt>Dominance witnesses</dt><dd>`,
      );
      for (const witness of config.dominanceWitnesses) {
        const equalNote =
          witness.equalDimensions.length === 0
            ? ''
            : `; equal on ${witness.equalDimensions.join(', ')}`;
        builder.append(
          `<span class="subline"><code>${escapeHtml(witness.dominatingConfigurationId)}</code> strictly better on ${escapeHtml(witness.strictlyBetterDimensions.join(', '))}${escapeHtml(equalNote)}</span>`,
        );
      }
      builder.append('</dd>');
    } else {
      builder.append(
        '<dt>Frontier status</dt><dd class="review-only">Non-dominated candidate · human review required before selection</dd>',
      );
    }
    builder.append('</dl></article>');
  }
  builder.append('</div></section>');
}

function renderComparisonTable(builder: BoundedHtmlBuilder, comparison: BenchmarkComparison): void {
  builder.append(
    '<section class="panel" aria-labelledby="tradeoffs-heading"><h2 id="tradeoffs-heading">Dimension tradeoffs and descriptive uncertainty</h2><p class="note">All aggregates use exact integer or rational arithmetic. Inferential confidence intervals are explicitly unavailable until an approved statistical method ADR exists.</p><div class="table-wrap"><table><caption>Exact configuration metrics and descriptive variability across declared dimensions</caption><thead><tr><th scope="col">Dimension</th><th scope="col">Direction</th>',
  );
  for (const config of comparison.configurations) {
    builder.append(`<th scope="col"><code>${escapeHtml(config.configurationId)}</code></th>`);
  }
  builder.append('</tr></thead><tbody>');

  for (const dimension of comparison.dimensions) {
    const dimLabel =
      dimension.denominatorKind === undefined
        ? dimension.dimensionId
        : `${dimension.dimensionId} (${dimension.denominatorKind})`;
    builder.append(
      `<tr><td><code>${escapeHtml(dimLabel)}</code></td><td>${escapeHtml(dimension.direction)}</td>`,
    );
    for (const config of comparison.configurations) {
      const result: ConfigurationDimensionResult | undefined = config.dimensions.find(
        (item) => item.dimensionId === dimension.dimensionId,
      );
      if (result === undefined) {
        builder.append('<td class="unavailable">Unavailable</td>');
        continue;
      }
      const valueClass = result.value.kind === 'unavailable' ? ' class="unavailable"' : '';
      builder.append(
        `<td${valueClass}>${escapeHtml(formatDimensionValue(result.value, result.dimensionId, result.currency))}<span class="subline">${escapeHtml(formatUncertaintySummary(result.uncertainty, result.dimensionId, result.currency))}</span></td>`,
      );
    }
    builder.append('</tr>');
  }

  builder.append('</tbody></table></div></section>');
}

function renderGuardrailsSection(
  builder: BoundedHtmlBuilder,
  comparison: BenchmarkComparison,
): void {
  builder.append(
    '<section class="panel" aria-labelledby="guardrails-heading"><h2 id="guardrails-heading">Hard eligibility guardrails</h2>',
  );
  const firstConfig = comparison.configurations[0];
  if (firstConfig === undefined || firstConfig.guardrails.length === 0) {
    builder.append(
      '<p class="empty">No custom guardrails were declared in this benchmark suite. Standard comparability and evidence-completeness rules still apply.</p></section>',
    );
    return;
  }

  builder.append(
    '<div class="table-wrap"><table><caption>Hard guardrail evaluation per configuration</caption><thead><tr><th scope="col">Guardrail</th><th scope="col">Kind</th>',
  );
  for (const config of comparison.configurations) {
    builder.append(`<th scope="col"><code>${escapeHtml(config.configurationId)}</code></th>`);
  }
  builder.append('</tr></thead><tbody>');

  for (const declared of firstConfig.guardrails) {
    builder.append(
      `<tr><td><code>${escapeHtml(declared.guardrailId)}</code></td><td><code>${escapeHtml(declared.kind)}</code></td>`,
    );
    for (const config of comparison.configurations) {
      const evaluation = config.guardrails.find(
        (item) => item.guardrailId === declared.guardrailId,
      );
      if (evaluation === undefined) {
        builder.append('<td class="unavailable">Not evaluated</td>');
        continue;
      }
      const statusClass = evaluation.passed ? 'pass' : 'fail';
      const detail =
        evaluation.observed === undefined
          ? ''
          : ` · observed ${formatDimensionValue(evaluation.observed)}`;
      const reason = evaluation.reasonCode === undefined ? '' : ` · ${evaluation.reasonCode}`;
      builder.append(
        `<td><span class="${statusClass}">${evaluation.passed ? 'PASS' : 'FAIL'}</span><span class="subline">${escapeHtml((detail + reason).replace(/^ · /u, '') || 'Satisfied')}</span></td>`,
      );
    }
    builder.append('</tr>');
  }
  builder.append('</tbody></table></div></section>');
}

function renderCaseBreakdownSection(
  builder: BoundedHtmlBuilder,
  comparison: BenchmarkComparison,
): void {
  builder.append(
    '<section class="panel" aria-labelledby="cases-heading"><h2 id="cases-heading">Per-case breakdown</h2><p class="note">Every case receives equal weight in macro averages. Expand below to inspect exact per-case dimension values.</p><details><summary>Show per-case aggregates</summary><p class="print-note">Per-case aggregates</p>',
  );
  for (const config of comparison.configurations) {
    builder.append(
      `<h3><code>${escapeHtml(config.configurationId)}</code></h3><div class="table-wrap"><table><caption>Per-case aggregates for ${escapeHtml(config.configurationId)}</caption><thead><tr><th scope="col">Case</th><th scope="col">Reps</th>`,
    );
    for (const dimension of comparison.dimensions) {
      builder.append(`<th scope="col"><code>${escapeHtml(dimension.dimensionId)}</code></th>`);
    }
    builder.append('</tr></thead><tbody>');
    for (const item of config.caseBreakdown) {
      builder.append(
        `<tr><td><code>${escapeHtml(item.caseId)}</code> (${escapeHtml(item.caseVersion)})</td><td>${item.repetitionsObserved.toString(10)}/${item.repetitionsExpected.toString(10)}</td>`,
      );
      for (const dimension of comparison.dimensions) {
        const value = item.dimensions.find((entry) => entry.dimensionId === dimension.dimensionId);
        if (value === undefined) {
          builder.append('<td class="unavailable">Unavailable</td>');
        } else {
          const css = value.value.kind === 'unavailable' ? ' class="unavailable"' : '';
          builder.append(
            `<td${css}>${escapeHtml(formatDimensionValue(value.value, dimension.dimensionId, comparison.scope.currency))}</td>`,
          );
        }
      }
      builder.append('</tr>');
    }
    builder.append('</tbody></table></div>');
  }
  builder.append('</details></section>');
}

function renderLimitationsSection(
  builder: BoundedHtmlBuilder,
  comparison: BenchmarkComparison,
): void {
  builder.append(
    '<section class="panel" aria-labelledby="limitations-heading"><h2 id="limitations-heading">Limitations</h2>',
  );
  if (comparison.limitations.length === 0) {
    builder.append('<p class="empty">No limitations were recorded.</p></section>');
    return;
  }
  builder.append('<div class="cards">');
  for (const limitation of comparison.limitations) {
    const targets =
      limitation.targetIds.length === 0 ? 'Entire comparison' : limitation.targetIds.join(', ');
    builder.append(
      `<article class="card severity-${limitation.severity}"><div class="card-header"><h3><code>${escapeHtml(limitation.code)}</code></h3><span class="badge">${escapeHtml(limitation.severity)}</span></div><p>${escapeHtml(limitation.message)}</p><dl class="facts"><dt>Scope</dt><dd>${escapeHtml(limitation.scope)}</dd><dt>Targets</dt><dd>${escapeHtml(targets)}</dd></dl></article>`,
    );
  }
  builder.append('</div></section>');
}

export function renderBenchmarkComparisonReport(source: BenchmarkComparison): string {
  const comparison = parseBenchmarkComparison(serializeBenchmarkComparison(source));
  const builder = new BoundedHtmlBuilder(LOCAL_REPORT_LIMITS.htmlBytes);
  builder.append(COMPARISON_DOCUMENT_START);
  builder.append(
    `<header><p class="eyebrow">Nexus Lens · local benchmark comparison</p><h1>Configuration tradeoffs, without manufactured winners.</h1><p class="lede">A deterministic, offline comparison of matched benchmark runs across quality, cost, latency, reliability, and human correction. Missing evidence remains explicitly unavailable and Pareto candidates require human review.</p></header><main><section class="summary-grid" aria-label="Comparison summary">`,
  );
  appendSummaryCard(builder, 'Cases matched', comparison.coverage.casesCovered.toString(10));
  appendSummaryCard(
    builder,
    'Comparable candidates',
    `${comparison.coverage.configurationsComparable.toString(10)} / ${comparison.coverage.configurationsDeclared.toString(10)}`,
  );
  appendSummaryCard(
    builder,
    'Non-dominated set',
    comparison.paretoFrontier.nonDominatedConfigurationIds.length.toString(10),
  );
  appendSummaryCard(
    builder,
    'Imported runs',
    `${comparison.coverage.importedCells.toString(10)} / ${comparison.coverage.expectedCells.toString(10)}`,
  );
  builder.append('</section>');

  renderScopeAndProvenance(builder, comparison);
  renderParetoSection(builder, comparison);
  renderComparisonTable(builder, comparison);
  renderGuardrailsSection(builder, comparison);
  renderCaseBreakdownSection(builder, comparison);
  renderLimitationsSection(builder, comparison);

  builder.append(
    '<section class="panel" aria-labelledby="privacy-heading"><h2 id="privacy-heading">Privacy and interpretation</h2><p>This report contains validated benchmark metadata, aggregate metrics, descriptive variability, guardrail outcomes, and Pareto dominance witnesses. It excludes raw case prompts, completions, credentials, source file paths, hostnames, and usernames.</p><p class="review-only">Selection policy: non_dominated_set_only · autoApplied: false. Human review is required before changing any runtime or routing configuration.</p></section></main>',
  );
  builder.append(
    `<footer><p>Generated locally by Nexus Lens comparison report renderer ${COMPARISON_REPORT_RENDERER_VERSION}. No network request, telemetry event, or runtime change is part of report generation.</p></footer></body></html>`,
  );
  return builder.finish();
}

export function renderBenchmarkComparisonReportJsonText(jsonText: string): string {
  return renderBenchmarkComparisonReport(parseBenchmarkComparisonJsonText(jsonText));
}
