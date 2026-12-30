import type {
  BenchmarkDimensionId,
  ComparisonDimensionJson,
  ConfigurationDimensionResult,
  DominanceWitnessJson,
} from '@nexus-lens/benchmark-model';
import { compareCanonicalText } from '@nexus-lens/report-model';

import { compareAvailableMetricValues } from './exact.js';

export interface ParetoCandidateInput {
  readonly configurationId: string;
  readonly eligible: boolean;
  readonly dimensions: readonly ConfigurationDimensionResult[];
}

export interface ParetoCandidateResult {
  readonly configurationId: string;
  readonly paretoStatus: 'non_dominated' | 'dominated' | 'ineligible';
  readonly dominatedBy: readonly string[];
  readonly dominanceWitnesses: readonly DominanceWitnessJson[];
}

export interface ParetoEvaluationOutput {
  readonly results: ReadonlyMap<string, ParetoCandidateResult>;
  readonly comparableConfigurations: readonly string[];
  readonly nonDominatedConfigurationIds: readonly string[];
  readonly dominatedConfigurationIds: readonly string[];
  readonly ineligibleConfigurationIds: readonly string[];
}

function dimensionMap(
  dimensions: readonly ConfigurationDimensionResult[],
): ReadonlyMap<BenchmarkDimensionId, ConfigurationDimensionResult> {
  return new Map(dimensions.map((dimension) => [dimension.dimensionId, dimension]));
}

function evaluateDominance(
  challenger: ReadonlyMap<BenchmarkDimensionId, ConfigurationDimensionResult>,
  target: ReadonlyMap<BenchmarkDimensionId, ConfigurationDimensionResult>,
  declaredDimensions: readonly ComparisonDimensionJson[],
): {
  readonly dominates: boolean;
  readonly witness?: Omit<DominanceWitnessJson, 'dominatingConfigurationId'>;
} {
  const strictlyBetterDimensions: BenchmarkDimensionId[] = [];
  const equalDimensions: BenchmarkDimensionId[] = [];

  for (const declared of declaredDimensions) {
    const left = challenger.get(declared.dimensionId);
    const right = target.get(declared.dimensionId);
    if (
      left === undefined ||
      right === undefined ||
      left.value.kind === 'unavailable' ||
      right.value.kind === 'unavailable'
    ) {
      return { dominates: false };
    }
    if (left.currency !== right.currency) {
      return { dominates: false };
    }

    const rawComparison = compareAvailableMetricValues(left.value, right.value);
    if (rawComparison === undefined) {
      return { dominates: false };
    }

    // Positive means challenger is better than target on this dimension.
    const preference = declared.direction === 'maximize' ? rawComparison : -rawComparison;
    if (preference < 0) {
      return { dominates: false };
    }
    if (preference > 0) {
      strictlyBetterDimensions.push(declared.dimensionId);
    } else {
      equalDimensions.push(declared.dimensionId);
    }
  }

  if (strictlyBetterDimensions.length === 0) {
    return { dominates: false };
  }

  strictlyBetterDimensions.sort(compareCanonicalText);
  equalDimensions.sort(compareCanonicalText);
  return {
    dominates: true,
    witness: {
      strictlyBetterDimensions,
      equalDimensions,
    },
  };
}

export function evaluateParetoFrontier(
  candidates: readonly ParetoCandidateInput[],
  declaredDimensions: readonly ComparisonDimensionJson[],
): ParetoEvaluationOutput {
  const sortedCandidates = [...candidates].sort((left, right) =>
    compareCanonicalText(left.configurationId, right.configurationId),
  );
  const eligible = sortedCandidates.filter((candidate) => candidate.eligible);
  const dimensionMaps = new Map(
    eligible.map((candidate) => [candidate.configurationId, dimensionMap(candidate.dimensions)]),
  );

  const results = new Map<string, ParetoCandidateResult>();
  const comparableConfigurations: string[] = [];
  const nonDominatedConfigurationIds: string[] = [];
  const dominatedConfigurationIds: string[] = [];
  const ineligibleConfigurationIds: string[] = [];

  for (const candidate of sortedCandidates) {
    if (!candidate.eligible) {
      ineligibleConfigurationIds.push(candidate.configurationId);
      results.set(candidate.configurationId, {
        configurationId: candidate.configurationId,
        paretoStatus: 'ineligible',
        dominatedBy: [],
        dominanceWitnesses: [],
      });
      continue;
    }

    comparableConfigurations.push(candidate.configurationId);
    const targetDimensions = dimensionMaps.get(candidate.configurationId);
    if (targetDimensions === undefined) {
      continue;
    }

    const dominatedBy: string[] = [];
    const dominanceWitnesses: DominanceWitnessJson[] = [];

    for (const challenger of eligible) {
      if (challenger.configurationId === candidate.configurationId) {
        continue;
      }
      const challengerDimensions = dimensionMaps.get(challenger.configurationId);
      if (challengerDimensions === undefined) {
        continue;
      }
      const evaluation = evaluateDominance(
        challengerDimensions,
        targetDimensions,
        declaredDimensions,
      );
      if (evaluation.dominates && evaluation.witness !== undefined) {
        dominatedBy.push(challenger.configurationId);
        dominanceWitnesses.push({
          dominatingConfigurationId: challenger.configurationId,
          strictlyBetterDimensions: evaluation.witness.strictlyBetterDimensions,
          equalDimensions: evaluation.witness.equalDimensions,
        });
      }
    }

    if (dominatedBy.length === 0) {
      nonDominatedConfigurationIds.push(candidate.configurationId);
      results.set(candidate.configurationId, {
        configurationId: candidate.configurationId,
        paretoStatus: 'non_dominated',
        dominatedBy: [],
        dominanceWitnesses: [],
      });
    } else {
      dominatedConfigurationIds.push(candidate.configurationId);
      results.set(candidate.configurationId, {
        configurationId: candidate.configurationId,
        paretoStatus: 'dominated',
        dominatedBy,
        dominanceWitnesses,
      });
    }
  }

  return Object.freeze({
    results,
    comparableConfigurations: Object.freeze(comparableConfigurations),
    nonDominatedConfigurationIds: Object.freeze(nonDominatedConfigurationIds),
    dominatedConfigurationIds: Object.freeze(dominatedConfigurationIds),
    ineligibleConfigurationIds: Object.freeze(ineligibleConfigurationIds),
  });
}
