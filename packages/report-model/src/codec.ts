import { parseNonNegativeInteger, serializeNonNegativeInteger } from '@nexus-lens/trace-schema';
import type { ZodError } from 'zod';

import {
  createExactDecimal,
  createRational,
  parseSignedInteger,
  serializeSignedInteger,
  type ExactDecimalValue,
  type RationalValue,
} from './exact.js';
import {
  AnalyzerConfigurationJsonSchema,
  COMPLETENESS_DIMENSIONS,
  LensAnalysisJsonSchema,
  compareFindings,
  compareCanonicalText,
  compareLimitations,
  metricIdentity,
  ruleParameterIdentity,
  type AnalysisScopeJson,
  type AnalyzerConfigurationJson,
  type AvailableMetricValueJson,
  type CompletenessDimensionJson,
  type CompletenessDimensionName,
  type ConfigurationValueJson,
  type FindingJson,
  type ImpactEstimateJson,
  type LensAnalysisJson,
  type LimitationJson,
  type MetricJson,
  type MetricLabelJson,
  type MetricValueJson,
  type RuleParameterJson,
} from './schemas.js';

export interface ScalarMetricValue {
  readonly kind: 'count' | 'units' | 'bytes' | 'duration_ms';
  readonly value: bigint;
}

export interface MoneyMetricValue {
  readonly kind: 'money_micros';
  readonly value: bigint;
  readonly currency: string;
  readonly pricingVersions: readonly string[];
}

export interface RatioMetricValue extends RationalValue {
  readonly kind: 'ratio';
}

export interface ExactDecimalMetricValue extends ExactDecimalValue {
  readonly kind: 'exact_decimal';
}

export interface UnavailableMetricValue {
  readonly kind: 'unavailable';
  readonly reasonCode: string;
}

export type AvailableMetricValue =
  | ScalarMetricValue
  | MoneyMetricValue
  | RatioMetricValue
  | ExactDecimalMetricValue;

export type MetricValue = AvailableMetricValue | UnavailableMetricValue;

export interface Metric {
  readonly metricId: string;
  readonly labels: readonly MetricLabelJson[];
  readonly value: MetricValue;
}

export interface MetricCollection {
  readonly items: readonly Metric[];
}

export interface AnalysisScope extends Omit<AnalysisScopeJson, 'eventCount'> {
  readonly eventCount: bigint;
}

export interface CompletenessDimension
  extends Omit<CompletenessDimensionJson, 'observed' | 'eligible'> {
  readonly observed: bigint;
  readonly eligible: bigint;
}

export interface CompletenessProfile {
  readonly dimensions: readonly CompletenessDimension[];
}

export type ImpactEstimate =
  | Extract<ImpactEstimateJson, { readonly status: 'not_estimated' }>
  | (Omit<
      Extract<ImpactEstimateJson, { readonly status: 'estimated' }>,
      'value' | 'eligiblePopulation'
    > & {
      readonly value: AvailableMetricValue;
      readonly eligiblePopulation: bigint;
    });

export interface Finding extends Omit<FindingJson, 'observed' | 'threshold' | 'impact'> {
  readonly observed: MetricValue;
  readonly threshold?: MetricValue;
  readonly impact?: ImpactEstimate;
}

export type Limitation = LimitationJson;

export type ConfigurationValue =
  | AvailableMetricValue
  | { readonly kind: 'boolean'; readonly value: boolean }
  | { readonly kind: 'identifier'; readonly value: string };

export interface RuleParameter extends Omit<RuleParameterJson, 'value'> {
  readonly value: ConfigurationValue;
}

export interface AnalyzerConfiguration
  extends Omit<AnalyzerConfigurationJson, 'ruleParameters' | 'limits'> {
  readonly ruleParameters: readonly RuleParameter[];
  readonly limits: {
    readonly maxMetrics: bigint;
    readonly maxFindings: bigint;
    readonly maxLimitations: bigint;
    readonly maxEvidenceEventIdsPerFinding: bigint;
  };
}

export interface LensAnalysis
  extends Omit<
    LensAnalysisJson,
    'scope' | 'completeness' | 'metrics' | 'findings' | 'limitations'
  > {
  readonly scope: AnalysisScope;
  readonly completeness: CompletenessProfile;
  readonly metrics: MetricCollection;
  readonly findings: readonly Finding[];
  readonly limitations: readonly Limitation[];
}

export type SafeParseLensAnalysisResult =
  | { readonly success: true; readonly data: LensAnalysis }
  | { readonly success: false; readonly error: ZodError<LensAnalysisJson> };

