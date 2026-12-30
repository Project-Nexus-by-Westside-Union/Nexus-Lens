import {
  compareCanonicalText,
  parseMetricValue,
  serializeMetricValue,
  type AvailableMetricValue,
  type MetricValue,
} from '@nexus-lens/report-model';
import { parseNonNegativeInteger, serializeNonNegativeInteger } from '@nexus-lens/trace-schema';
import type { ZodError } from 'zod';

import { compareRunSetTupleOrder } from './identity-core.js';
import {
  BenchmarkComparisonJsonSchema,
  BenchmarkRunSetJsonSchema,
  BenchmarkSuiteJsonSchema,
  compareBenchmarkLimitations,
  type BenchmarkCaseJson,
  type BenchmarkComparisonJson,
  type BenchmarkComparisonScopeJson,
  type BenchmarkDimensionDirection,
  type BenchmarkDimensionId,
  type BenchmarkLimitationJson,
  type BenchmarkProvenanceJson,
  type BenchmarkRunEntryJson,
  type BenchmarkRunSetJson,
  type BenchmarkSuiteJson,
  type CandidateConfigurationJson,
  type CaseConfigurationBreakdownJson,
  type ComparisonDimensionJson,
  type ComparisonGuardrailJson,
  type ConfigurationComparisonJson,
  type ConfigurationDimensionResultJson,
  type CorrectionTimeDenominatorKind,
  type DescriptiveUncertaintyJson,
  type DominanceWitnessJson,
  type GuardrailEvaluationJson,
  type ParetoFrontierJson,
} from './schemas.js';

export type ComparisonGuardrail =
  | {
      readonly guardrailId: string;
      readonly kind: 'min_dimension' | 'max_dimension';
      readonly dimensionId: BenchmarkDimensionId;
      readonly threshold: AvailableMetricValue;
      readonly description: string;
    }
  | {
      readonly guardrailId: string;
      readonly kind: 'max_findings_by_severity';
      readonly severity: 'info' | 'low' | 'medium' | 'high';
      readonly maxCount: bigint;
      readonly description: string;
    }
  | {
      readonly guardrailId: string;
      readonly kind: 'forbid_rule_finding';
      readonly ruleId: string;
      readonly description: string;
    }
  | {
      readonly guardrailId: string;
      readonly kind: 'require_complete_dimension';
      readonly completenessDimension:
        | 'lifecycle'
        | 'usage'
        | 'pricing'
        | 'outcomes'
        | 'quality'
        | 'routing';
      readonly description: string;
    };

export interface BenchmarkSuite
  extends Omit<BenchmarkSuiteJson, 'repetitionsPerCase' | 'guardrails'> {
  readonly repetitionsPerCase: bigint;
  readonly guardrails: readonly ComparisonGuardrail[];
}

export interface BenchmarkRunEntry extends Omit<BenchmarkRunEntryJson, 'repetition'> {
  readonly repetition: bigint;
}

export interface BenchmarkRunSet extends Omit<BenchmarkRunSetJson, 'entries'> {
  readonly entries: readonly BenchmarkRunEntry[];
}

export interface CoverageFraction {
  readonly observed: bigint;
  readonly expected: bigint;
}

export interface DescriptiveUncertainty {
  readonly eligibleSamples: bigint;
  readonly unavailableSamples: bigint;
  readonly caseCoverage: CoverageFraction;
  readonly repetitionCoverage: CoverageFraction;
  readonly successes?: bigint;
  readonly failures?: bigint;
  readonly minimum?: AvailableMetricValue;
  readonly maximum?: AvailableMetricValue;
  readonly median?: AvailableMetricValue;
  readonly p95?: AvailableMetricValue;
  readonly inferentialConfidenceInterval: {
    readonly status: 'unavailable';
    readonly reasonCode: 'inference.method_not_approved';
  };
}

export interface ConfigurationDimensionResult {
  readonly dimensionId: BenchmarkDimensionId;
  readonly direction: BenchmarkDimensionDirection;
  readonly denominatorKind?: CorrectionTimeDenominatorKind;
  readonly value: MetricValue;
  readonly currency?: string;
  readonly pricingVersions?: readonly string[];
  readonly uncertainty: DescriptiveUncertainty;
}

export interface CaseDimensionAggregate {
  readonly dimensionId: BenchmarkDimensionId;
  readonly value: MetricValue;
}

