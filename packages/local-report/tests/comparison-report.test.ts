import {
  computeComparisonId,
  parseBenchmarkComparison,
  serializeBenchmarkComparisonJsonText,
} from '@nexus-lens/benchmark-model';
import { describe, expect, it } from 'vitest';

import {
  COMPARISON_REPORT_RENDERER_VERSION,
  renderBenchmarkComparisonReport,
  renderBenchmarkComparisonReportJsonText,
} from '../src/index.js';

const DIGEST_A = 'sha256:' + 'a'.repeat(64);
const DIGEST_B = 'sha256:' + 'b'.repeat(64);
const DIGEST_C = 'sha256:' + 'c'.repeat(64);
const DIGEST_D = 'sha256:' + 'd'.repeat(64);

function sampleComparison(suiteTitle = 'Fictional triage suite') {
  const comparisonId = computeComparisonId({
    suiteDigest: DIGEST_A,
    runSetDigest: DIGEST_B,
    comparatorVersion: '0.2.0',
  });
  return parseBenchmarkComparison({
    schemaVersion: 'lens.benchmark.comparison.v0.1',
    comparisonId,
    comparatorVersion: '0.2.0',
    suiteId: 'suite-1',
    suiteVersion: '1.0.0',
    suiteDigest: DIGEST_A,
    runSetDigest: DIGEST_B,
    sourceObservedThrough: '2026-09-13T00:00:00Z',
    scope: {
      suiteTitle,
      suiteClassification: 'synthetic',
      allowedTraceSchemaVersions: ['lens.trace.v0.2'],
      traceSchemaVersion: 'lens.trace.v0.2',
      analyzerVersion: '0.2.0',
      analysisConfigurationDigest: DIGEST_C,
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
        candidateConfigurationDigest: DIGEST_C,
        runtimeId: 'fixture-runtime',
        model: 'model-small',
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
            value: { kind: 'ratio', numerator: '1500', denominator: '1' },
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
                value: { kind: 'ratio', numerator: '1500', denominator: '1' },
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
      {
        configurationId: 'cfg-beta',
        configurationVersion: '1.0.0',
        candidateConfigurationDigest: DIGEST_D,
        runtimeId: 'fixture-runtime',
        model: 'model-legacy',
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
            value: { kind: 'ratio', numerator: '3000', denominator: '1' },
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
                value: { kind: 'ratio', numerator: '3000', denominator: '1' },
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
        paretoStatus: 'dominated',
        dominatedBy: ['cfg-alpha'],
        dominanceWitnesses: [
          {
            dominatingConfigurationId: 'cfg-alpha',
            strictlyBetterDimensions: ['cost_per_accepted_outcome', 'quality'],
            equalDimensions: [],
          },
        ],
      },
    ],
    paretoFrontier: {
      comparableConfigurations: ['cfg-alpha', 'cfg-beta'],
      nonDominatedConfigurationIds: ['cfg-alpha'],
      dominatedConfigurationIds: ['cfg-beta'],
      ineligibleConfigurationIds: [],
      selectionPolicy: 'non_dominated_set_only',
      autoApplied: false,
    },
    limitations: [
      {
        limitationId: 'uncertainty.inferential_ci_unavailable',
        code: 'uncertainty.inferential_ci_unavailable',
        severity: 'info',
        scope: 'uncertainty',
        targetIds: [],
        message: 'Inferential confidence intervals are unavailable.',
      },
    ],
  });
}

describe('benchmark comparison static HTML report', () => {
  it('renders deterministic, script-free, CSP-governed HTML without external references', () => {
    const comparison = sampleComparison();
    const first = renderBenchmarkComparisonReport(comparison);
    const second = renderBenchmarkComparisonReportJsonText(
      serializeBenchmarkComparisonJsonText(comparison),
    );

    expect(first).toBe(second);
    expect(first).toContain("script-src 'none'");
    expect(first).toContain("connect-src 'none'");
    expect(first).toContain("form-action 'none'");
    expect(first).toContain(COMPARISON_REPORT_RENDERER_VERSION);
    expect(first).toContain('Non-dominated');
    expect(first).toContain('Dominated');
    expect(first).toContain('inference.method_not_approved');
    expect(first).toContain('non_dominated_set_only');
    expect(first).not.toMatch(/<script\b/i);
    expect(first).not.toMatch(/<form\b/i);
    expect(first).not.toMatch(/https?:\/\//i);
  });

  it('escapes hostile HTML and script strings contextually', () => {
    const hostile = sampleComparison('<script>alert("xss")</script> & <img src=x onerror=1>');
    const html = renderBenchmarkComparisonReport(hostile);

    expect(html).not.toContain('<script>alert("xss")</script>');
    expect(html).not.toContain('<img src=x onerror=1>');
    expect(html).toContain('&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;');
  });
});
