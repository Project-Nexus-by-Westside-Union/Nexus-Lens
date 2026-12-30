import { createHash } from 'node:crypto';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  computeSuiteDigest,
  parseBenchmarkRunSet,
  parseBenchmarkSuite,
  serializeBenchmarkRunSetJsonText,
  serializeBenchmarkSuiteJsonText,
} from '../packages/benchmark-model/dist/index.js';
import {
  computeAnalysisId,
  parseLensAnalysis,
  serializeLensAnalysisJsonText,
} from '../packages/report-model/dist/index.js';

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const targetRoot = resolve(repositoryRoot, 'examples/benchmarks/fictional-support-triage');
const analysesRoot = join(targetRoot, 'analyses');

function sha256(input) {
  return 'sha256:' + createHash('sha256').update(input, 'utf8').digest('hex');
}

const ANALYZER_CONFIG_DIGEST = sha256('nexus-lens-fictional-analyzer-config-v0.2');

const CASE_DEFS = [
  { id: 'case-001', taskClass: 'billing_inquiry', difficulty: 'routine' },
  { id: 'case-002', taskClass: 'account_access', difficulty: 'routine' },
  { id: 'case-003', taskClass: 'webhook_failure', difficulty: 'moderate' },
  { id: 'case-004', taskClass: 'plan_upgrade', difficulty: 'routine' },
  { id: 'case-005', taskClass: 'invoice_discrepancy', difficulty: 'moderate' },
  { id: 'case-006', taskClass: 'sso_configuration', difficulty: 'complex' },
  { id: 'case-007', taskClass: 'rate_limit_triage', difficulty: 'moderate' },
  { id: 'case-008', taskClass: 'data_export_request', difficulty: 'complex' },
  { id: 'case-009', taskClass: 'audit_log_lookup', difficulty: 'routine' },
  { id: 'case-010', taskClass: 'incident_escalation', difficulty: 'complex' },
];

const CONFIG_DEFS = [
  {
    id: 'cfg-economical-fast',
    model: 'fictional-model-mini-v2',
    infrastructureClass: 'hosted',
    baseCostMicros: 1_250,
    baseDurationMs: 680,
    baseQualityPct: 87,
    correctionEvery: 5,
    correctionMs: 900,
  },
  {
    id: 'cfg-legacy-baseline',
    model: 'fictional-model-legacy-v1',
    infrastructureClass: 'hosted',
    baseCostMicros: 3_400,
    baseDurationMs: 1_850,
    baseQualityPct: 82,
    correctionEvery: 3,
    correctionMs: 2_400,
  },
  {
    id: 'cfg-quality-focused',
    model: 'fictional-model-pro-v2',
    infrastructureClass: 'hosted',
    baseCostMicros: 2_700,
    baseDurationMs: 1_350,
    baseQualityPct: 96,
    correctionEvery: 0,
    correctionMs: 0,
  },
];

