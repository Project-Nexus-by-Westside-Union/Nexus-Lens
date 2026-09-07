import { createHash } from 'node:crypto';

export interface AnalysisIdentityCoreInput {
  readonly traceDigest: string;
  readonly configurationDigest: string;
  readonly analyzerVersion: string;
  readonly ruleSetVersions: readonly string[];
}

export function sha256Digest(text: string): string {
  return `sha256:${createHash('sha256').update(text, 'utf8').digest('hex')}`;
}

function compareCanonicalText(left: string, right: string): number {
  return left === right ? 0 : left < right ? -1 : 1;
}

export function computeAnalysisIdCore(input: AnalysisIdentityCoreInput): string {
  const identityDocument = {
    schemaVersion: 'lens.analysis.identity.v0.1',
    traceDigest: input.traceDigest,
    configurationDigest: input.configurationDigest,
    analyzerVersion: input.analyzerVersion,
    ruleSetVersions: [...input.ruleSetVersions].sort(compareCanonicalText),
  };
  return sha256Digest(JSON.stringify(identityDocument));
}
