import {
  AnalysisIdSchema,
  AvailableMetricValueJsonSchema,
  CompletenessDimensionNameSchema,
  CurrencySchema,
  DigestSchema,
  MetricValueJsonSchema,
  REPORT_MODEL_LIMITS,
  compareCanonicalText,
} from '@nexus-lens/report-model';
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

import { compareRunSetTupleOrder, computeComparisonIdCore } from './identity-core.js';
import { BENCHMARK_MODEL_LIMITS } from './limits.js';

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/u;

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

function isCanonicalIntegerAtMost(value: string, maximum: bigint): boolean {
  return isCanonicalNonNegativeIntegerString(value) && BigInt(value) <= maximum;
}

function boundedPositiveInteger(maximum: bigint, fieldKind: string) {
  return PositiveIntegerStringSchema.refine(
    (value) => isCanonicalIntegerAtMost(value, maximum),
    `${fieldKind} must not exceed ${maximum}.`,
  );
}

export function isSafeRelativeAnalysisRef(value: string): boolean {
  if (
    value.length === 0 ||
    !hasAtMostUtf8Bytes(value, BENCHMARK_MODEL_LIMITS.analysisRefBytes) ||
    containsUnsupportedControlCharacter(value) ||
    value.includes('\u0000') ||
    value.includes('\\') ||
    value.includes(':') ||
    value.startsWith('/') ||
    value.endsWith('/')
  ) {
    return false;
  }

  const segments = value.split('/');
  for (const segment of segments) {
    if (segment.length === 0 || segment === '.' || segment === '..') {
      return false;
    }
  }
  return true;
}

export const SafeRelativeAnalysisRefSchema = z.string().refine(isSafeRelativeAnalysisRef, {
  message:
    'analysisRef must be a normalized relative POSIX path without traversal, backslashes, or schemes.',
});

export const IsoDateSchema = z.string().refine((value) => {
  if (!ISO_DATE_PATTERN.test(value)) {
    return false;
  }
  const [yearText, monthText, dayText] = value.split('-');
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const instant = new Date(Date.UTC(year, month - 1, day));
  return (
    instant.getUTCFullYear() === year &&
    instant.getUTCMonth() === month - 1 &&
    instant.getUTCDate() === day
  );
}, 'Expected a valid YYYY-MM-DD date.');

export const BENCHMARK_DIMENSION_IDS = Object.freeze([
  'acceptance_rate',
  'completion_rate',
  'cost_per_accepted_outcome',
  'end_to_end_latency_ms',
  'human_correction_rate',
  'human_correction_time_ms',
  'quality',
] as const);

export type BenchmarkDimensionId = (typeof BENCHMARK_DIMENSION_IDS)[number];
export type BenchmarkDimensionDirection = 'maximize' | 'minimize';

export const BENCHMARK_DIMENSION_DIRECTIONS: Readonly<
  Record<BenchmarkDimensionId, BenchmarkDimensionDirection>
> = Object.freeze({
  acceptance_rate: 'maximize',
  completion_rate: 'maximize',
  cost_per_accepted_outcome: 'minimize',
  end_to_end_latency_ms: 'minimize',
  human_correction_rate: 'minimize',
  human_correction_time_ms: 'minimize',
  quality: 'maximize',
});

export const BenchmarkDimensionIdSchema = z.enum(BENCHMARK_DIMENSION_IDS);
export const BenchmarkDimensionDirectionSchema = z.enum(['maximize', 'minimize']);
export const CorrectionTimeDenominatorKindSchema = z.enum([
  'accepted_outcomes',
  'corrected_results',
]);
export const ProvenanceClassificationSchema = z.enum(['synthetic', 'licensed', 'private']);
export const InfrastructureClassSchema = z.enum(['local', 'hosted', 'hybrid']);
export const TraceSchemaVersionSchema = z.enum(['lens.trace.v0.1', 'lens.trace.v0.2']);

