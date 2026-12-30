import { describe, expect, it } from 'vitest';

import {
  BENCHMARK_MODEL_LIMITS,
  computeComparisonId,
  computeRunSetDigest,
  computeSuiteDigest,
  isSafeRelativeAnalysisRef,
  parseBenchmarkComparison,
  parseBenchmarkRunSet,
  parseBenchmarkSuite,
  safeParseBenchmarkComparison,
  safeParseBenchmarkRunSet,
  safeParseBenchmarkSuite,
  serializeBenchmarkComparisonJsonText,
  serializeBenchmarkRunSetJsonText,
  serializeBenchmarkSuiteJsonText,
  type BenchmarkComparison,
  type BenchmarkRunSet,
  type BenchmarkSuite,
} from '../src/index.js';

const DIGEST_A = 'sha256:' + 'a'.repeat(64);
const DIGEST_B = 'sha256:' + 'b'.repeat(64);
const DIGEST_C = 'sha256:' + 'c'.repeat(64);
const DIGEST_D = 'sha256:' + 'd'.repeat(64);

function sampleSuite(): BenchmarkSuite {
  return parseBenchmarkSuite({
    schemaVersion: 'lens.benchmark.suite.v0.1',
    suiteId: 'fixture-suite',
    suiteVersion: '1.0.0',
    title: 'Fictional support triage benchmark',
    description: 'Synthetic suite for contract verification.',
    provenance: {
      classification: 'synthetic',
      license: 'Apache-2.0',
      sourceDescription: 'Fictional synthetic fixture created for contract testing.',
    },
    allowedTraceSchemaVersions: ['lens.trace.v0.2'],
    currency: 'USD',
    repetitionsPerCase: '2',
    cases: [
      {
        caseId: 'case-001',
        caseVersion: '1.0.0',
        caseDigest: DIGEST_A,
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
        configurationId: 'cfg-alpha',
        configurationVersion: '1.0.0',
        candidateConfigurationDigest: DIGEST_B,
        runtimeId: 'fixture-runtime',
        runtimeVersion: '1.0.0',
        provider: 'fixture-provider',
        model: 'fixture-model-small',
        modelVersion: '1.0.0',
        infrastructureClass: 'hosted',
        workflowVersion: 'workflow.v1',
        toolCatalogVersion: 'tools.v1',
        contextPolicyVersion: 'context.v1',
        cachePolicyVersion: 'cache.v1',
        retryPolicyVersion: 'retry.v1',
        fallbackPolicyVersion: 'fallback.v1',
        timeoutPolicyVersion: 'timeout.v1',
        safetyPolicyVersion: 'safety.v1',
        pricingCurrency: 'USD',
        pricingVersion: 'pricing.v1',
        pricingEffectiveDate: '2026-09-01',
      },
      {
        configurationId: 'cfg-beta',
        configurationVersion: '1.0.0',
        candidateConfigurationDigest: DIGEST_C,
        runtimeId: 'fixture-runtime',
        runtimeVersion: '1.0.0',
        provider: 'fixture-provider',
        model: 'fixture-model-large',
        modelVersion: '1.0.0',
        infrastructureClass: 'hosted',
        workflowVersion: 'workflow.v1',
        toolCatalogVersion: 'tools.v1',
        contextPolicyVersion: 'context.v1',
        cachePolicyVersion: 'cache.v1',
        retryPolicyVersion: 'retry.v1',
        fallbackPolicyVersion: 'fallback.v1',
        timeoutPolicyVersion: 'timeout.v1',
        safetyPolicyVersion: 'safety.v1',
        pricingCurrency: 'USD',
        pricingVersion: 'pricing.v1',
        pricingEffectiveDate: '2026-09-01',
      },
    ],
    dimensions: [
      { dimensionId: 'cost_per_accepted_outcome', direction: 'minimize' },
      { dimensionId: 'quality', direction: 'maximize' },
    ],
    guardrails: [
      {
        guardrailId: 'min-quality',
        kind: 'min_dimension',
        dimensionId: 'quality',
        threshold: { kind: 'ratio', numerator: '7', denominator: '10' },
        description: 'Minimum acceptable average quality score.',
      },
    ],
  });
}