export interface CaseConfigurationBreakdown {
  readonly caseId: string;
  readonly caseVersion: string;
  readonly repetitionsObserved: bigint;
  readonly repetitionsExpected: bigint;
  readonly dimensions: readonly CaseDimensionAggregate[];
}

export interface GuardrailEvaluation {
  readonly guardrailId: string;
  readonly kind: GuardrailEvaluationJson['kind'];
  readonly passed: boolean;
  readonly reasonCode?: string;
  readonly observed?: MetricValue;
}

export interface ConfigurationComparison
  extends Omit<
    ConfigurationComparisonJson,
    'coverage' | 'dimensions' | 'caseBreakdown' | 'guardrails'
  > {
  readonly coverage: {
    readonly casesObserved: bigint;
    readonly casesDeclared: bigint;
    readonly repetitionsObserved: bigint;
    readonly repetitionsExpected: bigint;
  };
  readonly dimensions: readonly ConfigurationDimensionResult[];
  readonly caseBreakdown: readonly CaseConfigurationBreakdown[];
  readonly guardrails: readonly GuardrailEvaluation[];
}

export interface BenchmarkComparisonScope
  extends Omit<
    BenchmarkComparisonScopeJson,
    | 'declaredCases'
    | 'declaredConfigurations'
    | 'repetitionsPerCase'
    | 'totalExpectedRuns'
    | 'importedRuns'
  > {
  readonly declaredCases: bigint;
  readonly declaredConfigurations: bigint;
  readonly repetitionsPerCase: bigint;
  readonly totalExpectedRuns: bigint;
  readonly importedRuns: bigint;
}

export interface BenchmarkCoverage {
  readonly casesDeclared: bigint;
  readonly casesCovered: bigint;
  readonly configurationsDeclared: bigint;
  readonly configurationsComparable: bigint;
  readonly expectedCells: bigint;
  readonly importedCells: bigint;
  readonly completeMatrix: boolean;
}

export interface BenchmarkComparison
  extends Omit<BenchmarkComparisonJson, 'scope' | 'coverage' | 'configurations'> {
  readonly scope: BenchmarkComparisonScope;
  readonly coverage: BenchmarkCoverage;
  readonly configurations: readonly ConfigurationComparison[];
}

export type SafeParseBenchmarkSuiteResult =
  | { readonly success: true; readonly data: BenchmarkSuite }
  | { readonly success: false; readonly error: ZodError<BenchmarkSuiteJson> };

export type SafeParseBenchmarkRunSetResult =
  | { readonly success: true; readonly data: BenchmarkRunSet }
  | { readonly success: false; readonly error: ZodError<BenchmarkRunSetJson> };

export type SafeParseBenchmarkComparisonResult =
  | { readonly success: true; readonly data: BenchmarkComparison }
  | { readonly success: false; readonly error: ZodError<BenchmarkComparisonJson> };

function parseAvailable(value: Parameters<typeof parseMetricValue>[0]): AvailableMetricValue {
  const parsed = parseMetricValue(value);
  if (parsed.kind === 'unavailable') {
    throw new TypeError('Expected an available metric value.');
  }
  return parsed;
}

function serializeAvailable(value: AvailableMetricValue) {
  const serialized = serializeMetricValue(value);
  if (serialized.kind === 'unavailable') {
    throw new TypeError('Expected an available metric value.');
  }
  return serialized;
}

function parseGuardrail(guardrail: ComparisonGuardrailJson): ComparisonGuardrail {
  switch (guardrail.kind) {
    case 'min_dimension':
    case 'max_dimension':
      return {
        guardrailId: guardrail.guardrailId,
        kind: guardrail.kind,
        dimensionId: guardrail.dimensionId,
        threshold: parseAvailable(guardrail.threshold),
        description: guardrail.description,
      };
    case 'max_findings_by_severity':
      return {
        guardrailId: guardrail.guardrailId,
        kind: guardrail.kind,
        severity: guardrail.severity,
        maxCount: parseNonNegativeInteger(guardrail.maxCount),
        description: guardrail.description,
      };
    case 'forbid_rule_finding':
    case 'require_complete_dimension':
      return guardrail;
  }
}