export const ComparisonDimensionJsonSchema = z
  .strictObject({
    dimensionId: BenchmarkDimensionIdSchema,
    direction: BenchmarkDimensionDirectionSchema,
    denominatorKind: CorrectionTimeDenominatorKindSchema.optional(),
  })
  .superRefine((dimension, context) => {
    const expectedDirection = BENCHMARK_DIMENSION_DIRECTIONS[dimension.dimensionId];
    if (dimension.direction !== expectedDirection) {
      context.addIssue({
        code: 'custom',
        path: ['direction'],
        message: `Dimension "${dimension.dimensionId}" must use direction "${expectedDirection}".`,
      });
    }
    if (
      dimension.denominatorKind !== undefined &&
      dimension.dimensionId !== 'human_correction_time_ms'
    ) {
      context.addIssue({
        code: 'custom',
        path: ['denominatorKind'],
        message: 'denominatorKind is only permitted for human_correction_time_ms.',
      });
    }
  });

export const ComparisonGuardrailJsonSchema = z.discriminatedUnion('kind', [
  z.strictObject({
    guardrailId: IdentifierSchema,
    kind: z.literal('min_dimension'),
    dimensionId: BenchmarkDimensionIdSchema,
    threshold: AvailableMetricValueJsonSchema,
    description: boundedText(BENCHMARK_MODEL_LIMITS.shortTextBytes, 'Guardrail description'),
  }),
  z.strictObject({
    guardrailId: IdentifierSchema,
    kind: z.literal('max_dimension'),
    dimensionId: BenchmarkDimensionIdSchema,
    threshold: AvailableMetricValueJsonSchema,
    description: boundedText(BENCHMARK_MODEL_LIMITS.shortTextBytes, 'Guardrail description'),
  }),
  z.strictObject({
    guardrailId: IdentifierSchema,
    kind: z.literal('max_findings_by_severity'),
    severity: z.enum(['info', 'low', 'medium', 'high']),
    maxCount: NonNegativeIntegerStringSchema,
    description: boundedText(BENCHMARK_MODEL_LIMITS.shortTextBytes, 'Guardrail description'),
  }),
  z.strictObject({
    guardrailId: IdentifierSchema,
    kind: z.literal('forbid_rule_finding'),
    ruleId: IdentifierSchema,
    description: boundedText(BENCHMARK_MODEL_LIMITS.shortTextBytes, 'Guardrail description'),
  }),
  z.strictObject({
    guardrailId: IdentifierSchema,
    kind: z.literal('require_complete_dimension'),
    completenessDimension: CompletenessDimensionNameSchema,
    description: boundedText(BENCHMARK_MODEL_LIMITS.shortTextBytes, 'Guardrail description'),
  }),
]);

export const BenchmarkProvenanceJsonSchema = z.strictObject({
  classification: ProvenanceClassificationSchema,
  license: VersionStringSchema,
  sourceDescription: boundedText(BENCHMARK_MODEL_LIMITS.textBytes, 'Provenance source description'),
});

export const BenchmarkCaseJsonSchema = z.strictObject({
  caseId: IdentifierSchema,
  caseVersion: VersionStringSchema,
  caseDigest: DigestSchema,
  taskClass: EnumNameSchema,
  difficulty: z.enum(['routine', 'moderate', 'complex']),
  provenanceClassification: ProvenanceClassificationSchema,
  expectedOutcomeType: IdentifierSchema,
  expectedUnit: EnumNameSchema,
  expectedQualityScale: z.literal('0_to_1'),
  graderVersion: VersionStringSchema,
  requireCompletion: z.boolean(),
  requireAcceptance: z.boolean(),
  requireQuality: z.boolean(),
});

export const CandidateConfigurationJsonSchema = z.strictObject({
  configurationId: IdentifierSchema,
  configurationVersion: VersionStringSchema,
  candidateConfigurationDigest: DigestSchema,
  runtimeId: IdentifierSchema,
  runtimeVersion: VersionStringSchema,
  provider: IdentifierSchema,
  model: IdentifierSchema,
  modelVersion: VersionStringSchema,
  infrastructureClass: InfrastructureClassSchema,
  workflowVersion: VersionStringSchema,
  toolCatalogVersion: VersionStringSchema,
  contextPolicyVersion: VersionStringSchema,
  cachePolicyVersion: VersionStringSchema,
  retryPolicyVersion: VersionStringSchema,
  fallbackPolicyVersion: VersionStringSchema,
  timeoutPolicyVersion: VersionStringSchema,
  safetyPolicyVersion: VersionStringSchema,
  pricingCurrency: CurrencySchema,
  pricingVersion: VersionStringSchema,
  pricingEffectiveDate: IsoDateSchema,
});