export type SafeParseAnalyzerConfigurationResult =
  | { readonly success: true; readonly data: AnalyzerConfiguration }
  | { readonly success: false; readonly error: ZodError<AnalyzerConfigurationJson> };

function parseAvailableMetricValue(value: AvailableMetricValueJson): AvailableMetricValue {
  switch (value.kind) {
    case 'count':
    case 'units':
    case 'bytes':
    case 'duration_ms':
      return { kind: value.kind, value: parseNonNegativeInteger(value.value) };
    case 'money_micros':
      return {
        kind: value.kind,
        value: parseNonNegativeInteger(value.value),
        currency: value.currency,
        pricingVersions: value.pricingVersions,
      };
    case 'ratio': {
      const rational = createRational(
        parseNonNegativeInteger(value.numerator),
        parseNonNegativeInteger(value.denominator),
      );
      return { kind: value.kind, ...rational };
    }
    case 'exact_decimal': {
      const decimal = createExactDecimal(
        parseSignedInteger(value.significand),
        parseNonNegativeInteger(value.scale),
        value.unit,
      );
      return { kind: value.kind, ...decimal };
    }
  }
}

export function parseMetricValue(value: MetricValueJson): MetricValue {
  if (value.kind === 'unavailable') {
    return value;
  }
  return parseAvailableMetricValue(value);
}

function serializeAvailableMetricValue(value: AvailableMetricValue): AvailableMetricValueJson {
  switch (value.kind) {
    case 'count':
    case 'units':
    case 'bytes':
    case 'duration_ms':
      return { kind: value.kind, value: serializeNonNegativeInteger(value.value) };
    case 'money_micros':
      return {
        kind: value.kind,
        value: serializeNonNegativeInteger(value.value),
        currency: value.currency,
        pricingVersions: [...value.pricingVersions].sort(compareCanonicalText),
      };
    case 'ratio':
      return {
        kind: value.kind,
        numerator: serializeNonNegativeInteger(value.numerator),
        denominator: serializeNonNegativeInteger(value.denominator),
      };
    case 'exact_decimal':
      return {
        kind: value.kind,
        significand: serializeSignedInteger(value.significand),
        scale: serializeNonNegativeInteger(value.scale),
        unit: value.unit,
      };
  }
}

export function serializeMetricValue(value: MetricValue): MetricValueJson {
  if (value.kind === 'unavailable') {
    return { kind: value.kind, reasonCode: value.reasonCode };
  }
  return serializeAvailableMetricValue(value);
}

function parseMetric(metric: MetricJson): Metric {
  return {
    metricId: metric.metricId,
    labels: metric.labels,
    value: parseMetricValue(metric.value),
  };
}

function serializeMetric(metric: Metric): MetricJson {
  return {
    metricId: metric.metricId,
    labels: [...metric.labels].sort((left, right) => compareCanonicalText(left.name, right.name)),
    value: serializeMetricValue(metric.value),
  };
}

function parseCompletenessDimension(dimension: CompletenessDimensionJson): CompletenessDimension {
  return {
    dimension: dimension.dimension,
    status: dimension.status,
    observed: parseNonNegativeInteger(dimension.observed),
    eligible: parseNonNegativeInteger(dimension.eligible),
    reasonCodes: dimension.reasonCodes,
  };
}

function serializeCompletenessDimension(
  dimension: CompletenessDimension,
): CompletenessDimensionJson {
  return {
    dimension: dimension.dimension,
    status: dimension.status,
    observed: serializeNonNegativeInteger(dimension.observed),
    eligible: serializeNonNegativeInteger(dimension.eligible),
    reasonCodes: [...dimension.reasonCodes].sort(compareCanonicalText),
  };
}

function parseImpact(impact: ImpactEstimateJson): ImpactEstimate {
  if (impact.status === 'not_estimated') {
    return impact;
  }
  return {
    status: impact.status,
    basis: impact.basis,
    value: parseAvailableMetricValue(impact.value),
    baselineConfigurationId: impact.baselineConfigurationId,
    alternativeConfigurationId: impact.alternativeConfigurationId,
    eligiblePopulation: parseNonNegativeInteger(impact.eligiblePopulation),
    qualityReliabilityGuardrail: impact.qualityReliabilityGuardrail,
    limitations: impact.limitations,
  };
}

function serializeImpact(impact: ImpactEstimate): ImpactEstimateJson {
  if (impact.status === 'not_estimated') {
    return { status: impact.status, reasonCode: impact.reasonCode };
  }
  return {
    status: impact.status,
    basis: impact.basis,
    value: serializeAvailableMetricValue(impact.value),
    baselineConfigurationId: impact.baselineConfigurationId,
    alternativeConfigurationId: impact.alternativeConfigurationId,
    eligiblePopulation: serializeNonNegativeInteger(impact.eligiblePopulation),
    qualityReliabilityGuardrail: impact.qualityReliabilityGuardrail,
    limitations: [...impact.limitations].sort(compareCanonicalText),
  };
}