function serializeGuardrail(guardrail: ComparisonGuardrail): ComparisonGuardrailJson {
  switch (guardrail.kind) {
    case 'min_dimension':
    case 'max_dimension':
      return {
        guardrailId: guardrail.guardrailId,
        kind: guardrail.kind,
        dimensionId: guardrail.dimensionId,
        threshold: serializeAvailable(guardrail.threshold),
        description: guardrail.description,
      };
    case 'max_findings_by_severity':
      return {
        guardrailId: guardrail.guardrailId,
        kind: guardrail.kind,
        severity: guardrail.severity,
        maxCount: serializeNonNegativeInteger(guardrail.maxCount),
        description: guardrail.description,
      };
    case 'forbid_rule_finding':
      return {
        guardrailId: guardrail.guardrailId,
        kind: guardrail.kind,
        ruleId: guardrail.ruleId,
        description: guardrail.description,
      };
    case 'require_complete_dimension':
      return {
        guardrailId: guardrail.guardrailId,
        kind: guardrail.kind,
        completenessDimension: guardrail.completenessDimension,
        description: guardrail.description,
      };
  }
}

function parseValidatedSuite(suite: BenchmarkSuiteJson): BenchmarkSuite {
  return {
    ...suite,
    repetitionsPerCase: parseNonNegativeInteger(suite.repetitionsPerCase),
    guardrails: suite.guardrails.map(parseGuardrail),
  };
}

export function parseBenchmarkSuite(input: unknown): BenchmarkSuite {
  return parseValidatedSuite(BenchmarkSuiteJsonSchema.parse(input));
}

export function safeParseBenchmarkSuite(input: unknown): SafeParseBenchmarkSuiteResult {
  const parsed = BenchmarkSuiteJsonSchema.safeParse(input);
  if (!parsed.success) {
    return parsed;
  }
  return { success: true, data: parseValidatedSuite(parsed.data) };
}

export function parseBenchmarkSuiteJsonText(json: string): BenchmarkSuite {
  return parseBenchmarkSuite(JSON.parse(json) as unknown);
}

export function serializeBenchmarkSuite(suite: BenchmarkSuite): BenchmarkSuiteJson {
  const serialized: BenchmarkSuiteJson = {
    schemaVersion: suite.schemaVersion,
    suiteId: suite.suiteId,
    suiteVersion: suite.suiteVersion,
    title: suite.title,
    description: suite.description,
    provenance: {
      classification: suite.provenance.classification,
      license: suite.provenance.license,
      sourceDescription: suite.provenance.sourceDescription,
    },
    allowedTraceSchemaVersions: [...suite.allowedTraceSchemaVersions].sort(compareCanonicalText),
    currency: suite.currency,
    repetitionsPerCase: serializeNonNegativeInteger(suite.repetitionsPerCase),
    cases: [...suite.cases].sort((left, right) => compareCanonicalText(left.caseId, right.caseId)),
    configurations: [...suite.configurations].sort((left, right) =>
      compareCanonicalText(left.configurationId, right.configurationId),
    ),
    dimensions: [...suite.dimensions]
      .map((dimension) => ({
        dimensionId: dimension.dimensionId,
        direction: dimension.direction,
        ...(dimension.denominatorKind === undefined
          ? {}
          : { denominatorKind: dimension.denominatorKind }),
      }))
      .sort((left, right) => compareCanonicalText(left.dimensionId, right.dimensionId)),
    guardrails: suite.guardrails
      .map(serializeGuardrail)
      .sort((left, right) => compareCanonicalText(left.guardrailId, right.guardrailId)),
  };
  return BenchmarkSuiteJsonSchema.parse(serialized);
}

export function serializeBenchmarkSuiteJsonText(suite: BenchmarkSuite): string {
  return JSON.stringify(serializeBenchmarkSuite(suite));
}

function parseValidatedRunSet(runSet: BenchmarkRunSetJson): BenchmarkRunSet {
  return {
    schemaVersion: runSet.schemaVersion,
    suiteDigest: runSet.suiteDigest,
    entries: runSet.entries.map((entry) => ({
      ...entry,
      repetition: parseNonNegativeInteger(entry.repetition),
    })),
  };
}

export function parseBenchmarkRunSet(input: unknown): BenchmarkRunSet {
  return parseValidatedRunSet(BenchmarkRunSetJsonSchema.parse(input));
}

export function safeParseBenchmarkRunSet(input: unknown): SafeParseBenchmarkRunSetResult {
  const parsed = BenchmarkRunSetJsonSchema.safeParse(input);
  if (!parsed.success) {
    return parsed;
  }
  return { success: true, data: parseValidatedRunSet(parsed.data) };
}