function buildAnalysis(cfg, caseIndex, rep) {
  const traceDigest = sha256(`fictional-trace:${cfg.id}:case-${caseIndex + 1}:rep-${rep}`);
  const ruleSetVersions = ['lens.rules.standard.v0.1'];
  const analysisId = computeAnalysisId({
    traceDigest,
    configurationDigest: ANALYZER_CONFIG_DIGEST,
    analyzerVersion: '0.2.0',
    ruleSetVersions,
  });

  const costMicros = cfg.baseCostMicros + caseIndex * 45 + (rep - 1) * 30;
  const durationMs = cfg.baseDurationMs + caseIndex * 35 + (rep - 1) * 40;
  const qualityPct = Math.min(100, cfg.baseQualityPct + ((caseIndex + rep) % 3) - 1);
  const corrected = cfg.correctionEvery > 0 && (caseIndex + rep) % cfg.correctionEvery === 0;
  const correctionMs = corrected ? cfg.correctionMs + caseIndex * 40 : 0;

  const metrics = [
    { metricId: 'activity.tasks', labels: [], value: { kind: 'count', value: '1' } },
    { metricId: 'activity.tasks_completed', labels: [], value: { kind: 'count', value: '1' } },
    { metricId: 'activity.tasks_failed', labels: [], value: { kind: 'count', value: '0' } },
    {
      metricId: 'cost.total',
      labels: [{ name: 'currency', value: 'USD' }],
      value: {
        kind: 'money_micros',
        value: String(costMicros),
        currency: 'USD',
        pricingVersions: ['fictional.pricing.2026-09'],
      },
    },
    {
      metricId: 'duration.correction.total_ms',
      labels: [],
      value: { kind: 'duration_ms', value: String(correctionMs) },
    },
    {
      metricId: 'duration.task.median_ms',
      labels: [],
      value: { kind: 'duration_ms', value: String(durationMs) },
    },
    {
      metricId: 'outcomes.achieved',
      labels: [
        { name: 'outcome_type', value: 'support_ticket_triaged' },
        { name: 'unit', value: 'tickets' },
      ],
      value: { kind: 'count', value: '1' },
    },
    {
      metricId: 'quality.acceptance_rate',
      labels: [],
      value: { kind: 'ratio', numerator: '1', denominator: '1' },
    },
    {
      metricId: 'quality.correction_rate',
      labels: [],
      value: { kind: 'ratio', numerator: corrected ? '1' : '0', denominator: '1' },
    },
    {
      metricId: 'quality.outcome_score_average',
      labels: [
        { name: 'outcome_type', value: 'support_ticket_triaged' },
        { name: 'unit', value: 'tickets' },
      ],
      value: { kind: 'ratio', numerator: String(qualityPct), denominator: '100' },
    },
  ];

  const analysis = parseLensAnalysis({
    schemaVersion: 'lens.analysis.v0.1',
    analysisId,
    analyzerVersion: '0.2.0',
    ruleSetVersions,
    traceDigest,
    configurationDigest: ANALYZER_CONFIG_DIGEST,
    sourceObservedThrough: `2026-09-13T00:${String(caseIndex).padStart(2, '0')}:0${rep}Z`,
    scope: {
      inputKind: 'canonical_jsonl',
      traceSchemaVersion: 'lens.trace.v0.2',
      redactionPolicyVersion: 'lens.redaction.v0.2',
      eventCount: '10',
      sourceObservedFrom: `2026-09-13T00:${String(caseIndex).padStart(2, '0')}:00Z`,
    },
    completeness: {
      dimensions: [
        {
          dimension: 'lifecycle',
          status: 'complete',
          observed: '1',
          eligible: '1',
          reasonCodes: [],
        },
        { dimension: 'usage', status: 'complete', observed: '1', eligible: '1', reasonCodes: [] },
        { dimension: 'pricing', status: 'complete', observed: '1', eligible: '1', reasonCodes: [] },
        {
          dimension: 'outcomes',
          status: 'complete',
          observed: '1',
          eligible: '1',
          reasonCodes: [],
        },
        { dimension: 'quality', status: 'complete', observed: '1', eligible: '1', reasonCodes: [] },
        { dimension: 'routing', status: 'complete', observed: '1', eligible: '1', reasonCodes: [] },
      ],
    },
    metrics: { items: metrics },
    findings: [],
    limitations: [],
  });

  return serializeLensAnalysisJsonText(analysis) + '\n';
}

