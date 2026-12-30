import {
  BENCHMARK_MODEL_LIMITS,
  computeComparisonId,
  computeRunSetDigest,
  computeSuiteDigest,
  parseBenchmarkComparison,
  parseBenchmarkRunSet,
  parseBenchmarkSuite,
  serializeBenchmarkComparison,
  serializeBenchmarkRunSet,
  serializeBenchmarkSuite,
  type BenchmarkCaseJson,
  type BenchmarkComparison,
  type BenchmarkDimensionId,
  type BenchmarkLimitationJson,
  type BenchmarkRunEntry,
  type BenchmarkRunSet,
  type BenchmarkSuite,
  type CandidateConfigurationJson,
  type CaseConfigurationBreakdown,
  type CaseDimensionAggregate,
  type ComparisonDimensionJson,
  type ComparisonGuardrail,
  type ConfigurationComparison,
  type ConfigurationDimensionResult,
  type DescriptiveUncertainty,
  type GuardrailEvaluation,
  type RunSetDigestEntryInput,
  type TraceSchemaVersion,
} from '@nexus-lens/benchmark-model';
import {
  COMPLETENESS_DIMENSIONS,
  REPORT_MODEL_LIMITS,
  compareCanonicalText,
  parseLensAnalysis,
  serializeLensAnalysis,
  type AvailableMetricValue,
  type CompletenessDimensionName,
  type LensAnalysis,
  type Metric,
  type MetricValue,
  type RationalValue,
} from '@nexus-lens/report-model';

import { BENCHMARK_ERROR_CODES, BenchmarkCoreError } from './errors.js';
import {
  addRationals,
  compareAvailableMetricValues,
  compareBigInts,
  compareRationals,
  divideRationalByBigInt,
  nearestRankFromSorted,
  reduceRational,
} from './exact.js';
import { evaluateParetoFrontier } from './pareto.js';

export const COMPARATOR_VERSION = '0.2.0' as const;

interface AnalysisCompatibilityBaseline {
  readonly traceSchemaVersion: TraceSchemaVersion;
  readonly analyzerVersion: string;
  readonly analysisConfigurationDigest: string;
  readonly ruleSetVersions: readonly string[];
  readonly redactionPolicyVersion: string;
}

interface CaseAccumulator {
  readonly caseSpec: BenchmarkCaseJson;
  repetitionsObserved: bigint;
  tasksCompleted: bigint;
  tasksFailed: bigint;
  missingCompletionEvidence: bigint;
  taskDurations: bigint[];
  missingLatencyEvidence: bigint;
  resultsAccepted: bigint;
  resultsCorrected: bigint;
  knownResults: bigint;
  missingAcceptanceEvidence: bigint;
  qualitySamples: RationalValue[];
  qualitySum: RationalValue;
  missingQualityEvidence: bigint;
  achievedOutcomes: bigint;
  totalCostMicros: bigint;
  pricedRuns: bigint;
  missingPricingEvidence: bigint;
  currencyMismatch: boolean;
  perRunCostPerOutcome: RationalValue[];
  totalCorrectionDurationMs: bigint;
  correctionDurationSamples: bigint[];
  missingCorrectionDurationEvidence: bigint;
  readonly pricingVersions: Set<string>;
}

interface ConfigurationAccumulator {
  readonly spec: CandidateConfigurationJson;
  readonly cases: Map<string, CaseAccumulator>;
  readonly findingsBySeverity: Record<'info' | 'low' | 'medium' | 'high', bigint>;
  readonly observedFindingRules: Set<string>;
  readonly completeDimensionRuns: Record<CompletenessDimensionName, bigint>;
  totalRuns: bigint;
  currencyMismatch: boolean;
  readonly pricingVersions: Set<string>;
}

export interface BenchmarkRunArtifact {
  readonly entry: BenchmarkRunEntry;
  readonly analysis: LensAnalysis;
}

function cellKey(configurationId: string, caseId: string, repetition: bigint): string {
  return `${configurationId}\u0000${caseId}\u0000${repetition.toString(10)}`;
}

function compareTimestamp(left: string, right: string): number {
  const difference = Date.parse(left) - Date.parse(right);
  return difference === 0 ? compareCanonicalText(left, right) : difference;
}

function sameSortedStrings(left: readonly string[], right: readonly string[]): boolean {
  return left.length === right.length && left.every((value, index) => value === right[index]);
}

function findMetric(
  analysis: LensAnalysis,
  metricId: string,
  requiredLabels: Readonly<Record<string, string>> = {},
): Metric | undefined {
  const keys = Object.keys(requiredLabels);
  return analysis.metrics.items.find(
    (item) =>
      item.metricId === metricId &&
      item.labels.length === keys.length &&
      item.labels.every((label) => requiredLabels[label.name] === label.value),
  );
}

function labelValue(metric: Metric, name: string): string | undefined {
  return metric.labels.find((label) => label.name === name)?.value;
}

function newCaseAccumulator(caseSpec: BenchmarkCaseJson): CaseAccumulator {
  return {
    caseSpec,
    repetitionsObserved: 0n,
    tasksCompleted: 0n,
    tasksFailed: 0n,
    missingCompletionEvidence: 0n,
    taskDurations: [],
    missingLatencyEvidence: 0n,
    resultsAccepted: 0n,
    resultsCorrected: 0n,
    knownResults: 0n,
    missingAcceptanceEvidence: 0n,
    qualitySamples: [],
    qualitySum: { numerator: 0n, denominator: 1n },
    missingQualityEvidence: 0n,
    achievedOutcomes: 0n,
    totalCostMicros: 0n,
    pricedRuns: 0n,
    missingPricingEvidence: 0n,
    currencyMismatch: false,
    perRunCostPerOutcome: [],
    totalCorrectionDurationMs: 0n,
    correctionDurationSamples: [],
    missingCorrectionDurationEvidence: 0n,
    pricingVersions: new Set(),
  };
}

function newConfigurationAccumulator(
  spec: CandidateConfigurationJson,
  cases: readonly BenchmarkCaseJson[],
): ConfigurationAccumulator {
  const caseMap = new Map<string, CaseAccumulator>();
  for (const caseSpec of cases) {
    caseMap.set(caseSpec.caseId, newCaseAccumulator(caseSpec));
  }
  return {
    spec,
    cases: caseMap,
    findingsBySeverity: { info: 0n, low: 0n, medium: 0n, high: 0n },
    observedFindingRules: new Set(),
    completeDimensionRuns: {
      lifecycle: 0n,
      usage: 0n,
      pricing: 0n,
      outcomes: 0n,
      quality: 0n,
      routing: 0n,
    },
    totalRuns: 0n,
    currencyMismatch: false,
    pricingVersions: new Set(),
  };
}

function addPricingVersionBounded(target: Set<string>, version: string): void {
  if (!target.has(version) && target.size >= REPORT_MODEL_LIMITS.ruleSets) {
    throw new BenchmarkCoreError(
      BENCHMARK_ERROR_CODES.resourceLimit,
      'resource',
      'Observed pricing versions exceed the bounded report limit.',
    );
  }
  target.add(version);
}