export const BenchmarkSuiteJsonSchema = z
  .strictObject({
    schemaVersion: z.literal('lens.benchmark.suite.v0.1'),
    suiteId: IdentifierSchema,
    suiteVersion: VersionStringSchema,
    title: boundedText(BENCHMARK_MODEL_LIMITS.shortTextBytes, 'Suite title'),
    description: boundedText(BENCHMARK_MODEL_LIMITS.textBytes, 'Suite description'),
    provenance: BenchmarkProvenanceJsonSchema,
    allowedTraceSchemaVersions: z
      .array(TraceSchemaVersionSchema)
      .min(1)
      .max(2)
      .refine(
        (values) => isStrictlySortedUnique(values, compareCanonicalText),
        'Allowed trace schema versions must be sorted and unique.',
      ),
    currency: CurrencySchema,
    repetitionsPerCase: boundedPositiveInteger(
      BigInt(BENCHMARK_MODEL_LIMITS.repetitionsPerCase),
      'Repetitions per case',
    ),
    cases: z
      .array(BenchmarkCaseJsonSchema)
      .min(1)
      .max(BENCHMARK_MODEL_LIMITS.cases)
      .refine(
        (cases) =>
          isStrictlySortedUnique(cases, (left, right) =>
            compareCanonicalText(left.caseId, right.caseId),
          ),
        'Benchmark cases must be sorted by caseId and unique.',
      ),
    configurations: z
      .array(CandidateConfigurationJsonSchema)
      .min(2)
      .max(BENCHMARK_MODEL_LIMITS.configurations)
      .refine(
        (configurations) =>
          isStrictlySortedUnique(configurations, (left, right) =>
            compareCanonicalText(left.configurationId, right.configurationId),
          ),
        'Candidate configurations must be sorted by configurationId and unique.',
      ),
    dimensions: z
      .array(ComparisonDimensionJsonSchema)
      .min(1)
      .max(BENCHMARK_MODEL_LIMITS.dimensions)
      .refine(
        (dimensions) =>
          isStrictlySortedUnique(dimensions, (left, right) =>
            compareCanonicalText(left.dimensionId, right.dimensionId),
          ),
        'Comparison dimensions must be sorted by dimensionId and unique.',
      ),
    guardrails: z
      .array(ComparisonGuardrailJsonSchema)
      .max(BENCHMARK_MODEL_LIMITS.guardrails)
      .refine(
        (guardrails) =>
          isStrictlySortedUnique(guardrails, (left, right) =>
            compareCanonicalText(left.guardrailId, right.guardrailId),
          ),
        'Comparison guardrails must be sorted by guardrailId and unique.',
      ),
  })
  .superRefine((suite, context) => {
    const totalExpectedRuns =
      BigInt(suite.cases.length) *
      BigInt(suite.configurations.length) *
      BigInt(suite.repetitionsPerCase);
    if (totalExpectedRuns > BigInt(BENCHMARK_MODEL_LIMITS.runEntries)) {
      context.addIssue({
        code: 'custom',
        path: ['repetitionsPerCase'],
        message: `Total benchmark matrix cells must not exceed ${BENCHMARK_MODEL_LIMITS.runEntries}.`,
      });
    }
  });

export const BenchmarkRunEntryJsonSchema = z.strictObject({
  caseId: IdentifierSchema,
  caseVersion: VersionStringSchema,
  configurationId: IdentifierSchema,
  configurationVersion: VersionStringSchema,
  repetition: boundedPositiveInteger(
    BigInt(BENCHMARK_MODEL_LIMITS.repetitionsPerCase),
    'Repetition',
  ),
  analysisRef: SafeRelativeAnalysisRefSchema,
  candidateConfigurationDigest: DigestSchema,
});