function sampleRunSet(suiteDigest: string): BenchmarkRunSet {
  return parseBenchmarkRunSet({
    schemaVersion: 'lens.benchmark.run-set.v0.1',
    suiteDigest,
    entries: [
      {
        caseId: 'case-001',
        caseVersion: '1.0.0',
        configurationId: 'cfg-alpha',
        configurationVersion: '1.0.0',
        repetition: '1',
        analysisRef: 'analyses/cfg-alpha/case-001-r1.json',
        candidateConfigurationDigest: DIGEST_B,
      },
      {
        caseId: 'case-001',
        caseVersion: '1.0.0',
        configurationId: 'cfg-alpha',
        configurationVersion: '1.0.0',
        repetition: '2',
        analysisRef: 'analyses/cfg-alpha/case-001-r2.json',
        candidateConfigurationDigest: DIGEST_B,
      },
    ],
  });
}

function sampleComparison(suiteDigest: string, runSetDigest: string): BenchmarkComparison {
  const comparisonId = computeComparisonId({
    suiteDigest,
    runSetDigest,
    comparatorVersion: '0.2.0',
  });
  return parseBenchmarkComparison({
    schemaVersion: 'lens.benchmark.comparison.v0.1',
    comparisonId,
    comparatorVersion: '0.2.0',
    suiteId: 'fixture-suite',
    suiteVersion: '1.0.0',
    suiteDigest,
    runSetDigest,
    sourceObservedThrough: '2026-09-01T00:05:00Z',
    scope: {
      suiteTitle: 'Fictional support triage benchmark',
      suiteClassification: 'synthetic',
      allowedTraceSchemaVersions: ['lens.trace.v0.2'],
      traceSchemaVersion: 'lens.trace.v0.2',
      analyzerVersion: '0.2.0',
      analysisConfigurationDigest: DIGEST_D,
      ruleSetVersions: ['lens.rules.standard.v0.1'],
      redactionPolicyVersion: 'lens.redaction.v0.2',
      currency: 'USD',
      declaredCases: '1',
      declaredConfigurations: '2',
      repetitionsPerCase: '2',
      totalExpectedRuns: '4',
      importedRuns: '4',
    },
    coverage: {
      casesDeclared: '1',
      casesCovered: '1',
      configurationsDeclared: '2',
      configurationsComparable: '2',
      expectedCells: '4',
      importedCells: '4',
      completeMatrix: true,
    },
    dimensions: [
      { dimensionId: 'cost_per_accepted_outcome', direction: 'minimize' },
      { dimensionId: 'quality', direction: 'maximize' },
    ],
    configurations: [
      {
        configurationId: 'cfg-alpha',
        configurationVersion: '1.0.0',
        candidateConfigurationDigest: DIGEST_B,
        runtimeId: 'fixture-runtime',
        model: 'fixture-model-small',
        infrastructureClass: 'hosted',
        pricingCurrency: 'USD',
        pricingVersions: ['pricing.v1'],
        eligible: true,
        eligibilityReasons: [],
        coverage: {
          casesObserved: '1',
          casesDeclared: '1',
          repetitionsObserved: '2',
          repetitionsExpected: '2',
        },
        dimensions: [
          {
            dimensionId: 'cost_per_accepted_outcome',
            direction: 'minimize',
            value: { kind: 'ratio', numerator: '100', denominator: '1' },
            currency: 'USD',
            pricingVersions: ['pricing.v1'],
            uncertainty: {
              eligibleSamples: '2',
              unavailableSamples: '0',
              caseCoverage: { observed: '1', expected: '1' },
              repetitionCoverage: { observed: '2', expected: '2' },
              inferentialConfidenceInterval: {
                status: 'unavailable',
                reasonCode: 'inference.method_not_approved',
              },
            },
          },
          {
            dimensionId: 'quality',
            direction: 'maximize',
            value: { kind: 'ratio', numerator: '8', denominator: '10' },
            uncertainty: {
              eligibleSamples: '2',
              unavailableSamples: '0',
              caseCoverage: { observed: '1', expected: '1' },
              repetitionCoverage: { observed: '2', expected: '2' },
              inferentialConfidenceInterval: {
                status: 'unavailable',
                reasonCode: 'inference.method_not_approved',
              },
            },
          },
        ],
        caseBreakdown: [
          {
            caseId: 'case-001',
            caseVersion: '1.0.0',
            repetitionsObserved: '2',
            repetitionsExpected: '2',
            dimensions: [
              {
                dimensionId: 'cost_per_accepted_outcome',
                value: { kind: 'ratio', numerator: '100', denominator: '1' },
              },
              {
                dimensionId: 'quality',
                value: { kind: 'ratio', numerator: '8', denominator: '10' },
              },
            ],
          },
        ],
        guardrails: [
          {
            guardrailId: 'min-quality',
            kind: 'min_dimension',
            passed: true,
            observed: { kind: 'ratio', numerator: '8', denominator: '10' },
          },
        ],
        paretoStatus: 'non_dominated',
        dominatedBy: [],
        dominanceWitnesses: [],
      },
      {
        configurationId: 'cfg-beta',
        configurationVersion: '1.0.0',
        candidateConfigurationDigest: DIGEST_C,
        runtimeId: 'fixture-runtime',
        model: 'fixture-model-large',
        infrastructureClass: 'hosted',
        pricingCurrency: 'USD',
        pricingVersions: ['pricing.v1'],
        eligible: true,
        eligibilityReasons: [],
        coverage: {
          casesObserved: '1',
          casesDeclared: '1',
          repetitionsObserved: '2',
          repetitionsExpected: '2',
        },
        dimensions: [
          {
            dimensionId: 'cost_per_accepted_outcome',
            direction: 'minimize',
            value: { kind: 'ratio', numerator: '200', denominator: '1' },
            currency: 'USD',
            pricingVersions: ['pricing.v1'],
            uncertainty: {
              eligibleSamples: '2',
              unavailableSamples: '0',
              caseCoverage: { observed: '1', expected: '1' },
              repetitionCoverage: { observed: '2', expected: '2' },
              inferentialConfidenceInterval: {
                status: 'unavailable',
                reasonCode: 'inference.method_not_approved',
              },
            },
          },
          {
            dimensionId: 'quality',
            direction: 'maximize',
            value: { kind: 'ratio', numerator: '9', denominator: '10' },
            uncertainty: {
              eligibleSamples: '2',
              unavailableSamples: '0',
              caseCoverage: { observed: '1', expected: '1' },
              repetitionCoverage: { observed: '2', expected: '2' },
              inferentialConfidenceInterval: {
                status: 'unavailable',
                reasonCode: 'inference.method_not_approved',
              },
            },
          },
        ],
        caseBreakdown: [
          {
            caseId: 'case-001',
            caseVersion: '1.0.0',
            repetitionsObserved: '2',
            repetitionsExpected: '2',
            dimensions: [
              {
                dimensionId: 'cost_per_accepted_outcome',
                value: { kind: 'ratio', numerator: '200', denominator: '1' },
              },
              {
                dimensionId: 'quality',
                value: { kind: 'ratio', numerator: '9', denominator: '10' },
              },
            ],
          },
        ],
        guardrails: [
          {
            guardrailId: 'min-quality',
            kind: 'min_dimension',
            passed: true,
            observed: { kind: 'ratio', numerator: '9', denominator: '10' },
          },
        ],
        paretoStatus: 'non_dominated',
        dominatedBy: [],
        dominanceWitnesses: [],
      },
    ],
    paretoFrontier: {
      comparableConfigurations: ['cfg-alpha', 'cfg-beta'],
      nonDominatedConfigurationIds: ['cfg-alpha', 'cfg-beta'],
      dominatedConfigurationIds: [],
      ineligibleConfigurationIds: [],
      selectionPolicy: 'non_dominated_set_only',
      autoApplied: false,
    },
    limitations: [],
  });
}

