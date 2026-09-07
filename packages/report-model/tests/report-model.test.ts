import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { parseTraceEventJsonText } from '@nexus-lens/trace-schema';
import { describe, expect, it } from 'vitest';

import {
  AnalyzerConfigurationJsonSchema,
  CompletenessDimensionJsonSchema,
  LensAnalysisJsonSchema,
  MetricValueJsonSchema,
  TraceDigestAccumulator,
  computeAnalysisId,
  computeConfigurationDigest,
  createExactDecimal,
  createRational,
  parseAnalyzerConfiguration,
  parseLensAnalysis,
  parseMetricValue,
  parseSignedInteger,
  safeParseAnalyzerConfiguration,
  safeParseLensAnalysis,
  serializeAnalyzerConfiguration,
  serializeAnalyzerConfigurationJsonText,
  serializeLensAnalysis,
  serializeLensAnalysisJsonText,
  serializeMetricValue,
  serializeSignedInteger,
} from '../src/index.js';

const fixturesDirectory = fileURLToPath(
  new URL('../../../tests/fixtures/report-model/', import.meta.url),
);
const traceFixturesDirectory = fileURLToPath(
  new URL('../../../tests/fixtures/trace-schema/', import.meta.url),
);

function readJsonFixture(relativePath: string): unknown {
  return JSON.parse(readFileSync(`${fixturesDirectory}${relativePath}`, 'utf8')) as unknown;
}

function readTextFixture(relativePath: string): string {
  return readFileSync(`${fixturesDirectory}${relativePath}`, 'utf8').trimEnd();
}

describe('lens.analysis.v0.1 contract', () => {
  it('accepts the valid synthetic artifact and rejects unknown top-level fields', () => {
    const source = readJsonFixture('valid/analysis.json');
    expect(LensAnalysisJsonSchema.safeParse(source).success).toBe(true);

    const withUnknownField = structuredClone(source) as Record<string, unknown>;
    withUnknownField.generatedAt = '2026-09-07T00:00:00Z';
    const parsed = LensAnalysisJsonSchema.safeParse(withUnknownField);
    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      expect(parsed.error.issues.map((issue) => issue.path)).toContainEqual([]);
    }
  });

  it('round-trips every exact metric representation without floating-point conversion', () => {
    const source = readJsonFixture('valid/analysis.json');
    const analysis = parseLensAnalysis(source);

    expect(analysis.scope.eventCount).toBe(17n);
    expect(
      analysis.metrics.items.find((metric) => metric.metricId === 'activity.requests')?.value,
    ).toEqual({ kind: 'count', value: 3n });
    expect(
      analysis.metrics.items.find((metric) => metric.metricId === 'cost.total')?.value,
    ).toEqual({
      kind: 'money_micros',
      value: 123456n,
      currency: 'CAD',
      pricingVersions: ['catalog.v1'],
    });
    expect(
      analysis.metrics.items.find((metric) => metric.metricId === 'quality.acceptance_rate')?.value,
    ).toEqual({ kind: 'ratio', numerator: 2n, denominator: 3n });
    expect(
      analysis.metrics.items.find((metric) => metric.metricId === 'outcomes.value')?.value,
    ).toEqual({ kind: 'exact_decimal', significand: 2n, scale: 0n, unit: 'jobs' });
    expect(
      analysis.metrics.items.find((metric) => metric.metricId === 'usage.input')?.value,
    ).toEqual({ kind: 'units', value: 9007199254740993123456789n });
    expect(serializeLensAnalysis(analysis)).toEqual(source);
  });

  it('matches the reviewed canonical golden serialization byte for byte', () => {
    const analysis = parseLensAnalysis(readJsonFixture('valid/analysis.json'));
    expect(serializeLensAnalysisJsonText(analysis)).toBe(
      readTextFixture('golden/analysis.canonical.jsonl'),
    );
  });

  it('canonicalizes caller collection ordering before serialization', () => {
    const analysis = parseLensAnalysis(readJsonFixture('valid/analysis.json'));
    const unordered = {
      ...analysis,
      metrics: { items: [...analysis.metrics.items].reverse() },
      findings: [...analysis.findings].reverse(),
      limitations: [...analysis.limitations].reverse(),
    };
    expect(serializeLensAnalysisJsonText(unordered)).toBe(
      readTextFixture('golden/analysis.canonical.jsonl'),
    );
  });

  it('rejects an analysis ID that does not match its identity inputs', () => {
    const source = readJsonFixture('valid/analysis.json') as Record<string, unknown>;
    source.analysisId = `sha256:${'0'.repeat(64)}`;
    const parsed = safeParseLensAnalysis(source);
    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      expect(parsed.error.issues.map((issue) => issue.path)).toContainEqual(['analysisId']);
    }
  });

  it('rejects unknown limitation references and invalid scoped targets', () => {
    const unknownReference = readJsonFixture('valid/analysis.json') as Record<string, unknown>;
    const findings = unknownReference.findings as Array<Record<string, unknown>>;
    findings[0] = { ...findings[0], limitations: ['limitation.unknown'] };
    expect(LensAnalysisJsonSchema.safeParse(unknownReference).success).toBe(false);

    const unknownTarget = readJsonFixture('valid/analysis.json') as Record<string, unknown>;
    const limitations = unknownTarget.limitations as Array<Record<string, unknown>>;
    limitations[0] = { ...limitations[0], targetIds: ['metric.unknown'] };
    expect(LensAnalysisJsonSchema.safeParse(unknownTarget).success).toBe(false);
  });

  it('keeps explicit zero distinct from an unavailable metric', () => {
    expect(parseMetricValue({ kind: 'count', value: '0' })).toEqual({ kind: 'count', value: 0n });
    expect(parseMetricValue({ kind: 'unavailable', reasonCode: 'pricing.missing' })).toEqual({
      kind: 'unavailable',
      reasonCode: 'pricing.missing',
    });
  });
});