function durationStats(samples: readonly bigint[]): {
  readonly minimum?: AvailableMetricValue;
  readonly maximum?: AvailableMetricValue;
  readonly median?: AvailableMetricValue;
  readonly p95?: AvailableMetricValue;
} {
  if (samples.length === 0) {
    return {};
  }
  const sorted = [...samples].sort(compareBigInts);
  const minimum = sorted[0];
  const maximum = sorted[sorted.length - 1];
  const median = nearestRankFromSorted(sorted, 50n, 100n);
  const p95 = nearestRankFromSorted(sorted, 95n, 100n);
  return {
    ...(minimum === undefined ? {} : { minimum: { kind: 'duration_ms', value: minimum } }),
    ...(maximum === undefined ? {} : { maximum: { kind: 'duration_ms', value: maximum } }),
    ...(median === undefined ? {} : { median: { kind: 'duration_ms', value: median } }),
    ...(p95 === undefined ? {} : { p95: { kind: 'duration_ms', value: p95 } }),
  };
}

function ratioStats(samples: readonly RationalValue[]): {
  readonly minimum?: AvailableMetricValue;
  readonly maximum?: AvailableMetricValue;
  readonly median?: AvailableMetricValue;
  readonly p95?: AvailableMetricValue;
} {
  if (samples.length === 0) {
    return {};
  }
  const sorted = [...samples].sort(compareRationals);
  const minimum = sorted[0];
  const maximum = sorted[sorted.length - 1];
  const median = nearestRankFromSorted(sorted, 50n, 100n);
  const p95 = nearestRankFromSorted(sorted, 95n, 100n);
  return {
    ...(minimum === undefined ? {} : { minimum: { kind: 'ratio', ...minimum } }),
    ...(maximum === undefined ? {} : { maximum: { kind: 'ratio', ...maximum } }),
    ...(median === undefined ? {} : { median: { kind: 'ratio', ...median } }),
    ...(p95 === undefined ? {} : { p95: { kind: 'ratio', ...p95 } }),
  };
}

function buildCaseDimensionAggregate(
  caseAccumulator: CaseAccumulator,
  dimension: ComparisonDimensionJson,
  suiteCurrency: string,
): CaseDimensionAggregate {
  const expectedReps = caseAccumulator.repetitionsObserved;
  switch (dimension.dimensionId) {
    case 'quality': {
      if (
        caseAccumulator.missingQualityEvidence > 0n ||
        caseAccumulator.qualitySamples.length === 0
      ) {
        return {
          dimensionId: 'quality',
          value: { kind: 'unavailable', reasonCode: 'quality.incomplete' },
        };
      }
      const mean = divideRationalByBigInt(
        caseAccumulator.qualitySum,
        BigInt(caseAccumulator.qualitySamples.length),
      );
      return { dimensionId: 'quality', value: { kind: 'ratio', ...mean } };
    }
    case 'cost_per_accepted_outcome': {
      if (caseAccumulator.currencyMismatch) {
        return {
          dimensionId: 'cost_per_accepted_outcome',
          value: { kind: 'unavailable', reasonCode: 'pricing.currency_mismatch' },
        };
      }
      if (
        caseAccumulator.missingPricingEvidence > 0n ||
        caseAccumulator.pricedRuns !== expectedReps
      ) {
        return {
          dimensionId: 'cost_per_accepted_outcome',
          value: { kind: 'unavailable', reasonCode: 'pricing.incomplete' },
        };
      }
      if (caseAccumulator.achievedOutcomes <= 0n) {
        return {
          dimensionId: 'cost_per_accepted_outcome',
          value: { kind: 'unavailable', reasonCode: 'denominator.no_accepted_outcomes' },
        };
      }
      void suiteCurrency;
      return {
        dimensionId: 'cost_per_accepted_outcome',
        value: {
          kind: 'ratio',
          numerator: caseAccumulator.totalCostMicros,
          denominator: caseAccumulator.achievedOutcomes,
        },
      };
    }
    case 'end_to_end_latency_ms': {
      if (
        caseAccumulator.missingLatencyEvidence > 0n ||
        caseAccumulator.taskDurations.length === 0
      ) {
        return {
          dimensionId: 'end_to_end_latency_ms',
          value: { kind: 'unavailable', reasonCode: 'latency.incomplete' },
        };
      }
      const sorted = [...caseAccumulator.taskDurations].sort(compareBigInts);
      const p95 = nearestRankFromSorted(sorted, 95n, 100n);
      return {
        dimensionId: 'end_to_end_latency_ms',
        value:
          p95 === undefined
            ? { kind: 'unavailable', reasonCode: 'latency.incomplete' }
            : { kind: 'duration_ms', value: p95 },
      };
    }
    case 'completion_rate': {
      const terminal = caseAccumulator.tasksCompleted + caseAccumulator.tasksFailed;
      if (caseAccumulator.missingCompletionEvidence > 0n || terminal <= 0n) {
        return {
          dimensionId: 'completion_rate',
          value: { kind: 'unavailable', reasonCode: 'completion.incomplete' },
        };
      }
      return {
        dimensionId: 'completion_rate',
        value: { kind: 'ratio', numerator: caseAccumulator.tasksCompleted, denominator: terminal },
      };
    }
    case 'acceptance_rate': {
      if (caseAccumulator.missingAcceptanceEvidence > 0n || caseAccumulator.knownResults <= 0n) {
        return {
          dimensionId: 'acceptance_rate',
          value: { kind: 'unavailable', reasonCode: 'acceptance.incomplete' },
        };
      }
      return {
        dimensionId: 'acceptance_rate',
        value: {
          kind: 'ratio',
          numerator: caseAccumulator.resultsAccepted,
          denominator: caseAccumulator.knownResults,
        },
      };
    }
    case 'human_correction_rate': {
      if (caseAccumulator.missingAcceptanceEvidence > 0n || caseAccumulator.knownResults <= 0n) {
        return {
          dimensionId: 'human_correction_rate',
          value: { kind: 'unavailable', reasonCode: 'correction.incomplete' },
        };
      }
      return {
        dimensionId: 'human_correction_rate',
        value: {
          kind: 'ratio',
          numerator: caseAccumulator.resultsCorrected,
          denominator: caseAccumulator.knownResults,
        },
      };
    }
    case 'human_correction_time_ms': {
      if (
        caseAccumulator.missingCorrectionDurationEvidence > 0n ||
        caseAccumulator.correctionDurationSamples.length === 0
      ) {
        return {
          dimensionId: 'human_correction_time_ms',
          value: { kind: 'unavailable', reasonCode: 'duration.correction_not_observed' },
        };
      }
      const denominatorKind = dimension.denominatorKind ?? 'accepted_outcomes';
      const denominator =
        denominatorKind === 'corrected_results'
          ? caseAccumulator.resultsCorrected
          : caseAccumulator.achievedOutcomes;
      if (denominator <= 0n) {
        return {
          dimensionId: 'human_correction_time_ms',
          value: {
            kind: 'unavailable',
            reasonCode:
              denominatorKind === 'corrected_results'
                ? 'denominator.no_corrected_results'
                : 'denominator.no_accepted_outcomes',
          },
        };
      }
      return {
        dimensionId: 'human_correction_time_ms',
        value: {
          kind: 'ratio',
          numerator: caseAccumulator.totalCorrectionDurationMs,
          denominator,
        },
      };
    }
  }
}

