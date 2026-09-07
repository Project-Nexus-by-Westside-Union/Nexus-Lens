import {
  EnumNameSchema,
  IdentifierSchema,
  IsoUtcTimestampSchema,
  NonNegativeIntegerStringSchema,
  PositiveIntegerStringSchema,
  VersionStringSchema,
  isCanonicalNonNegativeIntegerString,
} from '@nexus-lens/trace-schema';
import { z } from 'zod';

import { isCanonicalSignedIntegerString } from './exact.js';
import { computeAnalysisIdCore } from './identity-core.js';
import { REPORT_MODEL_LIMITS } from './limits.js';

const DIGEST_PATTERN = /^sha256:[a-f0-9]{64}$/u;
const CURRENCY_PATTERN = /^[A-Z]{3}$/u;

function hasAtMostUtf8Bytes(value: string, maximum: number): boolean {
  return Buffer.byteLength(value, 'utf8') <= maximum;
}

function containsUnsupportedControlCharacter(value: string): boolean {
  for (const character of value) {
    const codePoint = character.codePointAt(0);
    if (
      codePoint !== undefined &&
      ((codePoint >= 0 && codePoint <= 8) ||
        codePoint === 11 ||
        codePoint === 12 ||
        (codePoint >= 14 && codePoint <= 31) ||
        codePoint === 127)
    ) {
      return true;
    }
  }
  return false;
}

function boundedText(maximumBytes: number, fieldKind: string) {
  return z
    .string()
    .min(1, `${fieldKind} must not be empty.`)
    .refine((value) => hasAtMostUtf8Bytes(value, maximumBytes), {
      message: `${fieldKind} must not exceed ${maximumBytes} UTF-8 bytes.`,
    })
    .refine((value) => !containsUnsupportedControlCharacter(value), {
      message: `${fieldKind} must not contain control characters.`,
    });
}

function isStrictlySortedUnique<T>(
  values: readonly T[],
  compare: (left: T, right: T) => number,
): boolean {
  for (let index = 1; index < values.length; index += 1) {
    const previous = values[index - 1];
    const current = values[index];
    if (previous === undefined || current === undefined || compare(previous, current) >= 0) {
      return false;
    }
  }
  return true;
}

export function compareCanonicalText(left: string, right: string): number {
  return left === right ? 0 : left < right ? -1 : 1;
}

function isUnique<T>(values: readonly T[], key: (value: T) => string): boolean {
  const keys = new Set<string>();
  for (const value of values) {
    const candidate = key(value);
    if (keys.has(candidate)) {
      return false;
    }
    keys.add(candidate);
  }
  return true;
}

function isCanonicalIntegerAtMost(value: string, maximum: bigint): boolean {
  return isCanonicalNonNegativeIntegerString(value) && BigInt(value) <= maximum;
}

function boundedPositiveInteger(maximum: bigint, fieldKind: string) {
  return PositiveIntegerStringSchema.refine(
    (value) => isCanonicalIntegerAtMost(value, maximum),
    `${fieldKind} must not exceed ${maximum}.`,
  );
}

export const DigestSchema = z
  .string()
  .regex(DIGEST_PATTERN, 'Expected a lowercase SHA-256 digest.');

export const AnalysisIdSchema = DigestSchema;

export const CurrencySchema = z
  .string()
  .regex(CURRENCY_PATTERN, 'Currency must be an uppercase ISO 4217 code.');

export const SignedIntegerStringSchema = z.string().refine(isCanonicalSignedIntegerString, {
  message: 'Expected a canonical signed decimal integer string.',
});

export const ScalarMetricValueJsonSchema = z.strictObject({
  kind: z.enum(['count', 'units', 'bytes', 'duration_ms']),
  value: NonNegativeIntegerStringSchema,
});

export const MoneyMetricValueJsonSchema = z.strictObject({
  kind: z.literal('money_micros'),
  value: NonNegativeIntegerStringSchema,
  currency: CurrencySchema,
  pricingVersions: z
    .array(VersionStringSchema)
    .min(1)
    .max(REPORT_MODEL_LIMITS.ruleSets)
    .refine(
      (values) => isStrictlySortedUnique(values, compareCanonicalText),
      'Pricing versions must be sorted and unique.',
    ),
});

export const RatioMetricValueJsonSchema = z.strictObject({
  kind: z.literal('ratio'),
  numerator: NonNegativeIntegerStringSchema,
  denominator: PositiveIntegerStringSchema,
});