export function parseBenchmarkRunSetJsonText(json: string): BenchmarkRunSet {
  return parseBenchmarkRunSet(JSON.parse(json) as unknown);
}

export function serializeBenchmarkRunSet(runSet: BenchmarkRunSet): BenchmarkRunSetJson {
  const serializedEntries: BenchmarkRunEntryJson[] = runSet.entries
    .map((entry) => ({
      caseId: entry.caseId,
      caseVersion: entry.caseVersion,
      configurationId: entry.configurationId,
      configurationVersion: entry.configurationVersion,
      repetition: serializeNonNegativeInteger(entry.repetition),
      analysisRef: entry.analysisRef,
      candidateConfigurationDigest: entry.candidateConfigurationDigest,
    }))
    .sort(compareRunSetTupleOrder);

  return BenchmarkRunSetJsonSchema.parse({
    schemaVersion: runSet.schemaVersion,
    suiteDigest: runSet.suiteDigest,
    entries: serializedEntries,
  });
}

export function serializeBenchmarkRunSetJsonText(runSet: BenchmarkRunSet): string {
  return JSON.stringify(serializeBenchmarkRunSet(runSet));
}

function parseUncertainty(uncertainty: DescriptiveUncertaintyJson): DescriptiveUncertainty {
  return {
    eligibleSamples: parseNonNegativeInteger(uncertainty.eligibleSamples),
    unavailableSamples: parseNonNegativeInteger(uncertainty.unavailableSamples),
    caseCoverage: {
      observed: parseNonNegativeInteger(uncertainty.caseCoverage.observed),
      expected: parseNonNegativeInteger(uncertainty.caseCoverage.expected),
    },
    repetitionCoverage: {
      observed: parseNonNegativeInteger(uncertainty.repetitionCoverage.observed),
      expected: parseNonNegativeInteger(uncertainty.repetitionCoverage.expected),
    },
    ...(uncertainty.successes === undefined
      ? {}
      : { successes: parseNonNegativeInteger(uncertainty.successes) }),
    ...(uncertainty.failures === undefined
      ? {}
      : { failures: parseNonNegativeInteger(uncertainty.failures) }),
    ...(uncertainty.minimum === undefined ? {} : { minimum: parseAvailable(uncertainty.minimum) }),
    ...(uncertainty.maximum === undefined ? {} : { maximum: parseAvailable(uncertainty.maximum) }),
    ...(uncertainty.median === undefined ? {} : { median: parseAvailable(uncertainty.median) }),
    ...(uncertainty.p95 === undefined ? {} : { p95: parseAvailable(uncertainty.p95) }),
    inferentialConfidenceInterval: uncertainty.inferentialConfidenceInterval,
  };
}

function serializeUncertainty(uncertainty: DescriptiveUncertainty): DescriptiveUncertaintyJson {
  return {
    eligibleSamples: serializeNonNegativeInteger(uncertainty.eligibleSamples),
    unavailableSamples: serializeNonNegativeInteger(uncertainty.unavailableSamples),
    caseCoverage: {
      observed: serializeNonNegativeInteger(uncertainty.caseCoverage.observed),
      expected: serializeNonNegativeInteger(uncertainty.caseCoverage.expected),
    },
    repetitionCoverage: {
      observed: serializeNonNegativeInteger(uncertainty.repetitionCoverage.observed),
      expected: serializeNonNegativeInteger(uncertainty.repetitionCoverage.expected),
    },
    ...(uncertainty.successes === undefined
      ? {}
      : { successes: serializeNonNegativeInteger(uncertainty.successes) }),
    ...(uncertainty.failures === undefined
      ? {}
      : { failures: serializeNonNegativeInteger(uncertainty.failures) }),
    ...(uncertainty.minimum === undefined
      ? {}
      : { minimum: serializeAvailable(uncertainty.minimum) }),
    ...(uncertainty.maximum === undefined
      ? {}
      : { maximum: serializeAvailable(uncertainty.maximum) }),
    ...(uncertainty.median === undefined ? {} : { median: serializeAvailable(uncertainty.median) }),
    ...(uncertainty.p95 === undefined ? {} : { p95: serializeAvailable(uncertainty.p95) }),
    inferentialConfidenceInterval: {
      status: 'unavailable',
      reasonCode: 'inference.method_not_approved',
    },
  };
}