function buildConfigurationDimensionResult(
  configAccumulator: ConfigurationAccumulator,
  dimension: ComparisonDimensionJson,
  suite: BenchmarkSuite,
): ConfigurationDimensionResult {
  const cases = [...configAccumulator.cases.values()];
  const casesDeclared = BigInt(suite.cases.length);
  const repetitionsExpected = casesDeclared * suite.repetitionsPerCase;

  const baseUncertainty = (
    eligibleSamples: bigint,
    unavailableSamples: bigint,
    casesCovered: bigint,
    extra: Partial<DescriptiveUncertainty> = {},
  ): DescriptiveUncertainty => ({
    eligibleSamples,
    unavailableSamples,
    caseCoverage: { observed: casesCovered, expected: casesDeclared },
    repetitionCoverage: { observed: eligibleSamples, expected: repetitionsExpected },
    ...extra,
    inferentialConfidenceInterval: {
      status: 'unavailable',
      reasonCode: 'inference.method_not_approved',
    },
  });

  switch (dimension.dimensionId) {
    case 'quality': {
      let eligibleSamples = 0n;
      let unavailableSamples = 0n;
      let casesCovered = 0n;
      const allSamples: RationalValue[] = [];
      let caseMeanSum: RationalValue = { numerator: 0n, denominator: 1n };
      let completeCaseMeans = 0n;

      for (const item of cases) {
        eligibleSamples += BigInt(item.qualitySamples.length);
        unavailableSamples += item.missingQualityEvidence;
        if (item.qualitySamples.length > 0 && item.missingQualityEvidence === 0n) {
          casesCovered += 1n;
          const caseMean = divideRationalByBigInt(
            item.qualitySum,
            BigInt(item.qualitySamples.length),
          );
          caseMeanSum = addRationals(caseMeanSum, caseMean);
          completeCaseMeans += 1n;
        }
        allSamples.push(...item.qualitySamples);
      }

      const value: MetricValue =
        unavailableSamples > 0n || completeCaseMeans !== casesDeclared || casesDeclared === 0n
          ? { kind: 'unavailable', reasonCode: 'quality.incomplete' }
          : {
              kind: 'ratio',
              ...divideRationalByBigInt(caseMeanSum, casesDeclared),
            };
      return {
        dimensionId: 'quality',
        direction: dimension.direction,
        value,
        uncertainty: baseUncertainty(
          eligibleSamples,
          unavailableSamples,
          casesCovered,
          ratioStats(allSamples),
        ),
      };
    }
    case 'cost_per_accepted_outcome': {
      let totalCostMicros = 0n;
      let totalAchievedOutcomes = 0n;
      let eligibleSamples = 0n;
      let unavailableSamples = 0n;
      let casesCovered = 0n;
      const perRunSamples: RationalValue[] = [];
      const currencyMismatch =
        configAccumulator.currencyMismatch ||
        configAccumulator.spec.pricingCurrency !== suite.currency;

      for (const item of cases) {
        totalCostMicros += item.totalCostMicros;
        totalAchievedOutcomes += item.achievedOutcomes;
        eligibleSamples += item.pricedRuns;
        unavailableSamples += item.missingPricingEvidence;
        if (item.missingPricingEvidence === 0n && !item.currencyMismatch && item.pricedRuns > 0n) {
          casesCovered += 1n;
        }
        perRunSamples.push(...item.perRunCostPerOutcome);
      }

      const pricingVersions = [...configAccumulator.pricingVersions].sort(compareCanonicalText);
      let value: MetricValue;
      if (currencyMismatch) {
        value = { kind: 'unavailable', reasonCode: 'pricing.currency_mismatch' };
      } else if (unavailableSamples > 0n || eligibleSamples !== repetitionsExpected) {
        value = { kind: 'unavailable', reasonCode: 'pricing.incomplete' };
      } else if (totalAchievedOutcomes <= 0n) {
        value = { kind: 'unavailable', reasonCode: 'denominator.no_accepted_outcomes' };
      } else {
        value = {
          kind: 'ratio',
          numerator: totalCostMicros,
          denominator: totalAchievedOutcomes,
        };
      }

      return {
        dimensionId: 'cost_per_accepted_outcome',
        direction: dimension.direction,
        value,
        ...(value.kind === 'unavailable'
          ? {}
          : {
              currency: suite.currency,
              ...(pricingVersions.length > 0 ? { pricingVersions } : {}),
            }),
        uncertainty: baseUncertainty(
          eligibleSamples,
          unavailableSamples,
          casesCovered,
          ratioStats(perRunSamples),
        ),
      };
    }
    case 'end_to_end_latency_ms': {
      const allDurations: bigint[] = [];
      let unavailableSamples = 0n;
      let casesCovered = 0n;
      for (const item of cases) {
        allDurations.push(...item.taskDurations);
        unavailableSamples += item.missingLatencyEvidence;
        if (item.missingLatencyEvidence === 0n && item.taskDurations.length > 0) {
          casesCovered += 1n;
        }
      }
      const stats = durationStats(allDurations);
      const value: MetricValue =
        unavailableSamples > 0n || stats.p95 === undefined
          ? { kind: 'unavailable', reasonCode: 'latency.incomplete' }
          : stats.p95;
      return {
        dimensionId: 'end_to_end_latency_ms',
        direction: dimension.direction,
        value,
        uncertainty: baseUncertainty(
          BigInt(allDurations.length),
          unavailableSamples,
          casesCovered,
          stats,
        ),
      };
    }
    case 'completion_rate': {
      let completed = 0n;
      let failed = 0n;
      let unavailableSamples = 0n;
      let casesCovered = 0n;
      for (const item of cases) {
        completed += item.tasksCompleted;
        failed += item.tasksFailed;
        unavailableSamples += item.missingCompletionEvidence;
        if (item.missingCompletionEvidence === 0n && item.tasksCompleted + item.tasksFailed > 0n) {
          casesCovered += 1n;
        }
      }
      const terminal = completed + failed;
      const value: MetricValue =
        unavailableSamples > 0n || terminal <= 0n
          ? { kind: 'unavailable', reasonCode: 'completion.incomplete' }
          : { kind: 'ratio', numerator: completed, denominator: terminal };
      return {
        dimensionId: 'completion_rate',
        direction: dimension.direction,
        value,
        uncertainty: baseUncertainty(terminal, unavailableSamples, casesCovered, {
          successes: completed,
          failures: failed,
        }),
      };
    }
    case 'acceptance_rate': {
      let accepted = 0n;
      let known = 0n;
      let eligibleRuns = 0n;
      let unavailableRuns = 0n;
      let casesCovered = 0n;
      for (const item of cases) {
        accepted += item.resultsAccepted;
        known += item.knownResults;
        const observedRuns = item.repetitionsObserved - item.missingAcceptanceEvidence;
        eligibleRuns += observedRuns;
        unavailableRuns += item.missingAcceptanceEvidence;
        if (item.missingAcceptanceEvidence === 0n && observedRuns > 0n) {
          casesCovered += 1n;
        }
      }
      const value: MetricValue =
        unavailableRuns > 0n || known <= 0n
          ? { kind: 'unavailable', reasonCode: 'acceptance.incomplete' }
          : { kind: 'ratio', numerator: accepted, denominator: known };
      return {
        dimensionId: 'acceptance_rate',
        direction: dimension.direction,
        value,
        uncertainty: baseUncertainty(eligibleRuns, unavailableRuns, casesCovered, {
          successes: accepted,
          failures: known - accepted,
        }),
      };
    }
    case 'human_correction_rate': {
      let corrected = 0n;
      let known = 0n;
      let eligibleRuns = 0n;
      let unavailableRuns = 0n;
      let casesCovered = 0n;
      for (const item of cases) {
        corrected += item.resultsCorrected;
        known += item.knownResults;
        const observedRuns = item.repetitionsObserved - item.missingAcceptanceEvidence;
        eligibleRuns += observedRuns;
        unavailableRuns += item.missingAcceptanceEvidence;
        if (item.missingAcceptanceEvidence === 0n && observedRuns > 0n) {
          casesCovered += 1n;
        }
      }
      const value: MetricValue =
        unavailableRuns > 0n || known <= 0n
          ? { kind: 'unavailable', reasonCode: 'correction.incomplete' }
          : { kind: 'ratio', numerator: corrected, denominator: known };
      return {
        dimensionId: 'human_correction_rate',
        direction: dimension.direction,
        value,
        uncertainty: baseUncertainty(eligibleRuns, unavailableRuns, casesCovered, {
          successes: corrected,
          failures: known - corrected,
        }),
      };
    }
    case 'human_correction_time_ms': {
      let totalCorrectionMs = 0n;
      let totalAchievedOutcomes = 0n;
      let totalCorrectedResults = 0n;
      let unavailableSamples = 0n;
      let casesCovered = 0n;
      const samples: bigint[] = [];
      for (const item of cases) {
        totalCorrectionMs += item.totalCorrectionDurationMs;
        totalAchievedOutcomes += item.achievedOutcomes;
        totalCorrectedResults += item.resultsCorrected;
        unavailableSamples += item.missingCorrectionDurationEvidence;
        samples.push(...item.correctionDurationSamples);
        if (
          item.missingCorrectionDurationEvidence === 0n &&
          item.correctionDurationSamples.length > 0
        ) {
          casesCovered += 1n;
        }
      }
      const denominatorKind = dimension.denominatorKind ?? 'accepted_outcomes';
      const denominator =
        denominatorKind === 'corrected_results' ? totalCorrectedResults : totalAchievedOutcomes;
      let value: MetricValue;
      if (unavailableSamples > 0n || BigInt(samples.length) !== repetitionsExpected) {
        value = { kind: 'unavailable', reasonCode: 'duration.correction_not_observed' };
      } else if (denominator <= 0n) {
        value = {
          kind: 'unavailable',
          reasonCode:
            denominatorKind === 'corrected_results'
              ? 'denominator.no_corrected_results'
              : 'denominator.no_accepted_outcomes',
        };
      } else {
        value = {
          kind: 'ratio',
          numerator: totalCorrectionMs,
          denominator,
        };
      }
      return {
        dimensionId: 'human_correction_time_ms',
        direction: dimension.direction,
        denominatorKind,
        value,
        uncertainty: baseUncertainty(
          BigInt(samples.length),
          unavailableSamples,
          casesCovered,
          durationStats(samples),
        ),
      };
    }
  }
}