export const BenchmarkRunSetJsonSchema = z.strictObject({
  schemaVersion: z.literal('lens.benchmark.run-set.v0.1'),
  suiteDigest: DigestSchema,
  entries: z
    .array(BenchmarkRunEntryJsonSchema)
    .min(1)
    .max(BENCHMARK_MODEL_LIMITS.runEntries)
    .refine(
      (entries) => isStrictlySortedUnique(entries, compareRunSetTupleOrder),
      'Run-set entries must be sorted by configurationId, caseId, and repetition without duplicates.',
    ),
});

export const CoverageFractionJsonSchema = z
  .strictObject({
    observed: NonNegativeIntegerStringSchema,
    expected: NonNegativeIntegerStringSchema,
  })
  .superRefine((fraction, context) => {
    if (BigInt(fraction.observed) > BigInt(fraction.expected)) {
      context.addIssue({
        code: 'custom',
        path: ['observed'],
        message: 'Observed coverage cannot exceed expected coverage.',
      });
    }
  });

export const InferentialConfidenceIntervalJsonSchema = z.strictObject({
  status: z.literal('unavailable'),
  reasonCode: z.literal('inference.method_not_approved'),
});

export const DescriptiveUncertaintyJsonSchema = z.strictObject({
  eligibleSamples: NonNegativeIntegerStringSchema,
  unavailableSamples: NonNegativeIntegerStringSchema,
  caseCoverage: CoverageFractionJsonSchema,
  repetitionCoverage: CoverageFractionJsonSchema,
  successes: NonNegativeIntegerStringSchema.optional(),
  failures: NonNegativeIntegerStringSchema.optional(),
  minimum: AvailableMetricValueJsonSchema.optional(),
  maximum: AvailableMetricValueJsonSchema.optional(),
  median: AvailableMetricValueJsonSchema.optional(),
  p95: AvailableMetricValueJsonSchema.optional(),
  inferentialConfidenceInterval: InferentialConfidenceIntervalJsonSchema,
});

export const ConfigurationDimensionResultJsonSchema = z.strictObject({
  dimensionId: BenchmarkDimensionIdSchema,
  direction: BenchmarkDimensionDirectionSchema,
  denominatorKind: CorrectionTimeDenominatorKindSchema.optional(),
  value: MetricValueJsonSchema,
  currency: CurrencySchema.optional(),
  pricingVersions: z
    .array(VersionStringSchema)
    .min(1)
    .max(REPORT_MODEL_LIMITS.ruleSets)
    .refine(
      (values) => isStrictlySortedUnique(values, compareCanonicalText),
      'Pricing versions must be sorted and unique.',
    )
    .optional(),
  uncertainty: DescriptiveUncertaintyJsonSchema,
});

export const CaseDimensionAggregateJsonSchema = z.strictObject({
  dimensionId: BenchmarkDimensionIdSchema,
  value: MetricValueJsonSchema,
});

export const CaseConfigurationBreakdownJsonSchema = z.strictObject({
  caseId: IdentifierSchema,
  caseVersion: VersionStringSchema,
  repetitionsObserved: NonNegativeIntegerStringSchema,
  repetitionsExpected: PositiveIntegerStringSchema,
  dimensions: z
    .array(CaseDimensionAggregateJsonSchema)
    .min(1)
    .max(BENCHMARK_MODEL_LIMITS.dimensions)
    .refine(
      (dimensions) =>
        isStrictlySortedUnique(dimensions, (left, right) =>
          compareCanonicalText(left.dimensionId, right.dimensionId),
        ),
      'Case breakdown dimensions must be sorted by dimensionId and unique.',
    ),
});

export const GuardrailEvaluationJsonSchema = z.strictObject({
  guardrailId: IdentifierSchema,
  kind: z.enum([
    'min_dimension',
    'max_dimension',
    'max_findings_by_severity',
    'forbid_rule_finding',
    'require_complete_dimension',
  ]),
  passed: z.boolean(),
  reasonCode: IdentifierSchema.optional(),
  observed: MetricValueJsonSchema.optional(),
});