function parseDimensionResult(
  dimension: ConfigurationDimensionResultJson,
): ConfigurationDimensionResult {
  return {
    dimensionId: dimension.dimensionId,
    direction: dimension.direction,
    ...(dimension.denominatorKind === undefined
      ? {}
      : { denominatorKind: dimension.denominatorKind }),
    value: parseMetricValue(dimension.value),
    ...(dimension.currency === undefined ? {} : { currency: dimension.currency }),
    ...(dimension.pricingVersions === undefined
      ? {}
      : { pricingVersions: dimension.pricingVersions }),
    uncertainty: parseUncertainty(dimension.uncertainty),
  };
}

function serializeDimensionResult(
  dimension: ConfigurationDimensionResult,
): ConfigurationDimensionResultJson {
  return {
    dimensionId: dimension.dimensionId,
    direction: dimension.direction,
    ...(dimension.denominatorKind === undefined
      ? {}
      : { denominatorKind: dimension.denominatorKind }),
    value: serializeMetricValue(dimension.value),
    ...(dimension.currency === undefined ? {} : { currency: dimension.currency }),
    ...(dimension.pricingVersions === undefined
      ? {}
      : { pricingVersions: [...dimension.pricingVersions].sort(compareCanonicalText) }),
    uncertainty: serializeUncertainty(dimension.uncertainty),
  };
}

function parseCaseBreakdown(item: CaseConfigurationBreakdownJson): CaseConfigurationBreakdown {
  return {
    caseId: item.caseId,
    caseVersion: item.caseVersion,
    repetitionsObserved: parseNonNegativeInteger(item.repetitionsObserved),
    repetitionsExpected: parseNonNegativeInteger(item.repetitionsExpected),
    dimensions: item.dimensions.map((dimension) => ({
      dimensionId: dimension.dimensionId,
      value: parseMetricValue(dimension.value),
    })),
  };
}

function serializeCaseBreakdown(item: CaseConfigurationBreakdown): CaseConfigurationBreakdownJson {
  return {
    caseId: item.caseId,
    caseVersion: item.caseVersion,
    repetitionsObserved: serializeNonNegativeInteger(item.repetitionsObserved),
    repetitionsExpected: serializeNonNegativeInteger(item.repetitionsExpected),
    dimensions: item.dimensions
      .map((dimension) => ({
        dimensionId: dimension.dimensionId,
        value: serializeMetricValue(dimension.value),
      }))
      .sort((left, right) => compareCanonicalText(left.dimensionId, right.dimensionId)),
  };
}

function parseGuardrailEvaluation(item: GuardrailEvaluationJson): GuardrailEvaluation {
  return {
    guardrailId: item.guardrailId,
    kind: item.kind,
    passed: item.passed,
    ...(item.reasonCode === undefined ? {} : { reasonCode: item.reasonCode }),
    ...(item.observed === undefined ? {} : { observed: parseMetricValue(item.observed) }),
  };
}

function serializeGuardrailEvaluation(item: GuardrailEvaluation): GuardrailEvaluationJson {
  return {
    guardrailId: item.guardrailId,
    kind: item.kind,
    passed: item.passed,
    ...(item.reasonCode === undefined ? {} : { reasonCode: item.reasonCode }),
    ...(item.observed === undefined ? {} : { observed: serializeMetricValue(item.observed) }),
  };
}