function evaluateGuardrail(
  guardrail: ComparisonGuardrail,
  configAccumulator: ConfigurationAccumulator,
  dimensionsById: ReadonlyMap<BenchmarkDimensionId, ConfigurationDimensionResult>,
  expectedRuns: bigint,
): GuardrailEvaluation {
  switch (guardrail.kind) {
    case 'min_dimension': {
      const dimension = dimensionsById.get(guardrail.dimensionId);
      if (dimension === undefined || dimension.value.kind === 'unavailable') {
        return {
          guardrailId: guardrail.guardrailId,
          kind: guardrail.kind,
          passed: false,
          reasonCode: 'guardrail.dimension_unavailable',
          ...(dimension === undefined ? {} : { observed: dimension.value }),
        };
      }
      const compared = compareAvailableMetricValues(dimension.value, guardrail.threshold);
      if (compared === undefined) {
        return {
          guardrailId: guardrail.guardrailId,
          kind: guardrail.kind,
          passed: false,
          reasonCode: 'guardrail.incomparable_threshold',
          observed: dimension.value,
        };
      }
      return {
        guardrailId: guardrail.guardrailId,
        kind: guardrail.kind,
        passed: compared >= 0,
        ...(compared >= 0 ? {} : { reasonCode: 'guardrail.below_minimum' }),
        observed: dimension.value,
      };
    }
    case 'max_dimension': {
      const dimension = dimensionsById.get(guardrail.dimensionId);
      if (dimension === undefined || dimension.value.kind === 'unavailable') {
        return {
          guardrailId: guardrail.guardrailId,
          kind: guardrail.kind,
          passed: false,
          reasonCode: 'guardrail.dimension_unavailable',
          ...(dimension === undefined ? {} : { observed: dimension.value }),
        };
      }
      const compared = compareAvailableMetricValues(dimension.value, guardrail.threshold);
      if (compared === undefined) {
        return {
          guardrailId: guardrail.guardrailId,
          kind: guardrail.kind,
          passed: false,
          reasonCode: 'guardrail.incomparable_threshold',
          observed: dimension.value,
        };
      }
      return {
        guardrailId: guardrail.guardrailId,
        kind: guardrail.kind,
        passed: compared <= 0,
        ...(compared <= 0 ? {} : { reasonCode: 'guardrail.above_maximum' }),
        observed: dimension.value,
      };
    }
    case 'max_findings_by_severity': {
      const observedCount = configAccumulator.findingsBySeverity[guardrail.severity];
      const passed = observedCount <= guardrail.maxCount;
      return {
        guardrailId: guardrail.guardrailId,
        kind: guardrail.kind,
        passed,
        ...(passed ? {} : { reasonCode: 'guardrail.finding_severity_exceeded' }),
        observed: { kind: 'count', value: observedCount },
      };
    }
    case 'forbid_rule_finding': {
      const violated = configAccumulator.observedFindingRules.has(guardrail.ruleId);
      return {
        guardrailId: guardrail.guardrailId,
        kind: guardrail.kind,
        passed: !violated,
        ...(violated ? { reasonCode: 'guardrail.forbidden_rule_triggered' } : {}),
        observed: { kind: 'count', value: violated ? 1n : 0n },
      };
    }
    case 'require_complete_dimension': {
      const completeRuns = configAccumulator.completeDimensionRuns[guardrail.completenessDimension];
      const passed = completeRuns === expectedRuns;
      return {
        guardrailId: guardrail.guardrailId,
        kind: guardrail.kind,
        passed,
        ...(passed ? {} : { reasonCode: 'guardrail.completeness_required' }),
        observed: { kind: 'ratio', numerator: completeRuns, denominator: expectedRuns },
      };
    }
  }
}