export const DominanceWitnessJsonSchema = z.strictObject({
  dominatingConfigurationId: IdentifierSchema,
  strictlyBetterDimensions: z
    .array(BenchmarkDimensionIdSchema)
    .min(1)
    .max(BENCHMARK_MODEL_LIMITS.dimensions)
    .refine(
      (values) => isStrictlySortedUnique(values, compareCanonicalText),
      'Strictly better dimensions must be sorted and unique.',
    ),
  equalDimensions: z
    .array(BenchmarkDimensionIdSchema)
    .max(BENCHMARK_MODEL_LIMITS.dimensions)
    .refine(
      (values) => isStrictlySortedUnique(values, compareCanonicalText),
      'Equal dimensions must be sorted and unique.',
    ),
});

export const ConfigurationComparisonJsonSchema = z
  .strictObject({
    configurationId: IdentifierSchema,
    configurationVersion: VersionStringSchema,
    candidateConfigurationDigest: DigestSchema,
    runtimeId: IdentifierSchema,
    model: IdentifierSchema,
    infrastructureClass: InfrastructureClassSchema,
    pricingCurrency: CurrencySchema,
    pricingVersions: z
      .array(VersionStringSchema)
      .max(REPORT_MODEL_LIMITS.ruleSets)
      .refine(
        (values) => isStrictlySortedUnique(values, compareCanonicalText),
        'Pricing versions must be sorted and unique.',
      ),
    eligible: z.boolean(),
    eligibilityReasons: z
      .array(IdentifierSchema)
      .max(BENCHMARK_MODEL_LIMITS.guardrails + 16)
      .refine(
        (values) => isStrictlySortedUnique(values, compareCanonicalText),
        'Eligibility reasons must be sorted and unique.',
      ),
    coverage: z.strictObject({
      casesObserved: NonNegativeIntegerStringSchema,
      casesDeclared: PositiveIntegerStringSchema,
      repetitionsObserved: NonNegativeIntegerStringSchema,
      repetitionsExpected: PositiveIntegerStringSchema,
    }),
    dimensions: z
      .array(ConfigurationDimensionResultJsonSchema)
      .min(1)
      .max(BENCHMARK_MODEL_LIMITS.dimensions)
      .refine(
        (dimensions) =>
          isStrictlySortedUnique(dimensions, (left, right) =>
            compareCanonicalText(left.dimensionId, right.dimensionId),
          ),
        'Configuration dimensions must be sorted by dimensionId and unique.',
      ),
    caseBreakdown: z
      .array(CaseConfigurationBreakdownJsonSchema)
      .min(1)
      .max(BENCHMARK_MODEL_LIMITS.cases)
      .refine(
        (items) =>
          isStrictlySortedUnique(items, (left, right) =>
            compareCanonicalText(left.caseId, right.caseId),
          ),
        'Case breakdown must be sorted by caseId and unique.',
      ),
    guardrails: z
      .array(GuardrailEvaluationJsonSchema)
      .max(BENCHMARK_MODEL_LIMITS.guardrails)
      .refine(
        (items) =>
          isStrictlySortedUnique(items, (left, right) =>
            compareCanonicalText(left.guardrailId, right.guardrailId),
          ),
        'Guardrail evaluations must be sorted by guardrailId and unique.',
      ),
    paretoStatus: z.enum(['non_dominated', 'dominated', 'ineligible']),
    dominatedBy: z
      .array(IdentifierSchema)
      .max(BENCHMARK_MODEL_LIMITS.configurations)
      .refine(
        (values) => isStrictlySortedUnique(values, compareCanonicalText),
        'Dominated-by IDs must be sorted and unique.',
      ),
    dominanceWitnesses: z
      .array(DominanceWitnessJsonSchema)
      .max(BENCHMARK_MODEL_LIMITS.configurations)
      .refine(
        (items) =>
          isStrictlySortedUnique(items, (left, right) =>
            compareCanonicalText(left.dominatingConfigurationId, right.dominatingConfigurationId),
          ),
        'Dominance witnesses must be sorted by dominatingConfigurationId and unique.',
      ),
  })
  .superRefine((configuration, context) => {
    if (configuration.eligible && configuration.eligibilityReasons.length > 0) {
      context.addIssue({
        code: 'custom',
        path: ['eligibilityReasons'],
        message: 'Eligible configurations must not carry ineligibility reasons.',
      });
    }
    if (!configuration.eligible && configuration.eligibilityReasons.length === 0) {
      context.addIssue({
        code: 'custom',
        path: ['eligibilityReasons'],
        message: 'Ineligible configurations must declare at least one reason code.',
      });
    }
    if (!configuration.eligible && configuration.paretoStatus !== 'ineligible') {
      context.addIssue({
        code: 'custom',
        path: ['paretoStatus'],
        message: 'Ineligible configurations must have paretoStatus "ineligible".',
      });
    }
    if (configuration.eligible && configuration.paretoStatus === 'ineligible') {
      context.addIssue({
        code: 'custom',
        path: ['paretoStatus'],
        message: 'Eligible configurations cannot have paretoStatus "ineligible".',
      });
    }
    if (configuration.paretoStatus === 'dominated') {
      if (configuration.dominatedBy.length === 0) {
        context.addIssue({
          code: 'custom',
          path: ['dominatedBy'],
          message: 'Dominated configurations must list at least one dominating configuration.',
        });
      }
      if (configuration.dominanceWitnesses.length !== configuration.dominatedBy.length) {
        context.addIssue({
          code: 'custom',
          path: ['dominanceWitnesses'],
          message: 'Every dominating configuration must have a matching dominance witness.',
        });
      }
    } else if (
      configuration.dominatedBy.length > 0 ||
      configuration.dominanceWitnesses.length > 0
    ) {
      context.addIssue({
        code: 'custom',
        path: ['dominatedBy'],
        message: 'Only dominated configurations may list dominating configurations or witnesses.',
      });
    }
  });