function parseValidatedComparison(comparison: BenchmarkComparisonJson): BenchmarkComparison {
  return {
    schemaVersion: comparison.schemaVersion,
    comparisonId: comparison.comparisonId,
    comparatorVersion: comparison.comparatorVersion,
    suiteId: comparison.suiteId,
    suiteVersion: comparison.suiteVersion,
    suiteDigest: comparison.suiteDigest,
    runSetDigest: comparison.runSetDigest,
    sourceObservedThrough: comparison.sourceObservedThrough,
    scope: {
      ...comparison.scope,
      declaredCases: parseNonNegativeInteger(comparison.scope.declaredCases),
      declaredConfigurations: parseNonNegativeInteger(comparison.scope.declaredConfigurations),
      repetitionsPerCase: parseNonNegativeInteger(comparison.scope.repetitionsPerCase),
      totalExpectedRuns: parseNonNegativeInteger(comparison.scope.totalExpectedRuns),
      importedRuns: parseNonNegativeInteger(comparison.scope.importedRuns),
    },
    coverage: {
      casesDeclared: parseNonNegativeInteger(comparison.coverage.casesDeclared),
      casesCovered: parseNonNegativeInteger(comparison.coverage.casesCovered),
      configurationsDeclared: parseNonNegativeInteger(comparison.coverage.configurationsDeclared),
      configurationsComparable: parseNonNegativeInteger(
        comparison.coverage.configurationsComparable,
      ),
      expectedCells: parseNonNegativeInteger(comparison.coverage.expectedCells),
      importedCells: parseNonNegativeInteger(comparison.coverage.importedCells),
      completeMatrix: comparison.coverage.completeMatrix,
    },
    dimensions: comparison.dimensions,
    configurations: comparison.configurations.map((configuration) => ({
      ...configuration,
      coverage: {
        casesObserved: parseNonNegativeInteger(configuration.coverage.casesObserved),
        casesDeclared: parseNonNegativeInteger(configuration.coverage.casesDeclared),
        repetitionsObserved: parseNonNegativeInteger(configuration.coverage.repetitionsObserved),
        repetitionsExpected: parseNonNegativeInteger(configuration.coverage.repetitionsExpected),
      },
      dimensions: configuration.dimensions.map(parseDimensionResult),
      caseBreakdown: configuration.caseBreakdown.map(parseCaseBreakdown),
      guardrails: configuration.guardrails.map(parseGuardrailEvaluation),
    })),
    paretoFrontier: comparison.paretoFrontier,
    limitations: comparison.limitations,
  };
}

export function parseBenchmarkComparison(input: unknown): BenchmarkComparison {
  return parseValidatedComparison(BenchmarkComparisonJsonSchema.parse(input));
}

export function safeParseBenchmarkComparison(input: unknown): SafeParseBenchmarkComparisonResult {
  const parsed = BenchmarkComparisonJsonSchema.safeParse(input);
  if (!parsed.success) {
    return parsed;
  }
  return { success: true, data: parseValidatedComparison(parsed.data) };
}

export function parseBenchmarkComparisonJsonText(json: string): BenchmarkComparison {
  return parseBenchmarkComparison(JSON.parse(json) as unknown);
}