export class StreamingBenchmarkComparator {
  readonly #suite: BenchmarkSuite;
  readonly #suiteDigest: string;
  readonly #runSet: BenchmarkRunSet;
  readonly #casesById: ReadonlyMap<string, BenchmarkCaseJson>;
  readonly #configsById: ReadonlyMap<string, CandidateConfigurationJson>;
  readonly #expectedCells: ReadonlySet<string>;
  readonly #declaredRunEntries: ReadonlyMap<string, BenchmarkRunEntry>;
  readonly #consumedCells = new Set<string>();
  readonly #runSetDigestEntries: RunSetDigestEntryInput[] = [];
  readonly #configAccumulators = new Map<string, ConfigurationAccumulator>();
  #baseline: AnalysisCompatibilityBaseline | undefined;
  #sourceObservedThrough: string | undefined;
  #finalized: BenchmarkComparison | undefined;
  #failure: Error | undefined;

  constructor(suite: BenchmarkSuite, runSet: BenchmarkRunSet) {
    this.#suite = parseBenchmarkSuite(serializeBenchmarkSuite(suite));
    this.#suiteDigest = computeSuiteDigest(this.#suite);
    this.#runSet = parseBenchmarkRunSet(serializeBenchmarkRunSet(runSet));

    if (this.#runSet.suiteDigest !== this.#suiteDigest) {
      throw new BenchmarkCoreError(
        BENCHMARK_ERROR_CODES.suiteDigestMismatch,
        'schema',
        'Run-set suiteDigest does not match the canonical benchmark suite digest.',
      );
    }

    this.#casesById = new Map(this.#suite.cases.map((item) => [item.caseId, item]));
    this.#configsById = new Map(
      this.#suite.configurations.map((item) => [item.configurationId, item]),
    );

    const expected = new Set<string>();
    for (const configuration of this.#suite.configurations) {
      this.#configAccumulators.set(
        configuration.configurationId,
        newConfigurationAccumulator(configuration, this.#suite.cases),
      );
      for (const caseSpec of this.#suite.cases) {
        for (let repetition = 1n; repetition <= this.#suite.repetitionsPerCase; repetition += 1n) {
          expected.add(cellKey(configuration.configurationId, caseSpec.caseId, repetition));
        }
      }
    }
    this.#expectedCells = expected;

    const declaredEntries = new Map<string, BenchmarkRunEntry>();
    for (const entry of this.#runSet.entries) {
      const caseSpec = this.#casesById.get(entry.caseId);
      const configSpec = this.#configsById.get(entry.configurationId);
      if (
        caseSpec === undefined ||
        configSpec === undefined ||
        caseSpec.caseVersion !== entry.caseVersion ||
        configSpec.configurationVersion !== entry.configurationVersion ||
        configSpec.candidateConfigurationDigest !== entry.candidateConfigurationDigest ||
        entry.repetition < 1n ||
        entry.repetition > this.#suite.repetitionsPerCase
      ) {
        throw new BenchmarkCoreError(
          BENCHMARK_ERROR_CODES.matrixMismatch,
          'schema',
          'Run-set entry does not match the declared benchmark suite cases, configurations, or repetitions.',
        );
      }
      const key = cellKey(entry.configurationId, entry.caseId, entry.repetition);
      if (declaredEntries.has(key)) {
        throw new BenchmarkCoreError(
          BENCHMARK_ERROR_CODES.duplicateCell,
          'schema',
          'Run set contains duplicate case/configuration/repetition entries.',
        );
      }
      declaredEntries.set(key, entry);
    }