export const BenchmarkComparisonScopeJsonSchema = z.strictObject({
  suiteTitle: boundedText(BENCHMARK_MODEL_LIMITS.shortTextBytes, 'Suite title'),
  suiteClassification: ProvenanceClassificationSchema,
  allowedTraceSchemaVersions: z
    .array(TraceSchemaVersionSchema)
    .min(1)
    .max(2)
    .refine(
      (values) => isStrictlySortedUnique(values, compareCanonicalText),
      'Allowed trace schema versions must be sorted and unique.',
    ),
  traceSchemaVersion: TraceSchemaVersionSchema,
  analyzerVersion: VersionStringSchema,
  analysisConfigurationDigest: DigestSchema,
  ruleSetVersions: z
    .array(VersionStringSchema)
    .max(REPORT_MODEL_LIMITS.ruleSets)
    .refine(
      (values) => isStrictlySortedUnique(values, compareCanonicalText),
      'Rule-set versions must be sorted and unique.',
    ),
  redactionPolicyVersion: VersionStringSchema,
  currency: CurrencySchema,
  declaredCases: PositiveIntegerStringSchema,
  declaredConfigurations: PositiveIntegerStringSchema,
  repetitionsPerCase: PositiveIntegerStringSchema,
  totalExpectedRuns: PositiveIntegerStringSchema,
  importedRuns: PositiveIntegerStringSchema,
});

export const BenchmarkCoverageJsonSchema = z.strictObject({
  casesDeclared: PositiveIntegerStringSchema,
  casesCovered: NonNegativeIntegerStringSchema,
  configurationsDeclared: PositiveIntegerStringSchema,
  configurationsComparable: NonNegativeIntegerStringSchema,
  expectedCells: PositiveIntegerStringSchema,
  importedCells: PositiveIntegerStringSchema,
  completeMatrix: z.boolean(),
});

export const ParetoFrontierJsonSchema = z.strictObject({
  comparableConfigurations: z
    .array(IdentifierSchema)
    .max(BENCHMARK_MODEL_LIMITS.configurations)
    .refine(
      (values) => isStrictlySortedUnique(values, compareCanonicalText),
      'Comparable configuration IDs must be sorted and unique.',
    ),
  nonDominatedConfigurationIds: z
    .array(IdentifierSchema)
    .max(BENCHMARK_MODEL_LIMITS.configurations)
    .refine(
      (values) => isStrictlySortedUnique(values, compareCanonicalText),
      'Non-dominated configuration IDs must be sorted and unique.',
    ),
  dominatedConfigurationIds: z
    .array(IdentifierSchema)
    .max(BENCHMARK_MODEL_LIMITS.configurations)
    .refine(
      (values) => isStrictlySortedUnique(values, compareCanonicalText),
      'Dominated configuration IDs must be sorted and unique.',
    ),
  ineligibleConfigurationIds: z
    .array(IdentifierSchema)
    .max(BENCHMARK_MODEL_LIMITS.configurations)
    .refine(
      (values) => isStrictlySortedUnique(values, compareCanonicalText),
      'Ineligible configuration IDs must be sorted and unique.',
    ),
  selectionPolicy: z.literal('non_dominated_set_only'),
  autoApplied: z.literal(false),
});