describe('benchmark-model contracts and deterministic identities', () => {
  it('round-trips valid suite, run-set, and comparison artifacts identically', () => {
    const suite = sampleSuite();
    const suiteDigest = computeSuiteDigest(suite);
    const runSet = sampleRunSet(suiteDigest);
    const runSetDigest = computeRunSetDigest([
      {
        caseId: 'case-001',
        caseVersion: '1.0.0',
        configurationId: 'cfg-alpha',
        configurationVersion: '1.0.0',
        candidateConfigurationDigest: DIGEST_B,
        repetition: 1n,
        analysisId: DIGEST_A,
        traceDigest: DIGEST_B,
        analysisConfigurationDigest: DIGEST_D,
        analyzerVersion: '0.2.0',
        ruleSetVersions: ['lens.rules.standard.v0.1'],
      },
    ]);
    const comparison = sampleComparison(suiteDigest, runSetDigest);

    expect(
      serializeBenchmarkSuiteJsonText(
        parseBenchmarkSuite(JSON.parse(serializeBenchmarkSuiteJsonText(suite))),
      ),
    ).toBe(serializeBenchmarkSuiteJsonText(suite));
    expect(
      serializeBenchmarkRunSetJsonText(
        parseBenchmarkRunSet(JSON.parse(serializeBenchmarkRunSetJsonText(runSet))),
      ),
    ).toBe(serializeBenchmarkRunSetJsonText(runSet));
    expect(
      serializeBenchmarkComparisonJsonText(
        parseBenchmarkComparison(JSON.parse(serializeBenchmarkComparisonJsonText(comparison))),
      ),
    ).toBe(serializeBenchmarkComparisonJsonText(comparison));
  });

  it('rejects reversed dimension directions and invalid denominatorKind usage', () => {
    const suite = JSON.parse(serializeBenchmarkSuiteJsonText(sampleSuite())) as Record<
      string,
      unknown
    >;
    suite.dimensions = [{ dimensionId: 'quality', direction: 'minimize' }];
    expect(safeParseBenchmarkSuite(suite).success).toBe(false);

    suite.dimensions = [
      { dimensionId: 'quality', direction: 'maximize', denominatorKind: 'accepted_outcomes' },
    ];
    expect(safeParseBenchmarkSuite(suite).success).toBe(false);
  });

  it('rejects unsafe analysisRef values', () => {
    expect(isSafeRelativeAnalysisRef('analyses/cfg-a/run-1.json')).toBe(true);
    expect(isSafeRelativeAnalysisRef('/etc/passwd')).toBe(false);
    expect(isSafeRelativeAnalysisRef('../escape.json')).toBe(false);
    expect(isSafeRelativeAnalysisRef('analyses/./run.json')).toBe(false);
    expect(isSafeRelativeAnalysisRef('analyses//run.json')).toBe(false);
    expect(isSafeRelativeAnalysisRef('analyses\\run.json')).toBe(false);
    expect(isSafeRelativeAnalysisRef('file:///tmp/run.json')).toBe(false);
    expect(isSafeRelativeAnalysisRef('analyses/run.json\u0000')).toBe(false);
    expect(isSafeRelativeAnalysisRef('analyses/')).toBe(false);
    expect(isSafeRelativeAnalysisRef('')).toBe(false);

    const suiteDigest = computeSuiteDigest(sampleSuite());
    const badRunSet = JSON.parse(serializeBenchmarkRunSetJsonText(sampleRunSet(suiteDigest))) as {
      entries: Array<Record<string, unknown>>;
    };
    badRunSet.entries[0]!.analysisRef = '../outside.json';
    expect(safeParseBenchmarkRunSet(badRunSet).success).toBe(false);
  });

  it('computes runSetDigest independent of input ordering and local filesystem paths', () => {
    const entryA = {
      caseId: 'case-001',
      caseVersion: '1.0.0',
      configurationId: 'cfg-alpha',
      configurationVersion: '1.0.0',
      candidateConfigurationDigest: DIGEST_B,
      repetition: 1n,
      analysisId: DIGEST_A,
      traceDigest: DIGEST_B,
      analysisConfigurationDigest: DIGEST_D,
      analyzerVersion: '0.2.0',
      ruleSetVersions: ['lens.rules.standard.v0.1'],
    };
    const entryB = {
      ...entryA,
      configurationId: 'cfg-beta',
      candidateConfigurationDigest: DIGEST_C,
      analysisId: DIGEST_C,
    };
    expect(computeRunSetDigest([entryA, entryB])).toBe(computeRunSetDigest([entryB, entryA]));
  });

  it('rejects tampered comparisonId and inconsistent paretoFrontier states', () => {
    const suiteDigest = computeSuiteDigest(sampleSuite());
    const comparison = JSON.parse(
      serializeBenchmarkComparisonJsonText(sampleComparison(suiteDigest, DIGEST_A)),
    ) as Record<string, unknown>;
    expect(safeParseBenchmarkComparison({ ...comparison, comparisonId: DIGEST_D }).success).toBe(
      false,
    );

    const badFrontier = {
      ...comparison,
      paretoFrontier: {
        ...(comparison.paretoFrontier as Record<string, unknown>),
        nonDominatedConfigurationIds: ['cfg-alpha'],
      },
    };
    expect(safeParseBenchmarkComparison(badFrontier).success).toBe(false);
  });

  it('exposes expected resource ceilings', () => {
    expect(BENCHMARK_MODEL_LIMITS.suiteJsonBytes).toBe(16 * 1024 * 1024);
    expect(BENCHMARK_MODEL_LIMITS.runSetJsonBytes).toBe(32 * 1024 * 1024);
    expect(BENCHMARK_MODEL_LIMITS.totalAnalysisBytes).toBe(1024 * 1024 * 1024);
    expect(BENCHMARK_MODEL_LIMITS.runEntries).toBe(100_000);
  });
});
