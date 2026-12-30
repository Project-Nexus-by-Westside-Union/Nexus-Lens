import {
  computeSuiteDigest,
  parseBenchmarkRunSet,
  parseBenchmarkSuite,
  serializeBenchmarkComparisonJsonText,
  type BenchmarkRunEntry,
  type BenchmarkSuite,
} from '@nexus-lens/benchmark-model';
import {
  computeAnalysisId,
  parseLensAnalysis,
  type LensAnalysis,
  type MetricJson,
} from '@nexus-lens/report-model';
import { describe, expect, it } from 'vitest';

import {
  BENCHMARK_ERROR_CODES,
  compareAvailableMetricValues,
  compareBenchmarkRuns,
  evaluateParetoFrontier,
} from '../src/index.js';

const DIGEST_CASE = 'sha256:' + '1'.repeat(64);
const DIGEST_CFG_A = 'sha256:' + 'a'.repeat(64);
const DIGEST_CFG_B = 'sha256:' + 'b'.repeat(64);
const DIGEST_CFG_C = 'sha256:' + 'c'.repeat(64);
const DIGEST_ANALYZER_CFG = 'sha256:' + '9'.repeat(64);

interface SyntheticRunSpec {
  readonly traceDigestChar: string;
  readonly costMicros?: bigint;
  readonly currency?: string;
  readonly durationMs?: bigint;
  readonly qualityScore?: readonly [bigint, bigint];
  readonly accepted?: boolean;
  readonly corrected?: boolean;
  readonly correctionDurationMs?: bigint;
  readonly includeCorrectionDuration?: boolean;
  readonly analyzerVersion?: string;
  readonly tasksCount?: bigint;
  readonly outcomeType?: string;
  readonly highSeverityFinding?: boolean;
}