export const ExactDecimalMetricValueJsonSchema = z.strictObject({
  kind: z.literal('exact_decimal'),
  significand: SignedIntegerStringSchema,
  scale: NonNegativeIntegerStringSchema.refine(
    (value) => isCanonicalIntegerAtMost(value, REPORT_MODEL_LIMITS.exactDecimalScale),
    `Exact-decimal scale must not exceed ${REPORT_MODEL_LIMITS.exactDecimalScale}.`,
  ),
  unit: EnumNameSchema,
});

export const UnavailableMetricValueJsonSchema = z.strictObject({
  kind: z.literal('unavailable'),
  reasonCode: IdentifierSchema,
});

export const AvailableMetricValueJsonSchema = z.union([
  ScalarMetricValueJsonSchema,
  MoneyMetricValueJsonSchema,
  RatioMetricValueJsonSchema,
  ExactDecimalMetricValueJsonSchema,
]);

export const MetricValueJsonSchema = z.union([
  ScalarMetricValueJsonSchema,
  MoneyMetricValueJsonSchema,
  RatioMetricValueJsonSchema,
  ExactDecimalMetricValueJsonSchema,
  UnavailableMetricValueJsonSchema,
]);

export const MetricLabelJsonSchema = z.strictObject({
  name: EnumNameSchema,
  value: IdentifierSchema,
});

export const MetricJsonSchema = z.strictObject({
  metricId: IdentifierSchema,
  labels: z
    .array(MetricLabelJsonSchema)
    .max(REPORT_MODEL_LIMITS.metricLabels)
    .refine(
      (labels) =>
        isStrictlySortedUnique(labels, (left, right) =>
          compareCanonicalText(left.name, right.name),
        ),
      'Metric labels must be sorted by name and have unique names.',
    ),
  value: MetricValueJsonSchema,
});

export function metricIdentity(metric: z.infer<typeof MetricJsonSchema>): string {
  const labels = metric.labels.map((label) => `${label.name}=${label.value}`).join('\u0000');
  return `${metric.metricId}\u0000${labels}`;
}

export const MetricCollectionJsonSchema = z.strictObject({
  items: z
    .array(MetricJsonSchema)
    .max(REPORT_MODEL_LIMITS.metrics)
    .refine(
      (items) =>
        isStrictlySortedUnique(items, (left, right) =>
          compareCanonicalText(metricIdentity(left), metricIdentity(right)),
        ),
      'Metrics must be sorted by canonical identity and unique.',
    ),
});

export const AnalysisScopeJsonSchema = z.strictObject({
  inputKind: z.literal('canonical_jsonl'),
  traceSchemaVersion: z.enum(['lens.trace.v0.1', 'lens.trace.v0.2']),
  redactionPolicyVersion: VersionStringSchema,
  eventCount: PositiveIntegerStringSchema,
  sourceObservedFrom: IsoUtcTimestampSchema,
});

export const COMPLETENESS_DIMENSIONS = Object.freeze([
  'lifecycle',
  'usage',
  'pricing',
  'outcomes',
  'quality',
  'routing',
] as const);

export const CompletenessDimensionNameSchema = z.enum(COMPLETENESS_DIMENSIONS);

export const CompletenessDimensionJsonSchema = z
  .strictObject({
    dimension: CompletenessDimensionNameSchema,
    status: z.enum(['complete', 'partial', 'unavailable']),
    observed: NonNegativeIntegerStringSchema,
    eligible: NonNegativeIntegerStringSchema,
    reasonCodes: z
      .array(IdentifierSchema)
      .max(REPORT_MODEL_LIMITS.findingLimitationReferences)
      .refine(
        (values) => isStrictlySortedUnique(values, compareCanonicalText),
        'Completeness reason codes must be sorted and unique.',
      ),
  })
  .superRefine((value, context) => {
    const observed = BigInt(value.observed);
    const eligible = BigInt(value.eligible);
    if (observed > eligible) {
      context.addIssue({
        code: 'custom',
        path: ['observed'],
        message: 'Observed completeness count cannot exceed the eligible count.',
      });
    }

    const reasonCount = value.reasonCodes.length;
    const semanticsAreValid =
      (value.status === 'complete' &&
        eligible > 0n &&
        observed === eligible &&
        reasonCount === 0) ||
      (value.status === 'partial' && observed > 0n && observed < eligible && reasonCount > 0) ||
      (value.status === 'unavailable' && observed === 0n && reasonCount > 0);
    if (!semanticsAreValid) {
      context.addIssue({
        code: 'custom',
        path: ['status'],
        message: 'Completeness status, counts, and reason codes are inconsistent.',
      });
    }
  });