describe('exact metric primitive validation', () => {
  it('rejects invalid ratio, pricing provenance, and completeness fixtures', () => {
    expect(
      MetricValueJsonSchema.safeParse(readJsonFixture('invalid/ratio-zero-denominator.json'))
        .success,
    ).toBe(false);
    expect(
      MetricValueJsonSchema.safeParse(readJsonFixture('invalid/unsorted-pricing-versions.json'))
        .success,
    ).toBe(false);
    expect(
      CompletenessDimensionJsonSchema.safeParse(
        readJsonFixture('invalid/inconsistent-completeness.json'),
      ).success,
    ).toBe(false);
    expect(() =>
      MetricValueJsonSchema.safeParse({
        kind: 'exact_decimal',
        significand: '1',
        scale: 'not-a-number',
        unit: 'units',
      }),
    ).not.toThrow();
  });

  it('constructs and serializes bounded exact values', () => {
    expect(createRational(5n, 7n)).toEqual({ numerator: 5n, denominator: 7n });
    expect(createExactDecimal(-123400n, 4n, 'CAD')).toEqual({
      significand: -123400n,
      scale: 4n,
      unit: 'CAD',
    });
    expect(parseSignedInteger('-123400')).toBe(-123400n);
    expect(serializeSignedInteger(-123400n)).toBe('-123400');
    expect(() => createRational(-1n, 2n)).toThrow();
    expect(() => createRational(1n, 0n)).toThrow();
    expect(() => createExactDecimal(1n, 129n, 'units')).toThrow();
  });

  it('round-trips metric values through explicit JSON codecs', () => {
    const values = [
      { kind: 'bytes', value: '9007199254740993' },
      {
        kind: 'money_micros',
        value: '0',
        currency: 'CAD',
        pricingVersions: ['catalog.v1'],
      },
      { kind: 'ratio', numerator: '0', denominator: '3' },
      { kind: 'exact_decimal', significand: '-123400', scale: '4', unit: 'CAD' },
      { kind: 'unavailable', reasonCode: 'evidence.missing' },
    ] as const;

    for (const value of values) {
      const validated = MetricValueJsonSchema.parse(value);
      expect(serializeMetricValue(parseMetricValue(validated))).toEqual(value);
    }
  });
});

describe('lens.config.analysis.v0.1 contract and deterministic identity', () => {
  it('round-trips the analyzer configuration and matches its canonical golden form', () => {
    const source = readJsonFixture('valid/configuration.json');
    expect(AnalyzerConfigurationJsonSchema.safeParse(source).success).toBe(true);
    const configuration = parseAnalyzerConfiguration(source);
    expect(configuration.limits.maxMetrics).toBe(100000n);
    expect(serializeAnalyzerConfiguration(configuration)).toEqual(source);
    expect(serializeAnalyzerConfigurationJsonText(configuration)).toBe(
      readTextFixture('golden/configuration.canonical.jsonl'),
    );
    expect(computeConfigurationDigest(configuration)).toBe(
      'sha256:f8d5e0693cd70cfef931c5b37a246c2f4a61a5b2af5a219e8d44535e2ca68aaf',
    );

    const unordered = {
      ...configuration,
      enabledRuleIds: [...configuration.enabledRuleIds].reverse(),
      ruleParameters: [...configuration.ruleParameters].reverse(),
    };
    expect(serializeAnalyzerConfigurationJsonText(unordered)).toBe(
      readTextFixture('golden/configuration.canonical.jsonl'),
    );
  });

  it('rejects parameters for disabled rules', () => {
    expect(
      safeParseAnalyzerConfiguration(
        readJsonFixture('invalid/configuration-disabled-rule-parameter.json'),
      ).success,
    ).toBe(false);

    const oversized = readJsonFixture('valid/configuration.json') as Record<string, unknown>;
    oversized.limits = {
      ...(oversized.limits as Record<string, unknown>),
      maxMetrics: '100001',
    };
    expect(AnalyzerConfigurationJsonSchema.safeParse(oversized).success).toBe(false);
  });

  it('derives the same analysis ID regardless of caller rule-set ordering', () => {
    const common = {
      traceDigest: `sha256:${'1'.repeat(64)}`,
      configurationDigest: `sha256:${'2'.repeat(64)}`,
      analyzerVersion: '0.1.0',
    };
    expect(computeAnalysisId({ ...common, ruleSetVersions: ['rules.b', 'rules.a'] })).toBe(
      computeAnalysisId({ ...common, ruleSetVersions: ['rules.a', 'rules.b'] }),
    );
    expect(() =>
      computeAnalysisId({ ...common, ruleSetVersions: ['rules.a', 'rules.a'] }),
    ).toThrow();
  });

  it('digests canonical trace events in accepted order with an LF after each event', () => {
    const lines = readFileSync(`${traceFixturesDirectory}v0.2/all-events.jsonl`, 'utf8')
      .trimEnd()
      .split('\n')
      .slice(0, 2);
    const accumulator = new TraceDigestAccumulator();
    for (const line of lines) {
      accumulator.update(parseTraceEventJsonText(line));
    }

    expect(accumulator.eventCount).toBe(2n);
    expect(accumulator.finish()).toBe(
      'sha256:6fcb9e236cc521242841618570cdf0c493a797e33ce0992425d3acdfbda650f3',
    );
    expect(accumulator.finish()).toBe(
      'sha256:6fcb9e236cc521242841618570cdf0c493a797e33ce0992425d3acdfbda650f3',
    );
    expect(() => accumulator.update(parseTraceEventJsonText(lines[0] as string))).toThrow();
  });
});