function makeAnalysis(spec: SyntheticRunSpec): LensAnalysis {
  const analyzerVersion = spec.analyzerVersion ?? '0.2.0';
  const traceDigest = 'sha256:' + spec.traceDigestChar.repeat(64);
  const ruleSetVersions = ['lens.rules.standard.v0.1'];
  const analysisId = computeAnalysisId({
    traceDigest,
    configurationDigest: DIGEST_ANALYZER_CFG,
    analyzerVersion,
    ruleSetVersions,
  });
  const tasksCount = spec.tasksCount ?? 1n;
  const currency = spec.currency ?? 'USD';
  const outcomeType = spec.outcomeType ?? 'ticket_triaged';
  const accepted = spec.accepted ?? true;
  const corrected = spec.corrected ?? false;
  const [qualityNum, qualityDen] = spec.qualityScore ?? [9n, 10n];
  const includeCorrectionDuration = spec.includeCorrectionDuration ?? true;

  const metrics: MetricJson[] = [
    {
      metricId: 'activity.tasks',
      labels: [],
      value: { kind: 'count', value: tasksCount.toString(10) },
    },
    { metricId: 'activity.tasks_completed', labels: [], value: { kind: 'count', value: '1' } },
    { metricId: 'activity.tasks_failed', labels: [], value: { kind: 'count', value: '0' } },
    {
      metricId: 'duration.task.median_ms',
      labels: [],
      value: { kind: 'duration_ms', value: (spec.durationMs ?? 1200n).toString(10) },
    },
    {
      metricId: 'quality.acceptance_rate',
      labels: [],
      value: { kind: 'ratio', numerator: accepted ? '1' : '0', denominator: '1' },
    },
    {
      metricId: 'quality.correction_rate',
      labels: [],
      value: { kind: 'ratio', numerator: corrected ? '1' : '0', denominator: '1' },
    },
    {
      metricId: 'outcomes.achieved',
      labels: [
        { name: 'outcome_type', value: outcomeType },
        { name: 'unit', value: 'tickets' },
      ],
      value: { kind: 'count', value: accepted ? '1' : '0' },
    },
    {
      metricId: 'quality.outcome_score_average',
      labels: [
        { name: 'outcome_type', value: outcomeType },
        { name: 'unit', value: 'tickets' },
      ],
      value: {
        kind: 'ratio',
        numerator: qualityNum.toString(10),
        denominator: qualityDen.toString(10),
      },
    },
  ];

  if (spec.costMicros !== undefined) {
    metrics.push({
      metricId: 'cost.total',
      labels: [{ name: 'currency', value: currency }],
      value: {
        kind: 'money_micros',
        value: spec.costMicros.toString(10),
        currency,
        pricingVersions: ['pricing.v1'],
      },
    });
  } else {
    metrics.push({
      metricId: 'cost.total',
      labels: [],
      value: { kind: 'unavailable', reasonCode: 'pricing.not_observed' },
    });
  }

  if (includeCorrectionDuration) {
    metrics.push({
      metricId: 'duration.correction.total_ms',
      labels: [],
      value: {
        kind: 'duration_ms',
        value: (spec.correctionDurationMs ?? (corrected ? 400n : 0n)).toString(10),
      },
    });
  }

  metrics.sort((left, right) => {
    const leftId = `${left.metricId}\u0000${left.labels.map((l) => `${l.name}=${l.value}`).join('\u0000')}`;
    const rightId = `${right.metricId}\u0000${right.labels.map((l) => `${l.name}=${l.value}`).join('\u0000')}`;
    return leftId === rightId ? 0 : leftId < rightId ? -1 : 1;
  });

  return parseLensAnalysis({
    schemaVersion: 'lens.analysis.v0.1',
    analysisId,
    analyzerVersion,
    ruleSetVersions,
    traceDigest,
    configurationDigest: DIGEST_ANALYZER_CFG,
    sourceObservedThrough: '2026-09-01T00:10:00Z',
    scope: {
      inputKind: 'canonical_jsonl',
      traceSchemaVersion: 'lens.trace.v0.2',
      redactionPolicyVersion: 'lens.redaction.v0.2',
      eventCount: '10',
      sourceObservedFrom: '2026-09-01T00:00:00Z',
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
        spec.costMicros !== undefined
          ? {
              dimension: 'pricing',
              status: 'complete',
              observed: '1',
              eligible: '1',
              reasonCodes: [],
            }
          : {
              dimension: 'pricing',
              status: 'unavailable',
              observed: '0',
              eligible: '1',
              reasonCodes: ['pricing.not_observed'],
            },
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
    findings: spec.highSeverityFinding
      ? [
          {
            findingId: 'finding-high-1',
            ruleId: 'policy.guardrail_breach',
            ruleVersion: '0.1.0',
            severity: 'high',
            title: 'High severity policy finding',
            observation: 'Synthetic policy breach.',
            evidenceEventIds: ['evt-1'],
            observed: { kind: 'count', value: '1' },
            confidence: 'high',
            recommendation: 'Review policy violation.',
            limitations: [],
            autoApplied: false,
          },
        ]
      : [],
    limitations: [],
  });
}

function makeSuite(overrides: Partial<Record<string, unknown>> = {}): BenchmarkSuite {
  return parseBenchmarkSuite({
    schemaVersion: 'lens.benchmark.suite.v0.1',
    suiteId: 'core-suite',
    suiteVersion: '1.0.0',
    title: 'Core comparison test suite',
    description: 'Fictional suite for benchmark-core verification.',
    provenance: {
      classification: 'synthetic',
      license: 'Apache-2.0',
      sourceDescription: 'Fictional test fixture.',
    },
    allowedTraceSchemaVersions: ['lens.trace.v0.2'],
    currency: 'USD',
    repetitionsPerCase: '2',
    cases: [
      {
        caseId: 'case-001',
        caseVersion: '1.0.0',
        caseDigest: DIGEST_CASE,
        taskClass: 'support_triage',
        difficulty: 'routine',
        provenanceClassification: 'synthetic',
        expectedOutcomeType: 'ticket_triaged',
        expectedUnit: 'tickets',
        expectedQualityScale: '0_to_1',
        graderVersion: 'grader.v1',
        requireCompletion: true,
        requireAcceptance: true,
        requireQuality: true,
      },
    ],
    configurations: [
      {
        configurationId: 'cfg-balanced',
        configurationVersion: '1.0.0',
        candidateConfigurationDigest: DIGEST_CFG_A,
        runtimeId: 'fixture-runtime',
        runtimeVersion: '1.0.0',
        provider: 'fixture-provider',
        model: 'model-small',
        modelVersion: '1.0.0',
        infrastructureClass: 'hosted',
        workflowVersion: 'wf.v1',
        toolCatalogVersion: 'tc.v1',
        contextPolicyVersion: 'ctx.v1',
        cachePolicyVersion: 'cache.v1',
        retryPolicyVersion: 'retry.v1',
        fallbackPolicyVersion: 'fb.v1',
        timeoutPolicyVersion: 'to.v1',
        safetyPolicyVersion: 'safe.v1',
        pricingCurrency: 'USD',
        pricingVersion: 'pricing.v1',
        pricingEffectiveDate: '2026-09-01',
      },
      {
        configurationId: 'cfg-dominated',
        configurationVersion: '1.0.0',
        candidateConfigurationDigest: DIGEST_CFG_B,
        runtimeId: 'fixture-runtime',
        runtimeVersion: '1.0.0',
        provider: 'fixture-provider',
        model: 'model-legacy',
        modelVersion: '1.0.0',
        infrastructureClass: 'hosted',
        workflowVersion: 'wf.v1',
        toolCatalogVersion: 'tc.v1',
        contextPolicyVersion: 'ctx.v1',
        cachePolicyVersion: 'cache.v1',
        retryPolicyVersion: 'retry.v1',
        fallbackPolicyVersion: 'fb.v1',
        timeoutPolicyVersion: 'to.v1',
        safetyPolicyVersion: 'safe.v1',
        pricingCurrency: 'USD',
        pricingVersion: 'pricing.v1',
        pricingEffectiveDate: '2026-09-01',
      },
      {
        configurationId: 'cfg-quality',
        configurationVersion: '1.0.0',
        candidateConfigurationDigest: DIGEST_CFG_C,
        runtimeId: 'fixture-runtime',
        runtimeVersion: '1.0.0',
        provider: 'fixture-provider',
        model: 'model-large',
        modelVersion: '1.0.0',
        infrastructureClass: 'hosted',
        workflowVersion: 'wf.v1',
        toolCatalogVersion: 'tc.v1',
        contextPolicyVersion: 'ctx.v1',
        cachePolicyVersion: 'cache.v1',
        retryPolicyVersion: 'retry.v1',
        fallbackPolicyVersion: 'fb.v1',
        timeoutPolicyVersion: 'to.v1',
        safetyPolicyVersion: 'safe.v1',
        pricingCurrency: 'USD',
        pricingVersion: 'pricing.v1',
        pricingEffectiveDate: '2026-09-01',
      },
    ],
    dimensions: [
      { dimensionId: 'cost_per_accepted_outcome', direction: 'minimize' },
      { dimensionId: 'end_to_end_latency_ms', direction: 'minimize' },
      { dimensionId: 'human_correction_time_ms', direction: 'minimize' },
      { dimensionId: 'quality', direction: 'maximize' },
    ],
    guardrails: [
      {
        guardrailId: 'no-high-findings',
        kind: 'max_findings_by_severity',
        severity: 'high',
        maxCount: '0',
        description: 'Zero high-severity findings allowed.',
      },
    ],
    ...overrides,
  });
}

describe('exact metric comparison and Pareto frontier', () => {
  it('compares exact bigints, rationals, and decimals without floating point', () => {
    const largeA = 9_007_199_254_740_993n;
    const largeB = 9_007_199_254_740_992n;
    expect(
      compareAvailableMetricValues(
        { kind: 'ratio', numerator: largeA, denominator: 1n },
        { kind: 'ratio', numerator: largeB, denominator: 1n },
      ),
    ).toBe(1);
    expect(
      compareAvailableMetricValues(
        { kind: 'ratio', numerator: 1n, denominator: 3n },
        { kind: 'exact_decimal', significand: 33n, scale: 2n, unit: 'score' },
      ),
    ).toBe(1);
    expect(
      compareAvailableMetricValues(
        { kind: 'money_micros', value: 100n, currency: 'USD', pricingVersions: ['p1'] },
        { kind: 'money_micros', value: 100n, currency: 'CAD', pricingVersions: ['p1'] },
      ),
    ).toBeUndefined();
  });

  it('computes exact Pareto dominance, ties, tradeoffs, and order-independent output', () => {
    const suite = makeSuite();
    const suiteDigest = computeSuiteDigest(suite);
    const entries: BenchmarkRunEntry[] = [
      {
        caseId: 'case-001',
        caseVersion: '1.0.0',
        configurationId: 'cfg-balanced',
        configurationVersion: '1.0.0',
        repetition: 1n,
        analysisRef: 'a/r1.json',
        candidateConfigurationDigest: DIGEST_CFG_A,
      },
      {
        caseId: 'case-001',
        caseVersion: '1.0.0',
        configurationId: 'cfg-balanced',
        configurationVersion: '1.0.0',
        repetition: 2n,
        analysisRef: 'a/r2.json',
        candidateConfigurationDigest: DIGEST_CFG_A,
      },
      {
        caseId: 'case-001',
        caseVersion: '1.0.0',
        configurationId: 'cfg-dominated',
        configurationVersion: '1.0.0',
        repetition: 1n,
        analysisRef: 'b/r1.json',
        candidateConfigurationDigest: DIGEST_CFG_B,
      },
      {
        caseId: 'case-001',
        caseVersion: '1.0.0',
        configurationId: 'cfg-dominated',
        configurationVersion: '1.0.0',
        repetition: 2n,
        analysisRef: 'b/r2.json',
        candidateConfigurationDigest: DIGEST_CFG_B,
      },
      {
        caseId: 'case-001',
        caseVersion: '1.0.0',
        configurationId: 'cfg-quality',
        configurationVersion: '1.0.0',
        repetition: 1n,
        analysisRef: 'c/r1.json',
        candidateConfigurationDigest: DIGEST_CFG_C,
      },
      {
        caseId: 'case-001',
        caseVersion: '1.0.0',
        configurationId: 'cfg-quality',
        configurationVersion: '1.0.0',
        repetition: 2n,
        analysisRef: 'c/r2.json',
        candidateConfigurationDigest: DIGEST_CFG_C,
      },
    ];
    const runSet = parseBenchmarkRunSet({
      schemaVersion: 'lens.benchmark.run-set.v0.1',
      suiteDigest,
      entries: entries.map((item) => ({ ...item, repetition: item.repetition.toString(10) })),
    });

    const artifacts = [
      {
        entry: entries[0]!,
        analysis: makeAnalysis({
          traceDigestChar: '1',
          costMicros: 1000n,
          durationMs: 500n,
          qualityScore: [8n, 10n],
          correctionDurationMs: 200n,
        }),
      },
      {
        entry: entries[1]!,
        analysis: makeAnalysis({
          traceDigestChar: '2',
          costMicros: 1200n,
          durationMs: 600n,
          qualityScore: [8n, 10n],
          correctionDurationMs: 200n,
        }),
      },
      {
        entry: entries[2]!,
        analysis: makeAnalysis({
          traceDigestChar: '3',
          costMicros: 3000n,
          durationMs: 1500n,
          qualityScore: [7n, 10n],
          correctionDurationMs: 800n,
        }),
      },
      {
        entry: entries[3]!,
        analysis: makeAnalysis({
          traceDigestChar: '4',
          costMicros: 3200n,
          durationMs: 1600n,
          qualityScore: [7n, 10n],
          correctionDurationMs: 800n,
        }),
      },
      {
        entry: entries[4]!,
        analysis: makeAnalysis({
          traceDigestChar: '5',
          costMicros: 2500n,
          durationMs: 1200n,
          qualityScore: [95n, 100n],
          correctionDurationMs: 0n,
        }),
      },
      {
        entry: entries[5]!,
        analysis: makeAnalysis({
          traceDigestChar: '6',
          costMicros: 2500n,
          durationMs: 1300n,
          qualityScore: [95n, 100n],
          correctionDurationMs: 0n,
        }),
      },
    ];

    const forward = compareBenchmarkRuns(suite, runSet, artifacts);
    const reversed = compareBenchmarkRuns(suite, runSet, [...artifacts].reverse());

    expect(serializeBenchmarkComparisonJsonText(forward)).toBe(
      serializeBenchmarkComparisonJsonText(reversed),
    );
    expect(forward.paretoFrontier).toMatchObject({
      comparableConfigurations: ['cfg-balanced', 'cfg-dominated', 'cfg-quality'],
      nonDominatedConfigurationIds: ['cfg-balanced', 'cfg-quality'],
      dominatedConfigurationIds: ['cfg-dominated'],
      ineligibleConfigurationIds: [],
      selectionPolicy: 'non_dominated_set_only',
      autoApplied: false,
    });

    const dominated = forward.configurations.find(
      (item) => item.configurationId === 'cfg-dominated',
    );
    expect(dominated?.dominatedBy).toEqual(['cfg-balanced', 'cfg-quality']);
    expect(dominated?.dominanceWitnesses).toHaveLength(2);
  });

  it('marks configurations ineligible when guardrails fail or older analyses lack correction duration', () => {
    const suite = makeSuite();
    const suiteDigest = computeSuiteDigest(suite);
    const entries: BenchmarkRunEntry[] = [];
    for (const config of suite.configurations) {
      for (const repetition of [1n, 2n]) {
        entries.push({
          caseId: 'case-001',
          caseVersion: '1.0.0',
          configurationId: config.configurationId,
          configurationVersion: '1.0.0',
          repetition,
          analysisRef: `${config.configurationId}/r${repetition}.json`,
          candidateConfigurationDigest: config.candidateConfigurationDigest,
        });
      }
    }
    const runSet = parseBenchmarkRunSet({
      schemaVersion: 'lens.benchmark.run-set.v0.1',
      suiteDigest,
      entries: entries.map((item) => ({ ...item, repetition: item.repetition.toString(10) })),
    });

    const artifacts = entries.map((entry, index) => ({
      entry,
      analysis: makeAnalysis({
        traceDigestChar: String(index + 1),
        analyzerVersion: '0.1.0',
        includeCorrectionDuration: false,
        costMicros: 1000n,
        highSeverityFinding: entry.configurationId === 'cfg-balanced',
      }),
    }));

    const comparison = compareBenchmarkRuns(suite, runSet, artifacts);
    expect(comparison.paretoFrontier.ineligibleConfigurationIds).toEqual([
      'cfg-balanced',
      'cfg-dominated',
      'cfg-quality',
    ]);
    const balanced = comparison.configurations.find(
      (item) => item.configurationId === 'cfg-balanced',
    );
    expect(balanced?.eligibilityReasons).toContain(
      'dimension.human_correction_time_ms.unavailable',
    );
    expect(balanced?.eligibilityReasons).toContain('guardrail.no-high-findings.failed');
  });

  it('rejects matrix mismatches, mixed analyzer versions, task cardinality > 1, and outcome mismatches', () => {
    const suite = makeSuite({ repetitionsPerCase: '1' });
    const suiteDigest = computeSuiteDigest(suite);
    const validEntries: BenchmarkRunEntry[] = suite.configurations.map((config) => ({
      caseId: 'case-001',
      caseVersion: '1.0.0',
      configurationId: config.configurationId,
      configurationVersion: '1.0.0',
      repetition: 1n,
      analysisRef: `${config.configurationId}/r1.json`,
      candidateConfigurationDigest: config.candidateConfigurationDigest,
    }));

    // Missing cell
    const incompleteRunSet = parseBenchmarkRunSet({
      schemaVersion: 'lens.benchmark.run-set.v0.1',
      suiteDigest,
      entries: validEntries
        .slice(0, 2)
        .map((item) => ({ ...item, repetition: item.repetition.toString(10) })),
    });
    expect(() => compareBenchmarkRuns(suite, incompleteRunSet, [])).toThrowError(
      expect.objectContaining({ code: BENCHMARK_ERROR_CODES.matrixMismatch }),
    );

    const fullRunSet = parseBenchmarkRunSet({
      schemaVersion: 'lens.benchmark.run-set.v0.1',
      suiteDigest,
      entries: validEntries.map((item) => ({ ...item, repetition: item.repetition.toString(10) })),
    });

    // Mixed analyzer versions
    expect(() =>
      compareBenchmarkRuns(
        suite,
        fullRunSet,
        validEntries.map((entry, index) => ({
          entry,
          analysis: makeAnalysis({
            traceDigestChar: String(index + 1),
            analyzerVersion: index === 0 ? '0.2.0' : '0.1.0',
            costMicros: 100n,
          }),
        })),
      ),
    ).toThrowError(expect.objectContaining({ code: BENCHMARK_ERROR_CODES.analysisIncompatible }));

    // Task cardinality > 1
    expect(() =>
      compareBenchmarkRuns(
        suite,
        fullRunSet,
        validEntries.map((entry, index) => ({
          entry,
          analysis: makeAnalysis({
            traceDigestChar: String(index + 1),
            tasksCount: index === 0 ? 2n : 1n,
            costMicros: 100n,
          }),
        })),
      ),
    ).toThrowError(
      expect.objectContaining({ code: BENCHMARK_ERROR_CODES.taskCardinalityMismatch }),
    );

    // Mismatched outcome type
    expect(() =>
      compareBenchmarkRuns(
        suite,
        fullRunSet,
        validEntries.map((entry, index) => ({
          entry,
          analysis: makeAnalysis({
            traceDigestChar: String(index + 1),
            outcomeType: index === 0 ? 'wrong_outcome' : 'ticket_triaged',
            costMicros: 100n,
          }),
        })),
      ),
    ).toThrowError(expect.objectContaining({ code: BENCHMARK_ERROR_CODES.outcomeMismatch }));
  });

  it('keeps exact ties mutually non-dominated and never lets ineligible candidates dominate', () => {
    const dim = (value: bigint) => ({
      dimensionId: 'end_to_end_latency_ms' as const,
      direction: 'minimize' as const,
      value: { kind: 'duration_ms' as const, value },
      uncertainty: {
        eligibleSamples: 1n,
        unavailableSamples: 0n,
        caseCoverage: { observed: 1n, expected: 1n },
        repetitionCoverage: { observed: 1n, expected: 1n },
        inferentialConfidenceInterval: {
          status: 'unavailable' as const,
          reasonCode: 'inference.method_not_approved' as const,
        },
      },
    });
    const result = evaluateParetoFrontier(
      [
        { configurationId: 'cfg-ineligible-fast', eligible: false, dimensions: [dim(10n)] },
        { configurationId: 'cfg-tie-1', eligible: true, dimensions: [dim(100n)] },
        { configurationId: 'cfg-tie-2', eligible: true, dimensions: [dim(100n)] },
      ],
      [{ dimensionId: 'end_to_end_latency_ms', direction: 'minimize' }],
    );
    expect(result.nonDominatedConfigurationIds).toEqual(['cfg-tie-1', 'cfg-tie-2']);
    expect(result.ineligibleConfigurationIds).toEqual(['cfg-ineligible-fast']);
    expect(result.dominatedConfigurationIds).toEqual([]);
  });
});