function parseFinding(finding: FindingJson): Finding {
  return {
    findingId: finding.findingId,
    ruleId: finding.ruleId,
    ruleVersion: finding.ruleVersion,
    severity: finding.severity,
    title: finding.title,
    observation: finding.observation,
    evidenceEventIds: finding.evidenceEventIds,
    observed: parseMetricValue(finding.observed),
    ...(finding.threshold === undefined ? {} : { threshold: parseMetricValue(finding.threshold) }),
    ...(finding.impact === undefined ? {} : { impact: parseImpact(finding.impact) }),
    confidence: finding.confidence,
    recommendation: finding.recommendation,
    ...(finding.guardrail === undefined ? {} : { guardrail: finding.guardrail }),
    limitations: finding.limitations,
    autoApplied: false,
  };
}

function serializeFinding(finding: Finding): FindingJson {
  return {
    findingId: finding.findingId,
    ruleId: finding.ruleId,
    ruleVersion: finding.ruleVersion,
    severity: finding.severity,
    title: finding.title,
    observation: finding.observation,
    evidenceEventIds: [...finding.evidenceEventIds],
    observed: serializeMetricValue(finding.observed),
    ...(finding.threshold === undefined
      ? {}
      : { threshold: serializeMetricValue(finding.threshold) }),
    ...(finding.impact === undefined ? {} : { impact: serializeImpact(finding.impact) }),
    confidence: finding.confidence,
    recommendation: finding.recommendation,
    ...(finding.guardrail === undefined ? {} : { guardrail: finding.guardrail }),
    limitations: [...finding.limitations].sort(compareCanonicalText),
    autoApplied: false,
  };
}

function parseConfigurationValue(value: ConfigurationValueJson): ConfigurationValue {
  if (value.kind === 'boolean' || value.kind === 'identifier') {
    return value;
  }
  return parseAvailableMetricValue(value);
}

function serializeConfigurationValue(value: ConfigurationValue): ConfigurationValueJson {
  if (value.kind === 'boolean') {
    return { kind: value.kind, value: value.value };
  }
  if (value.kind === 'identifier') {
    return { kind: value.kind, value: value.value };
  }
  return serializeAvailableMetricValue(value);
}

function parseValidatedConfiguration(
  configuration: AnalyzerConfigurationJson,
): AnalyzerConfiguration {
  return {
    schemaVersion: configuration.schemaVersion,
    redactionPolicyVersion: configuration.redactionPolicyVersion,
    enabledRuleIds: configuration.enabledRuleIds,
    ruleParameters: configuration.ruleParameters.map((parameter) => ({
      ruleId: parameter.ruleId,
      parameterId: parameter.parameterId,
      value: parseConfigurationValue(parameter.value),
    })),
    limits: {
      maxMetrics: parseNonNegativeInteger(configuration.limits.maxMetrics),
      maxFindings: parseNonNegativeInteger(configuration.limits.maxFindings),
      maxLimitations: parseNonNegativeInteger(configuration.limits.maxLimitations),
      maxEvidenceEventIdsPerFinding: parseNonNegativeInteger(
        configuration.limits.maxEvidenceEventIdsPerFinding,
      ),
    },
  };
}

export function parseAnalyzerConfiguration(input: unknown): AnalyzerConfiguration {
  return parseValidatedConfiguration(AnalyzerConfigurationJsonSchema.parse(input));
}

export function safeParseAnalyzerConfiguration(
  input: unknown,
): SafeParseAnalyzerConfigurationResult {
  const parsed = AnalyzerConfigurationJsonSchema.safeParse(input);
  if (!parsed.success) {
    return parsed;
  }
  return { success: true, data: parseValidatedConfiguration(parsed.data) };
}

export function parseAnalyzerConfigurationJsonText(json: string): AnalyzerConfiguration {
  return parseAnalyzerConfiguration(JSON.parse(json) as unknown);
}

