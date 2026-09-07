import {
  REDACTION_POLICY_VERSION,
  redactTraceEvent,
  type RedactionFailure,
  type RedactionSuccess,
  type RedactionSummary,
} from '@nexus-lens/redaction';
import {
  readTraceFile,
  type TraceDiagnostic,
  type TraceReadSummary,
} from '@nexus-lens/trace-reader';

import { CLI_DIAGNOSTIC_CODES, type CliDiagnostic, type CliDiagnosticCategory } from './types.js';

interface MutableRedactionSummary {
  credentialFields: bigint;
  contentFields: bigint;
  nonCanonicalFields: bigint;
  optionalIdentifiers: bigint;
  keysScanned: bigint;
  stringValuesScanned: bigint;
  entropyOnlyCandidates: bigint;
}

export interface TracePipelineResult {
  readonly diagnostics: ReadonlyArray<CliDiagnostic>;
  readonly readSummary?: TraceReadSummary;
  readonly redactionSummary: RedactionSummary;
  readonly eventsRedacted: bigint;
}

export interface TracePipelineOptions {
  readonly maxErrors?: number;
  readonly onRedactedEvent?: (record: RedactedTraceEventRecord) => void | Promise<void>;
}

export interface RedactedTraceEventRecord {
  readonly line: number;
  readonly redaction: RedactionSuccess;
}

class RedactionPipelineStop extends Error {
  readonly failure: RedactionFailure;
  readonly line: number;

  constructor(failure: RedactionFailure, line: number) {
    super('Trace redaction stopped.');
    this.name = 'RedactionPipelineStop';
    this.failure = failure;
    this.line = line;
  }
}

function createMutableRedactionSummary(): MutableRedactionSummary {
  return {
    credentialFields: 0n,
    contentFields: 0n,
    nonCanonicalFields: 0n,
    optionalIdentifiers: 0n,
    keysScanned: 0n,
    stringValuesScanned: 0n,
    entropyOnlyCandidates: 0n,
  };
}

function accumulateSummary(target: MutableRedactionSummary, summary: RedactionSummary): void {
  target.credentialFields += summary.removed.credentialFields;
  target.contentFields += summary.removed.contentFields;
  target.nonCanonicalFields += summary.removed.nonCanonicalFields;
  target.optionalIdentifiers += summary.removed.optionalIdentifiers;
  target.keysScanned += summary.scanned.keys;
  target.stringValuesScanned += summary.scanned.stringValues;
  target.entropyOnlyCandidates += summary.warnings.entropyOnlyCandidates;
}

function freezeSummary(summary: MutableRedactionSummary): RedactionSummary {
  return Object.freeze({
    policyVersion: REDACTION_POLICY_VERSION,
    identifierMode: 'preserve-correlation',
    removed: Object.freeze({
      credentialFields: summary.credentialFields,
      contentFields: summary.contentFields,
      nonCanonicalFields: summary.nonCanonicalFields,
      optionalIdentifiers: summary.optionalIdentifiers,
    }),
    scanned: Object.freeze({
      keys: summary.keysScanned,
      stringValues: summary.stringValuesScanned,
    }),
    warnings: Object.freeze({
      entropyOnlyCandidates: summary.entropyOnlyCandidates,
    }),
  });
}

function copyReaderDiagnostic(diagnostic: TraceDiagnostic): CliDiagnostic {
  return Object.freeze({
    code: diagnostic.code,
    severity: diagnostic.severity,
    category: diagnostic.category,
    message: diagnostic.message,
    ...(diagnostic.line === undefined ? {} : { line: diagnostic.line }),
    ...(diagnostic.path === undefined ? {} : { path: diagnostic.path }),
  });
}

function categoryForRedactionFailure(failure: RedactionFailure): CliDiagnosticCategory {
  switch (failure.category) {
    case 'security':
      return 'security';
    case 'policy':
      return 'policy';
    case 'schema':
    case 'input':
      return 'schema';
  }
  const exhaustive: never = failure.category;
  return exhaustive;
}

function diagnosticForRedactionFailure(failure: RedactionFailure, line: number): CliDiagnostic {
  return Object.freeze({
    code: failure.code,
    severity: 'error',
    category: categoryForRedactionFailure(failure),
    message: failure.message,
    line,
    ...(failure.path === undefined ? {} : { path: failure.path }),
  });
}

function emptyTraceDiagnostic(): CliDiagnostic {
  return Object.freeze({
    code: CLI_DIAGNOSTIC_CODES.emptyTrace,
    severity: 'error',
    category: 'schema',
    message: 'Trace contains no canonical events.',
  });
}

export async function processTraceFile(
  inputPath: string,
  options: TracePipelineOptions = {},
): Promise<TracePipelineResult> {
  const diagnostics: CliDiagnostic[] = [];
  const aggregate = createMutableRedactionSummary();
  let eventsRedacted = 0n;

  try {
    const readerSummary = await readTraceFile(
      inputPath,
      {
        onDiagnostic: (diagnostic) => {
          diagnostics.push(copyReaderDiagnostic(diagnostic));
        },
        onEvent: async (record) => {
          const result = redactTraceEvent(record.event);
          accumulateSummary(aggregate, result.summary);
          if (!result.success) {
            throw new RedactionPipelineStop(result, record.line);
          }
          await options.onRedactedEvent?.(Object.freeze({ line: record.line, redaction: result }));
          eventsRedacted += 1n;
        },
      },
      {
        ...(options.maxErrors === undefined
          ? {}
          : { limits: { maxDiagnostics: options.maxErrors + 1 } }),
      },
    );

    if (
      readerSummary.eventsAccepted === 0n &&
      !diagnostics.some((diagnostic) => diagnostic.severity === 'error')
    ) {
      diagnostics.push(emptyTraceDiagnostic());
    }

    return Object.freeze({
      diagnostics: Object.freeze(diagnostics),
      readSummary: readerSummary,
      redactionSummary: freezeSummary(aggregate),
      eventsRedacted,
    });
  } catch (error) {
    if (error instanceof RedactionPipelineStop) {
      diagnostics.push(diagnosticForRedactionFailure(error.failure, error.line));
      return Object.freeze({
        diagnostics: Object.freeze(diagnostics),
        redactionSummary: freezeSummary(aggregate),
        eventsRedacted,
      });
    }
    throw error;
  }
}