export const CompletenessProfileJsonSchema = z.strictObject({
  dimensions: z
    .array(CompletenessDimensionJsonSchema)
    .length(COMPLETENESS_DIMENSIONS.length)
    .refine(
      (dimensions) =>
        dimensions.every(
          (dimension, index) => dimension.dimension === COMPLETENESS_DIMENSIONS[index],
        ),
      'Completeness profile must contain every dimension in canonical order.',
    ),
});

export const ImpactEstimateJsonSchema = z.discriminatedUnion('status', [
  z.strictObject({
    status: z.literal('not_estimated'),
    reasonCode: IdentifierSchema,
  }),
  z.strictObject({
    status: z.literal('estimated'),
    basis: z.enum(['observed', 'modeled']),
    value: AvailableMetricValueJsonSchema,
    baselineConfigurationId: IdentifierSchema,
    alternativeConfigurationId: IdentifierSchema,
    eligiblePopulation: NonNegativeIntegerStringSchema,
    qualityReliabilityGuardrail: boundedText(
      REPORT_MODEL_LIMITS.shortTextBytes,
      'Quality/reliability guardrail',
    ),
    limitations: z
      .array(boundedText(REPORT_MODEL_LIMITS.shortTextBytes, 'Impact limitation'))
      .max(REPORT_MODEL_LIMITS.impactLimitations)
      .refine(
        (values) => isStrictlySortedUnique(values, compareCanonicalText),
        'Impact limitations must be sorted and unique.',
      ),
  }),
]);

const FINDING_SEVERITY_ORDER = Object.freeze({ high: 0, medium: 1, low: 2, info: 3 } as const);

export const FindingJsonSchema = z.strictObject({
  findingId: IdentifierSchema,
  ruleId: IdentifierSchema,
  ruleVersion: VersionStringSchema,
  severity: z.enum(['info', 'low', 'medium', 'high']),
  title: boundedText(REPORT_MODEL_LIMITS.shortTextBytes, 'Finding title'),
  observation: boundedText(REPORT_MODEL_LIMITS.textBytes, 'Finding observation'),
  evidenceEventIds: z
    .array(IdentifierSchema)
    .min(1)
    .max(REPORT_MODEL_LIMITS.evidenceReferences)
    .refine((values) => isUnique(values, (value) => value), 'Evidence event IDs must be unique.'),
  observed: MetricValueJsonSchema,
  threshold: MetricValueJsonSchema.optional(),
  impact: ImpactEstimateJsonSchema.optional(),
  confidence: z.enum(['low', 'medium', 'high']),
  recommendation: boundedText(REPORT_MODEL_LIMITS.textBytes, 'Recommendation'),
  guardrail: boundedText(REPORT_MODEL_LIMITS.shortTextBytes, 'Guardrail').optional(),
  limitations: z
    .array(IdentifierSchema)
    .max(REPORT_MODEL_LIMITS.findingLimitationReferences)
    .refine(
      (values) => isStrictlySortedUnique(values, compareCanonicalText),
      'Finding limitation references must be sorted and unique.',
    ),
  autoApplied: z.literal(false),
});

export function compareFindings(
  left: z.infer<typeof FindingJsonSchema>,
  right: z.infer<typeof FindingJsonSchema>,
): number {
  return (
    FINDING_SEVERITY_ORDER[left.severity] - FINDING_SEVERITY_ORDER[right.severity] ||
    compareCanonicalText(left.ruleId, right.ruleId) ||
    compareCanonicalText(left.findingId, right.findingId)
  );
}

export const LimitationJsonSchema = z.strictObject({
  limitationId: IdentifierSchema,
  code: IdentifierSchema,
  severity: z.enum(['info', 'warning', 'error']),
  scope: z.enum(['analysis', 'completeness', 'metric', 'finding']),
  targetIds: z
    .array(IdentifierSchema)
    .max(REPORT_MODEL_LIMITS.findingLimitationReferences)
    .refine(
      (values) => isStrictlySortedUnique(values, compareCanonicalText),
      'Limitation target IDs must be sorted and unique.',
    ),
  message: boundedText(REPORT_MODEL_LIMITS.textBytes, 'Limitation message'),
});