export function serializeAnalyzerConfiguration(
  configuration: AnalyzerConfiguration,
): AnalyzerConfigurationJson {
  const serialized: AnalyzerConfigurationJson = {
    schemaVersion: configuration.schemaVersion,
    redactionPolicyVersion: configuration.redactionPolicyVersion,
    enabledRuleIds: [...configuration.enabledRuleIds].sort(compareCanonicalText),
    ruleParameters: configuration.ruleParameters
      .map((parameter) => ({
        ruleId: parameter.ruleId,
        parameterId: parameter.parameterId,
        value: serializeConfigurationValue(parameter.value),
      }))
      .sort((left, right) =>
        compareCanonicalText(ruleParameterIdentity(left), ruleParameterIdentity(right)),
      ),
    limits: {
      maxMetrics: serializeNonNegativeInteger(configuration.limits.maxMetrics),
      maxFindings: serializeNonNegativeInteger(configuration.limits.maxFindings),
      maxLimitations: serializeNonNegativeInteger(configuration.limits.maxLimitations),
      maxEvidenceEventIdsPerFinding: serializeNonNegativeInteger(
        configuration.limits.maxEvidenceEventIdsPerFinding,
      ),
    },
  };
  return AnalyzerConfigurationJsonSchema.parse(serialized);
}

export function serializeAnalyzerConfigurationJsonText(
  configuration: AnalyzerConfiguration,
): string {
  return JSON.stringify(serializeAnalyzerConfiguration(configuration));
}

function parseValidatedAnalysis(analysis: LensAnalysisJson): LensAnalysis {
  return {
    schemaVersion: analysis.schemaVersion,
    analysisId: analysis.analysisId,
    analyzerVersion: analysis.analyzerVersion,
    ruleSetVersions: analysis.ruleSetVersions,
    traceDigest: analysis.traceDigest,
    configurationDigest: analysis.configurationDigest,
    sourceObservedThrough: analysis.sourceObservedThrough,
    scope: {
      ...analysis.scope,
      eventCount: parseNonNegativeInteger(analysis.scope.eventCount),
    },
    completeness: {
      dimensions: analysis.completeness.dimensions.map(parseCompletenessDimension),
    },
    metrics: { items: analysis.metrics.items.map(parseMetric) },
    findings: analysis.findings.map(parseFinding),
    limitations: analysis.limitations,
  };
}

export function parseLensAnalysis(input: unknown): LensAnalysis {
  return parseValidatedAnalysis(LensAnalysisJsonSchema.parse(input));
}

export function safeParseLensAnalysis(input: unknown): SafeParseLensAnalysisResult {
  const parsed = LensAnalysisJsonSchema.safeParse(input);
  if (!parsed.success) {
    return parsed;
  }
  return { success: true, data: parseValidatedAnalysis(parsed.data) };
}

export function parseLensAnalysisJsonText(json: string): LensAnalysis {
  return parseLensAnalysis(JSON.parse(json) as unknown);
}

export function serializeLensAnalysis(analysis: LensAnalysis): LensAnalysisJson {
  const completenessOrder = new Map<CompletenessDimensionName, number>(
    COMPLETENESS_DIMENSIONS.map((dimension, index) => [dimension, index]),
  );
  const serializedMetrics = analysis.metrics.items
    .map(serializeMetric)
    .sort((left, right) => compareCanonicalText(metricIdentity(left), metricIdentity(right)));
  const serializedFindings = analysis.findings
    .map(serializeFinding)
    .sort((left, right) => compareFindings(left, right));
  const serializedLimitations = [...analysis.limitations].sort(compareLimitations);

  const serialized: LensAnalysisJson = {
    schemaVersion: analysis.schemaVersion,
    analysisId: analysis.analysisId,
    analyzerVersion: analysis.analyzerVersion,
    ruleSetVersions: [...analysis.ruleSetVersions].sort(compareCanonicalText),
    traceDigest: analysis.traceDigest,
    configurationDigest: analysis.configurationDigest,
    sourceObservedThrough: analysis.sourceObservedThrough,
    scope: {
      inputKind: analysis.scope.inputKind,
      traceSchemaVersion: analysis.scope.traceSchemaVersion,
      redactionPolicyVersion: analysis.scope.redactionPolicyVersion,
      eventCount: serializeNonNegativeInteger(analysis.scope.eventCount),
      sourceObservedFrom: analysis.scope.sourceObservedFrom,
    },
    completeness: {
      dimensions: analysis.completeness.dimensions
        .map(serializeCompletenessDimension)
        .sort(
          (left, right) =>
            (completenessOrder.get(left.dimension) ?? Number.MAX_SAFE_INTEGER) -
            (completenessOrder.get(right.dimension) ?? Number.MAX_SAFE_INTEGER),
        ),
    },
    metrics: { items: serializedMetrics },
    findings: serializedFindings,
    limitations: serializedLimitations,
  };
  return LensAnalysisJsonSchema.parse(serialized);
}

export function serializeLensAnalysisJsonText(analysis: LensAnalysis): string {
  return JSON.stringify(serializeLensAnalysis(analysis));
}
