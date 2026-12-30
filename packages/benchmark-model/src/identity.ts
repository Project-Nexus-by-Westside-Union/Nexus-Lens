import { serializeNonNegativeInteger } from '@nexus-lens/trace-schema';

import { serializeBenchmarkSuiteJsonText, type BenchmarkSuite } from './codec.js';
import {
  computeComparisonIdCore,
  computeRunSetDigestCore,
  sha256Digest,
  type ComparisonIdentityCoreInput,
  type RunSetDigestTuple,
} from './identity-core.js';

export type ComparisonIdentityInput = ComparisonIdentityCoreInput;

export interface RunSetDigestEntryInput {
  readonly caseId: string;
  readonly caseVersion: string;
  readonly configurationId: string;
  readonly configurationVersion: string;
  readonly candidateConfigurationDigest: string;
  readonly repetition: bigint;
  readonly analysisId: string;
  readonly traceDigest: string;
  readonly analysisConfigurationDigest: string;
  readonly analyzerVersion: string;
  readonly ruleSetVersions: readonly string[];
}

export function computeSuiteDigest(suite: BenchmarkSuite): string {
  return sha256Digest(serializeBenchmarkSuiteJsonText(suite));
}

export function computeRunSetDigest(entries: readonly RunSetDigestEntryInput[]): string {
  const tuples: RunSetDigestTuple[] = entries.map((entry) => ({
    caseId: entry.caseId,
    caseVersion: entry.caseVersion,
    configurationId: entry.configurationId,
    configurationVersion: entry.configurationVersion,
    candidateConfigurationDigest: entry.candidateConfigurationDigest,
    repetition: serializeNonNegativeInteger(entry.repetition),
    analysisId: entry.analysisId,
    traceDigest: entry.traceDigest,
    analysisConfigurationDigest: entry.analysisConfigurationDigest,
    analyzerVersion: entry.analyzerVersion,
    ruleSetVersions: entry.ruleSetVersions,
  }));
  return computeRunSetDigestCore(tuples);
}

export function computeComparisonId(input: ComparisonIdentityInput): string {
  return computeComparisonIdCore(input);
}

export { sha256Digest };