async function main() {
  await rm(analysesRoot, { recursive: true, force: true });
  await mkdir(analysesRoot, { recursive: true });

  const suite = parseBenchmarkSuite({
    schemaVersion: 'lens.benchmark.suite.v0.1',
    suiteId: 'fictional-support-triage-v1',
    suiteVersion: '1.0.0',
    title: 'Fictional support triage benchmark suite',
    description:
      'Synthetic ten-case, three-configuration benchmark illustrating exact Pareto tradeoffs across quality, cost, latency, and human correction time.',
    provenance: {
      classification: 'synthetic',
      license: 'Apache-2.0',
      sourceDescription:
        'Wholly fictional synthetic dataset generated deterministically for Nexus Lens Phase 3 verification.',
    },
    allowedTraceSchemaVersions: ['lens.trace.v0.2'],
    currency: 'USD',
    repetitionsPerCase: '3',
    cases: CASE_DEFS.map((item) => ({
      caseId: item.id,
      caseVersion: '1.0.0',
      caseDigest: sha256(`fictional-case-definition:${item.id}:1.0.0`),
      taskClass: item.taskClass,
      difficulty: item.difficulty,
      provenanceClassification: 'synthetic',
      expectedOutcomeType: 'support_ticket_triaged',
      expectedUnit: 'tickets',
      expectedQualityScale: '0_to_1',
      graderVersion: 'fictional.grader.v1',
      requireCompletion: true,
      requireAcceptance: true,
      requireQuality: true,
    })),
    configurations: CONFIG_DEFS.map((cfg) => ({
      configurationId: cfg.id,
      configurationVersion: '1.0.0',
      candidateConfigurationDigest: sha256(`fictional-candidate:${cfg.id}:1.0.0`),
      runtimeId: 'fictional-runtime',
      runtimeVersion: '1.0.0',
      provider: 'fictional-provider',
      model: cfg.model,
      modelVersion: '1.0.0',
      infrastructureClass: cfg.infrastructureClass,
      workflowVersion: 'workflow.v1',
      toolCatalogVersion: 'tools.v1',
      contextPolicyVersion: 'context.v1',
      cachePolicyVersion: 'cache.v1',
      retryPolicyVersion: 'retry.v1',
      fallbackPolicyVersion: 'fallback.v1',
      timeoutPolicyVersion: 'timeout.v1',
      safetyPolicyVersion: 'safety.v1',
      pricingCurrency: 'USD',
      pricingVersion: 'fictional.pricing.2026-09',
      pricingEffectiveDate: '2026-09-01',
    })),
    dimensions: [
      { dimensionId: 'acceptance_rate', direction: 'maximize' },
      { dimensionId: 'completion_rate', direction: 'maximize' },
      { dimensionId: 'cost_per_accepted_outcome', direction: 'minimize' },
      { dimensionId: 'end_to_end_latency_ms', direction: 'minimize' },
      { dimensionId: 'human_correction_rate', direction: 'minimize' },
      {
        dimensionId: 'human_correction_time_ms',
        direction: 'minimize',
        denominatorKind: 'accepted_outcomes',
      },
      { dimensionId: 'quality', direction: 'maximize' },
    ],
    guardrails: [
      {
        guardrailId: 'min-quality-080',
        kind: 'min_dimension',
        dimensionId: 'quality',
        threshold: { kind: 'ratio', numerator: '80', denominator: '100' },
        description: 'Require at least 80% average outcome quality across all matched cases.',
      },
      {
        guardrailId: 'zero-high-findings',
        kind: 'max_findings_by_severity',
        severity: 'high',
        maxCount: '0',
        description: 'Forbid high-severity findings on any benchmark run.',
      },
    ],
  });

  const suiteDigest = computeSuiteDigest(suite);
  const runEntries = [];

  for (const cfg of CONFIG_DEFS) {
    const cfgDir = join(analysesRoot, cfg.id);
    await mkdir(cfgDir, { recursive: true });
    for (let caseIndex = 0; caseIndex < CASE_DEFS.length; caseIndex += 1) {
      const caseDef = CASE_DEFS[caseIndex];
      for (let rep = 1; rep <= 3; rep += 1) {
        const ref = `analyses/${cfg.id}/${caseDef.id}-r${rep}.json`;
        await writeFile(join(targetRoot, ref), buildAnalysis(cfg, caseIndex, rep), 'utf8');
        runEntries.push({
          caseId: caseDef.id,
          caseVersion: '1.0.0',
          configurationId: cfg.id,
          configurationVersion: '1.0.0',
          repetition: String(rep),
          analysisRef: ref,
          candidateConfigurationDigest: sha256(`fictional-candidate:${cfg.id}:1.0.0`),
        });
      }
    }
  }

  const runSet = parseBenchmarkRunSet({
    schemaVersion: 'lens.benchmark.run-set.v0.1',
    suiteDigest,
    entries: runEntries,
  });

  await writeFile(
    join(targetRoot, 'suite.json'),
    JSON.stringify(JSON.parse(serializeBenchmarkSuiteJsonText(suite)), null, 2) + '\n',
    'utf8',
  );
  await writeFile(
    join(targetRoot, 'run-set.json'),
    JSON.stringify(JSON.parse(serializeBenchmarkRunSetJsonText(runSet)), null, 2) + '\n',
    'utf8',
  );
  process.stdout.write(
    `Generated fictional benchmark suite (${CASE_DEFS.length} cases, ${CONFIG_DEFS.length} configs, ${runEntries.length} analyses).\n`,
  );
}

await main();
