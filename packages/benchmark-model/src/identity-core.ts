import { createHash } from 'node:crypto';

export interface ComparisonIdentityCoreInput {
  readonly suiteDigest: string;
  readonly runSetDigest: string;
  readonly comparatorVersion: string;
}

export interface RunSetDigestTuple {
  readonly caseId: string;
  readonly caseVersion: string;
  readonly configurationId: string;
  readonly configurationVersion: string;
  readonly candidateConfigurationDigest: string;
  readonly repetition: string;
  readonly analysisId: string;
  readonly traceDigest: string;
  readonly analysisConfigurationDigest: string;
  readonly analyzerVersion: string;
  readonly ruleSetVersions: readonly string[];
}

export function sha256Digest(text: string): string {
  return `sha256:${createHash('sha256').update(text, 'utf8').digest('hex')}`;
}

function compareText(left: string, right: string): number {
  return left === right ? 0 : left < right ? -1 : 1;
}

export function compareRunSetTupleOrder(
  left: { readonly configurationId: string; readonly caseId: string; readonly repetition: string },
  right: { readonly configurationId: string; readonly caseId: string; readonly repetition: string },
): number {
  const configurationComparison = compareText(left.configurationId, right.configurationId);
  if (configurationComparison !== 0) {
    return configurationComparison;
  }
  const caseComparison = compareText(left.caseId, right.caseId);
  if (caseComparison !== 0) {
    return caseComparison;
  }
  const leftRep = BigInt(left.repetition);
  const rightRep = BigInt(right.repetition);
  return leftRep === rightRep ? 0 : leftRep < rightRep ? -1 : 1;
}

export function computeRunSetDigestCore(tuples: readonly RunSetDigestTuple[]): string {
  const canonicalTuples = [...tuples].sort(compareRunSetTupleOrder).map((tuple) => ({
    caseId: tuple.caseId,
    caseVersion: tuple.caseVersion,
    configurationId: tuple.configurationId,
    configurationVersion: tuple.configurationVersion,
    candidateConfigurationDigest: tuple.candidateConfigurationDigest,
    repetition: tuple.repetition,
    analysisId: tuple.analysisId,
    traceDigest: tuple.traceDigest,
    analysisConfigurationDigest: tuple.analysisConfigurationDigest,
    analyzerVersion: tuple.analyzerVersion,
    ruleSetVersions: [...tuple.ruleSetVersions].sort(compareText),
  }));
  return sha256Digest(
    JSON.stringify({
      schemaVersion: 'lens.benchmark.run-set.identity.v0.1',
      entries: canonicalTuples,
    }),
  );
}

export function computeComparisonIdCore(input: ComparisonIdentityCoreInput): string {
  return sha256Digest(
    JSON.stringify({
      schemaVersion: 'lens.benchmark.comparison.identity.v0.1',
      benchmarkModelSchemaVersion: 'lens.benchmark.comparison.v0.1',
      suiteDigest: input.suiteDigest,
      runSetDigest: input.runSetDigest,
      comparatorVersion: input.comparatorVersion,
    }),
  );
}