export function compareLimitations(
  left: z.infer<typeof LimitationJsonSchema>,
  right: z.infer<typeof LimitationJsonSchema>,
): number {
  return (
    compareCanonicalText(left.code, right.code) ||
    compareCanonicalText(left.limitationId, right.limitationId)
  );
}

export const ConfigurationValueJsonSchema = z.union([
  AvailableMetricValueJsonSchema,
  z.strictObject({ kind: z.literal('boolean'), value: z.boolean() }),
  z.strictObject({ kind: z.literal('identifier'), value: IdentifierSchema }),
]);

export const RuleParameterJsonSchema = z.strictObject({
  ruleId: IdentifierSchema,
  parameterId: IdentifierSchema,
  value: ConfigurationValueJsonSchema,
});

export function ruleParameterIdentity(parameter: z.infer<typeof RuleParameterJsonSchema>): string {
  return `${parameter.ruleId}\u0000${parameter.parameterId}`;
}

export const AnalyzerConfigurationJsonSchema = z
  .strictObject({
    schemaVersion: z.literal('lens.config.analysis.v0.1'),
    redactionPolicyVersion: VersionStringSchema,
    enabledRuleIds: z
      .array(IdentifierSchema)
      .max(REPORT_MODEL_LIMITS.ruleSets)
      .refine(
        (values) => isStrictlySortedUnique(values, compareCanonicalText),
        'Enabled rule IDs must be sorted and unique.',
      ),
    ruleParameters: z
      .array(RuleParameterJsonSchema)
      .max(REPORT_MODEL_LIMITS.ruleParameters)
      .refine(
        (parameters) =>
          isStrictlySortedUnique(parameters, (left, right) =>
            compareCanonicalText(ruleParameterIdentity(left), ruleParameterIdentity(right)),
          ),
        'Rule parameters must be sorted by canonical identity and unique.',
      ),
    limits: z.strictObject({
      maxMetrics: boundedPositiveInteger(BigInt(REPORT_MODEL_LIMITS.metrics), 'Maximum metrics'),
      maxFindings: boundedPositiveInteger(BigInt(REPORT_MODEL_LIMITS.findings), 'Maximum findings'),
      maxLimitations: boundedPositiveInteger(
        BigInt(REPORT_MODEL_LIMITS.limitations),
        'Maximum limitations',
      ),
      maxEvidenceEventIdsPerFinding: boundedPositiveInteger(
        BigInt(REPORT_MODEL_LIMITS.evidenceReferences),
        'Maximum evidence references per finding',
      ),
    }),
  })
  .superRefine((configuration, context) => {
    const enabledRules = new Set(configuration.enabledRuleIds);
    configuration.ruleParameters.forEach((parameter, index) => {
      if (!enabledRules.has(parameter.ruleId)) {
        context.addIssue({
          code: 'custom',
          path: ['ruleParameters', index, 'ruleId'],
          message: 'Rule parameters may target only enabled rules.',
        });
      }
    });
  });