export const BenchmarkLimitationJsonSchema = z.strictObject({
  limitationId: IdentifierSchema,
  code: IdentifierSchema,
  severity: z.enum(['info', 'warning', 'error']),
  scope: z.enum(['comparison', 'configuration', 'dimension', 'uncertainty']),
  targetIds: z
    .array(IdentifierSchema)
    .max(BENCHMARK_MODEL_LIMITS.targetIds)
    .refine(
      (values) => isStrictlySortedUnique(values, compareCanonicalText),
      'Limitation target IDs must be sorted and unique.',
    ),
  message: boundedText(BENCHMARK_MODEL_LIMITS.textBytes, 'Limitation message'),
});

export function compareBenchmarkLimitations(
  left: z.infer<typeof BenchmarkLimitationJsonSchema>,
  right: z.infer<typeof BenchmarkLimitationJsonSchema>,
): number {
  return (
    compareCanonicalText(left.code, right.code) ||
    compareCanonicalText(left.limitationId, right.limitationId)
  );
}

export const BenchmarkComparisonJsonSchema = z
  .strictObject({
    schemaVersion: z.literal('lens.benchmark.comparison.v0.1'),
    comparisonId: AnalysisIdSchema,
    comparatorVersion: VersionStringSchema,
    suiteId: IdentifierSchema,
    suiteVersion: VersionStringSchema,
    suiteDigest: DigestSchema,
    runSetDigest: DigestSchema,
    sourceObservedThrough: IsoUtcTimestampSchema,
    scope: BenchmarkComparisonScopeJsonSchema,
    coverage: BenchmarkCoverageJsonSchema,
    dimensions: z
      .array(ComparisonDimensionJsonSchema)
      .min(1)
      .max(BENCHMARK_MODEL_LIMITS.dimensions)
      .refine(
        (dimensions) =>
          isStrictlySortedUnique(dimensions, (left, right) =>
            compareCanonicalText(left.dimensionId, right.dimensionId),
          ),
        'Comparison dimensions must be sorted by dimensionId and unique.',
      ),
    configurations: z
      .array(ConfigurationComparisonJsonSchema)
      .min(2)
      .max(BENCHMARK_MODEL_LIMITS.configurations)
      .refine(
        (configurations) =>
          isStrictlySortedUnique(configurations, (left, right) =>
            compareCanonicalText(left.configurationId, right.configurationId),
          ),
        'Configurations must be sorted by configurationId and unique.',
      ),
    paretoFrontier: ParetoFrontierJsonSchema,
    limitations: z
      .array(BenchmarkLimitationJsonSchema)
      .max(BENCHMARK_MODEL_LIMITS.limitations)
      .refine(
        (limitations) => isStrictlySortedUnique(limitations, compareBenchmarkLimitations),
        'Limitations must be in canonical code/identifier order and unique.',
      ),
  })
  .superRefine((comparison, context) => {
    const expectedId = computeComparisonIdCore({
      suiteDigest: comparison.suiteDigest,
      runSetDigest: comparison.runSetDigest,
      comparatorVersion: comparison.comparatorVersion,
    });
    if (comparison.comparisonId !== expectedId) {
      context.addIssue({
        code: 'custom',
        path: ['comparisonId'],
        message: 'Comparison ID does not match the artifact identity inputs.',
      });
    }

    const expectedNonDominated = comparison.configurations
      .filter((configuration) => configuration.paretoStatus === 'non_dominated')
      .map((configuration) => configuration.configurationId);
    const expectedDominated = comparison.configurations
      .filter((configuration) => configuration.paretoStatus === 'dominated')
      .map((configuration) => configuration.configurationId);
    const expectedIneligible = comparison.configurations
      .filter((configuration) => configuration.paretoStatus === 'ineligible')
      .map((configuration) => configuration.configurationId);
    const expectedComparable = comparison.configurations
      .filter((configuration) => configuration.eligible)
      .map((configuration) => configuration.configurationId);

    const sameArray = (left: readonly string[], right: readonly string[]): boolean =>
      left.length === right.length && left.every((value, index) => value === right[index]);

    if (!sameArray(comparison.paretoFrontier.comparableConfigurations, expectedComparable)) {
      context.addIssue({
        code: 'custom',
        path: ['paretoFrontier', 'comparableConfigurations'],
        message: 'Comparable configurations must match eligible configuration results.',
      });
    }
    if (!sameArray(comparison.paretoFrontier.nonDominatedConfigurationIds, expectedNonDominated)) {
      context.addIssue({
        code: 'custom',
        path: ['paretoFrontier', 'nonDominatedConfigurationIds'],
        message: 'Non-dominated configuration IDs must match configuration results.',
      });
    }
    if (!sameArray(comparison.paretoFrontier.dominatedConfigurationIds, expectedDominated)) {
      context.addIssue({
        code: 'custom',
        path: ['paretoFrontier', 'dominatedConfigurationIds'],
        message: 'Dominated configuration IDs must match configuration results.',
      });
    }
    if (!sameArray(comparison.paretoFrontier.ineligibleConfigurationIds, expectedIneligible)) {
      context.addIssue({
        code: 'custom',
        path: ['paretoFrontier', 'ineligibleConfigurationIds'],
        message: 'Ineligible configuration IDs must match configuration results.',
      });
    }
  });