    if (declaredEntries.size !== this.#expectedCells.size) {
      throw new BenchmarkCoreError(
        BENCHMARK_ERROR_CODES.matrixMismatch,
        'schema',
        'Run set does not cover the complete declared case/configuration/repetition matrix.',
      );
    }
    this.#declaredRunEntries = declaredEntries;
  }

  consume(entry: BenchmarkRunEntry, sourceAnalysis: LensAnalysis): void {
    if (this.#finalized !== undefined) {
      throw new BenchmarkCoreError(
        BENCHMARK_ERROR_CODES.alreadyFinalized,
        'analysis',
        'Benchmark comparator is already finalized.',
      );
    }
    if (this.#failure !== undefined) {
      throw this.#failure;
    }

    try {
      this.#consumeInternal(entry, sourceAnalysis);
    } catch (error) {
      const failure =
        error instanceof Error
          ? error
          : new BenchmarkCoreError(
              BENCHMARK_ERROR_CODES.analysisIncompatible,
              'analysis',
              'Failed to consume benchmark run artifact.',
            );
      this.#failure = failure;
      throw failure;
    }
  }

  #consumeInternal(entry: BenchmarkRunEntry, sourceAnalysis: LensAnalysis): void {
    const key = cellKey(entry.configurationId, entry.caseId, entry.repetition);
    const declared = this.#declaredRunEntries.get(key);
    if (
      declared === undefined ||
      declared.caseVersion !== entry.caseVersion ||
      declared.configurationVersion !== entry.configurationVersion ||
      declared.candidateConfigurationDigest !== entry.candidateConfigurationDigest ||
      declared.analysisRef !== entry.analysisRef
    ) {
      throw new BenchmarkCoreError(
        BENCHMARK_ERROR_CODES.unexpectedCell,
        'schema',
        'Consumed benchmark run entry does not match the declared run-set manifest.',
      );
    }
    if (this.#consumedCells.has(key)) {
      throw new BenchmarkCoreError(
        BENCHMARK_ERROR_CODES.duplicateCell,
        'schema',
        'Duplicate consumption of a benchmark matrix cell is not allowed.',
      );
    }

    const analysis = parseLensAnalysis(serializeLensAnalysis(sourceAnalysis));
    this.#validateAnalysisCompatibility(analysis);

    const tasksMetric = findMetric(analysis, 'activity.tasks');
    if (
      tasksMetric === undefined ||
      tasksMetric.value.kind !== 'count' ||
      tasksMetric.value.value !== 1n
    ) {
      throw new BenchmarkCoreError(
        BENCHMARK_ERROR_CODES.taskCardinalityMismatch,
        'analysis',
        'Each imported benchmark run analysis must represent exactly one task attempt (activity.tasks === 1).',
      );
    }

    const configAccumulator = this.#configAccumulators.get(entry.configurationId);
    const caseAccumulator = configAccumulator?.cases.get(entry.caseId);
    if (configAccumulator === undefined || caseAccumulator === undefined) {
      throw new BenchmarkCoreError(
        BENCHMARK_ERROR_CODES.unexpectedCell,
        'schema',
        'Benchmark cell does not match any declared suite target.',
      );
    }

    this.#reduceRunIntoAccumulators(configAccumulator, caseAccumulator, analysis);
    this.#consumedCells.add(key);

    if (
      this.#sourceObservedThrough === undefined ||
      compareTimestamp(analysis.sourceObservedThrough, this.#sourceObservedThrough) > 0
    ) {
      this.#sourceObservedThrough = analysis.sourceObservedThrough;
    }

    this.#runSetDigestEntries.push({
      caseId: entry.caseId,
      caseVersion: entry.caseVersion,
      configurationId: entry.configurationId,
      configurationVersion: entry.configurationVersion,
      candidateConfigurationDigest: entry.candidateConfigurationDigest,
      repetition: entry.repetition,
      analysisId: analysis.analysisId,
      traceDigest: analysis.traceDigest,
      analysisConfigurationDigest: analysis.configurationDigest,
      analyzerVersion: analysis.analyzerVersion,
      ruleSetVersions: analysis.ruleSetVersions,
    });
  }

  #validateAnalysisCompatibility(analysis: LensAnalysis): void {
    if (!this.#suite.allowedTraceSchemaVersions.includes(analysis.scope.traceSchemaVersion)) {
      throw new BenchmarkCoreError(
        BENCHMARK_ERROR_CODES.analysisIncompatible,
        'policy',
        'Imported analysis uses a trace schema version not allowed by the benchmark suite.',
      );
    }

    if (this.#baseline === undefined) {
      this.#baseline = {
        traceSchemaVersion: analysis.scope.traceSchemaVersion,
        analyzerVersion: analysis.analyzerVersion,
        analysisConfigurationDigest: analysis.configurationDigest,
        ruleSetVersions: [...analysis.ruleSetVersions],
        redactionPolicyVersion: analysis.scope.redactionPolicyVersion,
      };
      return;
    }

    if (
      analysis.scope.traceSchemaVersion !== this.#baseline.traceSchemaVersion ||
      analysis.analyzerVersion !== this.#baseline.analyzerVersion ||
      analysis.configurationDigest !== this.#baseline.analysisConfigurationDigest ||
      analysis.scope.redactionPolicyVersion !== this.#baseline.redactionPolicyVersion ||
      !sameSortedStrings(analysis.ruleSetVersions, this.#baseline.ruleSetVersions)
    ) {
      throw new BenchmarkCoreError(
        BENCHMARK_ERROR_CODES.analysisIncompatible,
        'policy',
        'Imported analyses must share the same trace schema version, analyzer version, analysis configuration digest, rule sets, and redaction policy.',
      );
    }
  }

  #reduceRunIntoAccumulators(
    configAccumulator: ConfigurationAccumulator,
    caseAccumulator: CaseAccumulator,
    analysis: LensAnalysis,
  ): void {
    configAccumulator.totalRuns += 1n;
    caseAccumulator.repetitionsObserved += 1n;

    for (const finding of analysis.findings) {
      configAccumulator.findingsBySeverity[finding.severity] += 1n;
      configAccumulator.observedFindingRules.add(finding.ruleId);
    }

    for (const dimension of analysis.completeness.dimensions) {
      if (dimension.status === 'complete') {
        configAccumulator.completeDimensionRuns[dimension.dimension] += 1n;
      }
    }

    // Task completion
    const completedMetric = findMetric(analysis, 'activity.tasks_completed');
    const failedMetric = findMetric(analysis, 'activity.tasks_failed');
    const completedCount =
      completedMetric?.value.kind === 'count' ? completedMetric.value.value : 0n;
    const failedCount = failedMetric?.value.kind === 'count' ? failedMetric.value.value : 0n;
    if (completedCount + failedCount === 0n) {
      caseAccumulator.missingCompletionEvidence += 1n;
    } else {
      caseAccumulator.tasksCompleted += completedCount;
      caseAccumulator.tasksFailed += failedCount;
    }

    // Task latency
    const taskDurationMetric = findMetric(analysis, 'duration.task.median_ms');
    if (taskDurationMetric?.value.kind === 'duration_ms') {
      caseAccumulator.taskDurations.push(taskDurationMetric.value.value);
    } else {
      caseAccumulator.missingLatencyEvidence += 1n;
    }

    // Acceptance and correction rates
    const acceptanceRateMetric = findMetric(analysis, 'quality.acceptance_rate');
    const correctionRateMetric = findMetric(analysis, 'quality.correction_rate');
    if (
      acceptanceRateMetric?.value.kind === 'ratio' &&
      correctionRateMetric?.value.kind === 'ratio'
    ) {
      caseAccumulator.resultsAccepted += acceptanceRateMetric.value.numerator;
      caseAccumulator.resultsCorrected += correctionRateMetric.value.numerator;
      caseAccumulator.knownResults += acceptanceRateMetric.value.denominator;
    } else {
      caseAccumulator.missingAcceptanceEvidence += 1n;
    }

    // Correction duration (available on analyzer >= 0.2.0 with v0.2 traces; absent on 0.1.0 analyses)
    const correctionTotalMetric = findMetric(analysis, 'duration.correction.total_ms');
    if (correctionTotalMetric?.value.kind === 'duration_ms') {
      caseAccumulator.totalCorrectionDurationMs += correctionTotalMetric.value.value;
      caseAccumulator.correctionDurationSamples.push(correctionTotalMetric.value.value);
    } else {
      caseAccumulator.missingCorrectionDurationEvidence += 1n;
    }

    // Outcomes and quality: verify no mismatched outcome_type or unit exists
    const outcomeMetrics = analysis.metrics.items.filter(
      (item) =>
        item.metricId === 'outcomes.achieved' ||
        item.metricId === 'outcomes.recorded' ||
        item.metricId === 'quality.outcome_score_average',
    );
    for (const metric of outcomeMetrics) {
      const outcomeType = labelValue(metric, 'outcome_type');
      const unit = labelValue(metric, 'unit');
      if (
        outcomeType !== undefined &&
        unit !== undefined &&
        (outcomeType !== caseAccumulator.caseSpec.expectedOutcomeType ||
          unit !== caseAccumulator.caseSpec.expectedUnit)
      ) {
        throw new BenchmarkCoreError(
          BENCHMARK_ERROR_CODES.outcomeMismatch,
          'policy',
          'Imported analysis outcome type or unit does not match the benchmark case declaration.',
        );
      }
    }

    const expectedOutcomeLabels = {
      outcome_type: caseAccumulator.caseSpec.expectedOutcomeType,
      unit: caseAccumulator.caseSpec.expectedUnit,
    };
    const achievedMetric = findMetric(analysis, 'outcomes.achieved', expectedOutcomeLabels);
    const achievedCount = achievedMetric?.value.kind === 'count' ? achievedMetric.value.value : 0n;
    caseAccumulator.achievedOutcomes += achievedCount;

    const qualityMetric = findMetric(
      analysis,
      'quality.outcome_score_average',
      expectedOutcomeLabels,
    );
    if (qualityMetric?.value.kind === 'ratio') {
      const reduced = reduceRational(
        qualityMetric.value.numerator,
        qualityMetric.value.denominator,
      );
      caseAccumulator.qualitySamples.push(reduced);
      caseAccumulator.qualitySum = addRationals(caseAccumulator.qualitySum, reduced);
    } else {
      caseAccumulator.missingQualityEvidence += 1n;
    }

    // Pricing and total cost (overall cost.total with only currency label, not request-group labels)
    const overallCostMetrics = analysis.metrics.items.filter(
      (item) =>
        item.metricId === 'cost.total' &&
        (item.labels.length === 0 ||
          (item.labels.length === 1 && item.labels[0]?.name === 'currency')),
    );
    const pricingCompleteness = analysis.completeness.dimensions.find(
      (dimension) => dimension.dimension === 'pricing',
    );
    const moneyTotals = overallCostMetrics.filter((item) => item.value.kind === 'money_micros');

    if (
      moneyTotals.length > 1 ||
      moneyTotals.some(
        (item) =>
          item.value.kind === 'money_micros' && item.value.currency !== this.#suite.currency,
      )
    ) {
      caseAccumulator.currencyMismatch = true;
      configAccumulator.currencyMismatch = true;
      caseAccumulator.missingPricingEvidence += 1n;
    } else if (
      moneyTotals.length === 1 &&
      moneyTotals[0]?.value.kind === 'money_micros' &&
      pricingCompleteness?.status === 'complete'
    ) {
      const money = moneyTotals[0].value;
      caseAccumulator.totalCostMicros += money.value;
      caseAccumulator.pricedRuns += 1n;
      for (const version of money.pricingVersions) {
        addPricingVersionBounded(caseAccumulator.pricingVersions, version);
        addPricingVersionBounded(configAccumulator.pricingVersions, version);
      }
      if (achievedCount > 0n) {
        caseAccumulator.perRunCostPerOutcome.push(reduceRational(money.value, achievedCount));
      }
    } else {
      caseAccumulator.missingPricingEvidence += 1n;
    }
  }

  finish(): BenchmarkComparison {
    if (this.#finalized !== undefined) {
      return this.#finalized;
    }
    if (this.#failure !== undefined) {
      throw this.#failure;
    }
    try {
      return this.#finishInternal();
    } catch (error) {
      const failure =
        error instanceof Error
          ? error
          : new BenchmarkCoreError(
              BENCHMARK_ERROR_CODES.analysisIncompatible,
              'analysis',
              'Failed to finalize benchmark comparison.',
            );
      this.#failure = failure;
      throw failure;
    }
  }

  #finishInternal(): BenchmarkComparison {
    if (
      this.#consumedCells.size !== this.#expectedCells.size ||
      this.#baseline === undefined ||
      this.#sourceObservedThrough === undefined
    ) {
      throw new BenchmarkCoreError(
        BENCHMARK_ERROR_CODES.matrixMismatch,
        'schema',
        'Benchmark comparison cannot finish until every declared matrix cell has been consumed.',
      );
    }

    const runSetDigest = computeRunSetDigest(this.#runSetDigestEntries);
    const expectedRunsPerConfig = BigInt(this.#suite.cases.length) * this.#suite.repetitionsPerCase;
    const totalExpectedRuns = BigInt(this.#suite.configurations.length) * expectedRunsPerConfig;

    // First pass: evaluate dimensions, guardrails, and eligibility for each configuration.
    interface PendingConfiguration {
      readonly accumulator: ConfigurationAccumulator;
      readonly dimensions: readonly ConfigurationDimensionResult[];
      readonly caseBreakdown: readonly CaseConfigurationBreakdown[];
      readonly guardrails: readonly GuardrailEvaluation[];
      readonly eligible: boolean;
      readonly eligibilityReasons: readonly string[];
    }

    const pendingConfigurations: PendingConfiguration[] = [];
    for (const configurationSpec of this.#suite.configurations) {
      const accumulator = this.#configAccumulators.get(configurationSpec.configurationId);
      if (accumulator === undefined) {
        continue;
      }

      const dimensionResults = this.#suite.dimensions.map((dimension) =>
        buildConfigurationDimensionResult(accumulator, dimension, this.#suite),
      );
      const dimensionsById = new Map(
        dimensionResults.map((result) => [result.dimensionId, result]),
      );

      const caseBreakdown: CaseConfigurationBreakdown[] = this.#suite.cases.map((caseSpec) => {
        const caseAcc = accumulator.cases.get(caseSpec.caseId)!;
        return {
          caseId: caseSpec.caseId,
          caseVersion: caseSpec.caseVersion,
          repetitionsObserved: caseAcc.repetitionsObserved,
          repetitionsExpected: this.#suite.repetitionsPerCase,
          dimensions: this.#suite.dimensions.map((dimension) =>
            buildCaseDimensionAggregate(caseAcc, dimension, this.#suite.currency),
          ),
        };
      });

      const guardrailResults = this.#suite.guardrails.map((guardrail) =>
        evaluateGuardrail(guardrail, accumulator, dimensionsById, expectedRunsPerConfig),
      );

      const eligibilityReasons = new Set<string>();
      if (
        accumulator.currencyMismatch ||
        configurationSpec.pricingCurrency !== this.#suite.currency
      ) {
        eligibilityReasons.add('comparability.currency_mismatch');
      }

      for (const caseSpec of this.#suite.cases) {
        const caseAcc = accumulator.cases.get(caseSpec.caseId)!;
        if (caseSpec.requireCompletion && caseAcc.missingCompletionEvidence > 0n) {
          eligibilityReasons.add('evidence.required_completion_missing');
        }
        if (caseSpec.requireAcceptance && caseAcc.missingAcceptanceEvidence > 0n) {
          eligibilityReasons.add('evidence.required_acceptance_missing');
        }
        if (caseSpec.requireQuality && caseAcc.missingQualityEvidence > 0n) {
          eligibilityReasons.add('evidence.required_quality_missing');
        }
      }

      for (const dimensionResult of dimensionResults) {
        if (dimensionResult.value.kind === 'unavailable') {
          eligibilityReasons.add(`dimension.${dimensionResult.dimensionId}.unavailable`);
        }
      }

      for (const guardrailResult of guardrailResults) {
        if (!guardrailResult.passed) {
          eligibilityReasons.add(`guardrail.${guardrailResult.guardrailId}.failed`);
        }
      }

      const sortedReasons = [...eligibilityReasons].sort(compareCanonicalText);
      pendingConfigurations.push({
        accumulator,
        dimensions: dimensionResults,
        caseBreakdown,
        guardrails: guardrailResults,
        eligible: sortedReasons.length === 0,
        eligibilityReasons: sortedReasons,
      });
    }

    // Second pass: exact Pareto frontier over eligible configurations.
    const pareto = evaluateParetoFrontier(
      pendingConfigurations.map((item) => ({
        configurationId: item.accumulator.spec.configurationId,
        eligible: item.eligible,
        dimensions: item.dimensions,
      })),
      this.#suite.dimensions,
    );

    const configurations: ConfigurationComparison[] = pendingConfigurations.map((item) => {
      const configId = item.accumulator.spec.configurationId;
      const paretoResult = pareto.results.get(configId)!;
      return {
        configurationId: configId,
        configurationVersion: item.accumulator.spec.configurationVersion,
        candidateConfigurationDigest: item.accumulator.spec.candidateConfigurationDigest,
        runtimeId: item.accumulator.spec.runtimeId,
        model: item.accumulator.spec.model,
        infrastructureClass: item.accumulator.spec.infrastructureClass,
        pricingCurrency: item.accumulator.spec.pricingCurrency,
        pricingVersions: [...item.accumulator.pricingVersions].sort(compareCanonicalText),
        eligible: item.eligible,
        eligibilityReasons: [...item.eligibilityReasons],
        coverage: {
          casesObserved: BigInt(this.#suite.cases.length),
          casesDeclared: BigInt(this.#suite.cases.length),
          repetitionsObserved: item.accumulator.totalRuns,
          repetitionsExpected: expectedRunsPerConfig,
        },
        dimensions: item.dimensions,
        caseBreakdown: item.caseBreakdown,
        guardrails: item.guardrails,
        paretoStatus: paretoResult.paretoStatus,
        dominatedBy: [...paretoResult.dominatedBy],
        dominanceWitnesses: [...paretoResult.dominanceWitnesses],
      };
    });

    const limitations: BenchmarkLimitationJson[] = [
      {
        limitationId: 'provenance.candidate_declarations_unverified',
        code: 'provenance.candidate_declarations_unverified',
        severity: 'info',
        scope: 'comparison',
        targetIds: [],
        message:
          'Candidate configuration metadata is operator-supplied evidence and is not cryptographic proof that a runtime honored those settings.',
      },
      {
        limitationId: 'uncertainty.inferential_ci_unavailable',
        code: 'uncertainty.inferential_ci_unavailable',
        severity: 'info',
        scope: 'uncertainty',
        targetIds: [],
        message:
          'Inferential confidence intervals are unavailable until a statistical-method ADR is approved; exact descriptive statistics are reported instead.',
      },
    ];

    if (
      this.#suite.repetitionsPerCase < 3n ||
      expectedRunsPerConfig < BigInt(BENCHMARK_MODEL_LIMITS.lowSampleSizeThreshold)
    ) {
      limitations.push({
        limitationId: 'uncertainty.low_sample_size',
        code: 'uncertainty.low_sample_size',
        severity: 'warning',
        scope: 'uncertainty',
        targetIds: this.#suite.configurations.map((item) => item.configurationId),
        message:
          'Sample size or repetition count per case is small; observed variability may understate stochastic runtime variance.',
      });
    }

    if (pareto.comparableConfigurations.length < 2) {
      limitations.push({
        limitationId: 'pareto.insufficient_comparable_configurations',
        code: 'pareto.insufficient_comparable_configurations',
        severity: 'warning',
        scope: 'comparison',
        targetIds: [...pareto.ineligibleConfigurationIds],
        message:
          'Fewer than two candidate configurations satisfied all comparability and guardrail constraints.',
      });
    }

    const comparisonId = computeComparisonId({
      suiteDigest: this.#suiteDigest,
      runSetDigest,
      comparatorVersion: COMPARATOR_VERSION,
    });

    const comparison: BenchmarkComparison = {
      schemaVersion: 'lens.benchmark.comparison.v0.1',
      comparisonId,
      comparatorVersion: COMPARATOR_VERSION,
      suiteId: this.#suite.suiteId,
      suiteVersion: this.#suite.suiteVersion,
      suiteDigest: this.#suiteDigest,
      runSetDigest,
      sourceObservedThrough: this.#sourceObservedThrough,
      scope: {
        suiteTitle: this.#suite.title,
        suiteClassification: this.#suite.provenance.classification,
        allowedTraceSchemaVersions: this.#suite.allowedTraceSchemaVersions,
        traceSchemaVersion: this.#baseline.traceSchemaVersion,
        analyzerVersion: this.#baseline.analyzerVersion,
        analysisConfigurationDigest: this.#baseline.analysisConfigurationDigest,
        ruleSetVersions: [...this.#baseline.ruleSetVersions],
        redactionPolicyVersion: this.#baseline.redactionPolicyVersion,
        currency: this.#suite.currency,
        declaredCases: BigInt(this.#suite.cases.length),
        declaredConfigurations: BigInt(this.#suite.configurations.length),
        repetitionsPerCase: this.#suite.repetitionsPerCase,
        totalExpectedRuns,
        importedRuns: BigInt(this.#consumedCells.size),
      },
      coverage: {
        casesDeclared: BigInt(this.#suite.cases.length),
        casesCovered: BigInt(this.#suite.cases.length),
        configurationsDeclared: BigInt(this.#suite.configurations.length),
        configurationsComparable: BigInt(pareto.comparableConfigurations.length),
        expectedCells: totalExpectedRuns,
        importedCells: BigInt(this.#consumedCells.size),
        completeMatrix: true,
      },
      dimensions: this.#suite.dimensions,
      configurations,
      paretoFrontier: {
        comparableConfigurations: [...pareto.comparableConfigurations],
        nonDominatedConfigurationIds: [...pareto.nonDominatedConfigurationIds],
        dominatedConfigurationIds: [...pareto.dominatedConfigurationIds],
        ineligibleConfigurationIds: [...pareto.ineligibleConfigurationIds],
        selectionPolicy: 'non_dominated_set_only',
        autoApplied: false,
      },
      limitations,
    };

    void COMPLETENESS_DIMENSIONS;
    this.#finalized = parseBenchmarkComparison(serializeBenchmarkComparison(comparison));
    return this.#finalized;
  }
}

export function createStreamingBenchmarkComparator(
  suite: BenchmarkSuite,
  runSet: BenchmarkRunSet,
): StreamingBenchmarkComparator {
  return new StreamingBenchmarkComparator(suite, runSet);
}

export function compareBenchmarkRuns(
  suite: BenchmarkSuite,
  runSet: BenchmarkRunSet,
  artifacts: Iterable<BenchmarkRunArtifact>,
): BenchmarkComparison {
  const comparator = createStreamingBenchmarkComparator(suite, runSet);
  for (const artifact of artifacts) {
    comparator.consume(artifact.entry, artifact.analysis);
  }
  return comparator.finish();
}