export const LensAnalysisJsonSchema = z
  .strictObject({
    schemaVersion: z.literal('lens.analysis.v0.1'),
    analysisId: AnalysisIdSchema,
    analyzerVersion: VersionStringSchema,
    ruleSetVersions: z
      .array(VersionStringSchema)
      .max(REPORT_MODEL_LIMITS.ruleSets)
      .refine(
        (values) => isStrictlySortedUnique(values, compareCanonicalText),
        'Rule-set versions must be sorted and unique.',
      ),
    traceDigest: DigestSchema,
    configurationDigest: DigestSchema,
    sourceObservedThrough: IsoUtcTimestampSchema,
    scope: AnalysisScopeJsonSchema,
    completeness: CompletenessProfileJsonSchema,
    metrics: MetricCollectionJsonSchema,
    findings: z
      .array(FindingJsonSchema)
      .max(REPORT_MODEL_LIMITS.findings)
      .refine(
        (findings) => isStrictlySortedUnique(findings, compareFindings),
        'Findings must be in canonical severity/rule/finding order and unique.',
      ),
    limitations: z
      .array(LimitationJsonSchema)
      .max(REPORT_MODEL_LIMITS.limitations)
      .refine(
        (limitations) => isStrictlySortedUnique(limitations, compareLimitations),
        'Limitations must be in canonical code/identifier order and unique.',
      ),
  })
  .superRefine((analysis, context) => {
    if (
      Date.parse(analysis.scope.sourceObservedFrom) > Date.parse(analysis.sourceObservedThrough)
    ) {
      context.addIssue({
        code: 'custom',
        path: ['scope', 'sourceObservedFrom'],
        message: 'Source start time cannot be later than source observed-through time.',
      });
    }

    const expectedAnalysisId = computeAnalysisIdCore(analysis);
    if (analysis.analysisId !== expectedAnalysisId) {
      context.addIssue({
        code: 'custom',
        path: ['analysisId'],
        message: 'Analysis ID does not match the artifact identity inputs.',
      });
    }

    const limitationIds = new Set(analysis.limitations.map((item) => item.limitationId));
    if (limitationIds.size !== analysis.limitations.length) {
      context.addIssue({
        code: 'custom',
        path: ['limitations'],
        message: 'Limitation IDs must be unique.',
      });
    }
    const findingIds = new Set(analysis.findings.map((finding) => finding.findingId));
    if (findingIds.size !== analysis.findings.length) {
      context.addIssue({
        code: 'custom',
        path: ['findings'],
        message: 'Finding IDs must be unique.',
      });
    }
    analysis.findings.forEach((finding, findingIndex) => {
      finding.limitations.forEach((limitationId, limitationIndex) => {
        if (!limitationIds.has(limitationId)) {
          context.addIssue({
            code: 'custom',
            path: ['findings', findingIndex, 'limitations', limitationIndex],
            message: 'Finding references an unknown limitation ID.',
          });
        }
      });
    });

    const metricIds = new Set(analysis.metrics.items.map((metric) => metric.metricId));
    const completenessIds = new Set(COMPLETENESS_DIMENSIONS);
    analysis.limitations.forEach((limitation, limitationIndex) => {
      if (limitation.scope === 'analysis' && limitation.targetIds.length > 0) {
        context.addIssue({
          code: 'custom',
          path: ['limitations', limitationIndex, 'targetIds'],
          message: 'Analysis-scoped limitations must not have target IDs.',
        });
      }
      limitation.targetIds.forEach((targetId, targetIndex) => {
        const targetExists =
          (limitation.scope === 'metric' && metricIds.has(targetId)) ||
          (limitation.scope === 'finding' && findingIds.has(targetId)) ||
          (limitation.scope === 'completeness' &&
            completenessIds.has(targetId as CompletenessDimensionName));
        if (limitation.scope !== 'analysis' && !targetExists) {
          context.addIssue({
            code: 'custom',
            path: ['limitations', limitationIndex, 'targetIds', targetIndex],
            message: 'Limitation target does not exist in its declared scope.',
          });
        }
      });
    });
  });

export type ScalarMetricValueJson = z.infer<typeof ScalarMetricValueJsonSchema>;
export type MoneyMetricValueJson = z.infer<typeof MoneyMetricValueJsonSchema>;
export type RatioMetricValueJson = z.infer<typeof RatioMetricValueJsonSchema>;
export type ExactDecimalMetricValueJson = z.infer<typeof ExactDecimalMetricValueJsonSchema>;
export type UnavailableMetricValueJson = z.infer<typeof UnavailableMetricValueJsonSchema>;
export type AvailableMetricValueJson = z.infer<typeof AvailableMetricValueJsonSchema>;
export type MetricValueJson = z.infer<typeof MetricValueJsonSchema>;
export type MetricLabelJson = z.infer<typeof MetricLabelJsonSchema>;
export type MetricJson = z.infer<typeof MetricJsonSchema>;
export type MetricCollectionJson = z.infer<typeof MetricCollectionJsonSchema>;
export type AnalysisScopeJson = z.infer<typeof AnalysisScopeJsonSchema>;
export type CompletenessDimensionName = z.infer<typeof CompletenessDimensionNameSchema>;
export type CompletenessDimensionJson = z.infer<typeof CompletenessDimensionJsonSchema>;
export type CompletenessProfileJson = z.infer<typeof CompletenessProfileJsonSchema>;
export type ImpactEstimateJson = z.infer<typeof ImpactEstimateJsonSchema>;
export type FindingJson = z.infer<typeof FindingJsonSchema>;
export type LimitationJson = z.infer<typeof LimitationJsonSchema>;
export type ConfigurationValueJson = z.infer<typeof ConfigurationValueJsonSchema>;
export type RuleParameterJson = z.infer<typeof RuleParameterJsonSchema>;
export type AnalyzerConfigurationJson = z.infer<typeof AnalyzerConfigurationJsonSchema>;
export type LensAnalysisJson = z.infer<typeof LensAnalysisJsonSchema>;
