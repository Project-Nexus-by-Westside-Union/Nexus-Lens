import { createHash, type Hash } from 'node:crypto';

import {
  VersionStringSchema,
  serializeTraceEventJsonText,
  type TraceEvent,
} from '@nexus-lens/trace-schema';

import { serializeAnalyzerConfigurationJsonText, type AnalyzerConfiguration } from './codec.js';
import { computeAnalysisIdCore } from './identity-core.js';
import { REPORT_MODEL_LIMITS } from './limits.js';
import { DigestSchema } from './schemas.js';

export interface AnalysisIdentityInput {
  readonly traceDigest: string;
  readonly configurationDigest: string;
  readonly analyzerVersion: string;
  readonly ruleSetVersions: readonly string[];
}

export function computeAnalysisId(input: AnalysisIdentityInput): string {
  DigestSchema.parse(input.traceDigest);
  DigestSchema.parse(input.configurationDigest);
  VersionStringSchema.parse(input.analyzerVersion);
  if (input.ruleSetVersions.length > REPORT_MODEL_LIMITS.ruleSets) {
    throw new RangeError(`Rule-set versions must not exceed ${REPORT_MODEL_LIMITS.ruleSets}.`);
  }
  input.ruleSetVersions.forEach((version) => VersionStringSchema.parse(version));
  if (new Set(input.ruleSetVersions).size !== input.ruleSetVersions.length) {
    throw new TypeError('Rule-set versions must be unique.');
  }
  return computeAnalysisIdCore(input);
}

export function computeConfigurationDigest(configuration: AnalyzerConfiguration): string {
  const canonicalJson = serializeAnalyzerConfigurationJsonText(configuration);
  return `sha256:${createHash('sha256').update(canonicalJson, 'utf8').digest('hex')}`;
}

export class TraceDigestAccumulator {
  readonly #hash: Hash = createHash('sha256');
  #eventCount = 0n;
  #digest: string | undefined;

  get eventCount(): bigint {
    return this.#eventCount;
  }

  update(event: TraceEvent): void {
    if (this.#digest !== undefined) {
      throw new Error('Trace digest is already finalized.');
    }
    this.#hash.update(serializeTraceEventJsonText(event), 'utf8');
    this.#hash.update('\n', 'utf8');
    this.#eventCount += 1n;
  }

  finish(): string {
    if (this.#digest === undefined) {
      this.#digest = `sha256:${this.#hash.digest('hex')}`;
    }
    return this.#digest;
  }
}