export type ComparisonDimensionJson = z.infer<typeof ComparisonDimensionJsonSchema>;
export type ComparisonGuardrailJson = z.infer<typeof ComparisonGuardrailJsonSchema>;
export type BenchmarkProvenanceJson = z.infer<typeof BenchmarkProvenanceJsonSchema>;
export type BenchmarkCaseJson = z.infer<typeof BenchmarkCaseJsonSchema>;
export type CandidateConfigurationJson = z.infer<typeof CandidateConfigurationJsonSchema>;
export type BenchmarkSuiteJson = z.infer<typeof BenchmarkSuiteJsonSchema>;
export type BenchmarkRunEntryJson = z.infer<typeof BenchmarkRunEntryJsonSchema>;
export type BenchmarkRunSetJson = z.infer<typeof BenchmarkRunSetJsonSchema>;
export type CoverageFractionJson = z.infer<typeof CoverageFractionJsonSchema>;
export type DescriptiveUncertaintyJson = z.infer<typeof DescriptiveUncertaintyJsonSchema>;
export type ConfigurationDimensionResultJson = z.infer<
  typeof ConfigurationDimensionResultJsonSchema
>;
export type CaseDimensionAggregateJson = z.infer<typeof CaseDimensionAggregateJsonSchema>;
export type CaseConfigurationBreakdownJson = z.infer<typeof CaseConfigurationBreakdownJsonSchema>;
export type GuardrailEvaluationJson = z.infer<typeof GuardrailEvaluationJsonSchema>;
export type DominanceWitnessJson = z.infer<typeof DominanceWitnessJsonSchema>;
export type ConfigurationComparisonJson = z.infer<typeof ConfigurationComparisonJsonSchema>;
export type BenchmarkComparisonScopeJson = z.infer<typeof BenchmarkComparisonScopeJsonSchema>;
export type BenchmarkCoverageJson = z.infer<typeof BenchmarkCoverageJsonSchema>;
export type ParetoFrontierJson = z.infer<typeof ParetoFrontierJsonSchema>;
export type BenchmarkLimitationJson = z.infer<typeof BenchmarkLimitationJsonSchema>;
export type BenchmarkComparisonJson = z.infer<typeof BenchmarkComparisonJsonSchema>;
export type CorrectionTimeDenominatorKind = z.infer<typeof CorrectionTimeDenominatorKindSchema>;
export type ProvenanceClassification = z.infer<typeof ProvenanceClassificationSchema>;
export type InfrastructureClass = z.infer<typeof InfrastructureClassSchema>;
export type TraceSchemaVersion = z.infer<typeof TraceSchemaVersionSchema>;