export function serializeBenchmarkComparison(
  comparison: BenchmarkComparison,
): BenchmarkComparisonJson {
  const serialized: BenchmarkComparisonJson = {
    schemaVersion: comparison.schemaVersion,
    comparisonId: comparison.comparisonId,
    comparatorVersion: comparison.comparatorVersion,
    suiteId: comparison.suiteId,
    suiteVersion: comparison.suiteVersion,
    suiteDigest: comparison.suiteDigest,
    runSetDigest: comparison.runSetDigest,
    sourceObservedThrough: comparison.sourceObservedThrough,
    scope: {
      suiteTitle: comparison.scope.suiteTitle,
      suiteClassification: comparison.scope.suiteClassification,
      allowedTraceSchemaVersions: [...comparison.scope.allowedTraceSchemaVersions].sort(
        compareCanonicalText,
      ),
      traceSchemaVersion: comparison.scope.traceSchemaVersion,
      analyzerVersion: comparison.scope.analyzerVersion,
      analysisConfigurationDigest: comparison.scope.analysisConfigurationDigest,
      ruleSetVersions: [...comparison.scope.ruleSetVersions].sort(compareCanonicalText),
      redactionPolicyVersion: comparison.scope.redactionPolicyVersion,
      currency: comparison.scope.currency,
      declaredCases: serializeNonNegativeInteger(comparison.scope.declaredCases),
      declaredConfigurations: serializeNonNegativeInteger(comparison.scope.declaredConfigurations),
      repetitionsPerCase: serializeNonNegativeInteger(comparison.scope.repetitionsPerCase),
      totalExpectedRuns: serializeNonNegativeInteger(comparison.scope.totalExpectedRuns),
      importedRuns: serializeNonNegativeInteger(comparison.scope.importedRuns),
    },
    coverage: {
      casesDeclared: serializeNonNegativeInteger(comparison.coverage.casesDeclared),
      casesCovered: serializeNonNegativeInteger(comparison.coverage.casesCovered),
      configurationsDeclared: serializeNonNegativeInteger(
        comparison.coverage.configurationsDeclared,
      ),
      configurationsComparable: serializeNonNegativeInteger(
        comparison.coverage.configurationsComparable,
      ),
      expectedCells: serializeNonNegativeInteger(comparison.coverage.expectedCells),
      importedCells: serializeNonNegativeInteger(comparison.coverage.importedCells),
      completeMatrix: comparison.coverage.completeMatrix,
    },
    dimensions: [...comparison.dimensions]
      .map((dimension) => ({
        dimensionId: dimension.dimensionId,
        direction: dimension.direction,
        ...(dimension.denominatorKind === undefined
          ? {}
          : { denominatorKind: dimension.denominatorKind }),
      }))
      .sort((left, right) => compareCanonicalText(left.dimensionId, right.dimensionId)),
    configurations: [...comparison.configurations]
      .map((configuration) => ({
        configurationId: configuration.configurationId,
        configurationVersion: configuration.configurationVersion,
        candidateConfigurationDigest: configuration.candidateConfigurationDigest,
        runtimeId: configuration.runtimeId,
        model: configuration.model,
        infrastructureClass: configuration.infrastructureClass,
        pricingCurrency: configuration.pricingCurrency,
        pricingVersions: [...configuration.pricingVersions].sort(compareCanonicalText),
        eligible: configuration.eligible,
        eligibilityReasons: [...configuration.eligibilityReasons].sort(compareCanonicalText),
        coverage: {
          casesObserved: serializeNonNegativeInteger(configuration.coverage.casesObserved),
          casesDeclared: serializeNonNegativeInteger(configuration.coverage.casesDeclared),
          repetitionsObserved: serializeNonNegativeInteger(
            configuration.coverage.repetitionsObserved,
          ),
          repetitionsExpected: serializeNonNegativeInteger(
            configuration.coverage.repetitionsExpected,
          ),
        },
        dimensions: configuration.dimensions
          .map(serializeDimensionResult)
          .sort((left, right) => compareCanonicalText(left.dimensionId, right.dimensionId)),
        caseBreakdown: configuration.caseBreakdown
          .map(serializeCaseBreakdown)
          .sort((left, right) => compareCanonicalText(left.caseId, right.caseId)),
        guardrails: configuration.guardrails
          .map(serializeGuardrailEvaluation)
          .sort((left, right) => compareCanonicalText(left.guardrailId, right.guardrailId)),
        paretoStatus: configuration.paretoStatus,
        dominatedBy: [...configuration.dominatedBy].sort(compareCanonicalText),
        dominanceWitnesses: [...configuration.dominanceWitnesses]
          .map((witness) => ({
            dominatingConfigurationId: witness.dominatingConfigurationId,
            strictlyBetterDimensions: [...witness.strictlyBetterDimensions].sort(
              compareCanonicalText,
            ),
            equalDimensions: [...witness.equalDimensions].sort(compareCanonicalText),
          }))
          .sort((left, right) =>
            compareCanonicalText(left.dominatingConfigurationId, right.dominatingConfigurationId),
          ),
      }))
      .sort((left, right) => compareCanonicalText(left.configurationId, right.configurationId)),
    paretoFrontier: {
      comparableConfigurations: [...comparison.paretoFrontier.comparableConfigurations].sort(
        compareCanonicalText,
      ),
      nonDominatedConfigurationIds: [
        ...comparison.paretoFrontier.nonDominatedConfigurationIds,
      ].sort(compareCanonicalText),
      dominatedConfigurationIds: [...comparison.paretoFrontier.dominatedConfigurationIds].sort(
        compareCanonicalText,
      ),
      ineligibleConfigurationIds: [...comparison.paretoFrontier.ineligibleConfigurationIds].sort(
        compareCanonicalText,
      ),
      selectionPolicy: 'non_dominated_set_only',
      autoApplied: false,
    },
    limitations: [...comparison.limitations]
      .map((limitation) => ({
        limitationId: limitation.limitationId,
        code: limitation.code,
        severity: limitation.severity,
        scope: limitation.scope,
        targetIds: [...limitation.targetIds].sort(compareCanonicalText),
        message: limitation.message,
      }))
      .sort(compareBenchmarkLimitations),
  };

  return BenchmarkComparisonJsonSchema.parse(serialized);
}

export function serializeBenchmarkComparisonJsonText(comparison: BenchmarkComparison): string {
  return JSON.stringify(serializeBenchmarkComparison(comparison));
}

export type {
  BenchmarkCaseJson,
  BenchmarkComparisonJson,
  BenchmarkLimitationJson,
  BenchmarkProvenanceJson,
  BenchmarkRunSetJson,
  BenchmarkSuiteJson,
  CandidateConfigurationJson,
  ComparisonDimensionJson,
  DominanceWitnessJson,
  ParetoFrontierJson,
};
