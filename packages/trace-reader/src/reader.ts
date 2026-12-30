import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { TextDecoder } from 'node:util';

import {
  safeParseTraceEvent,
  serializeTraceEventJsonText,
  type TraceEvent,
} from '@nexus-lens/trace-schema';

import {
  TRACE_DIAGNOSTIC_CODES,
  type TraceDiagnostic,
  type TraceDiagnosticCategory,
  type TraceDiagnosticCode,
  type TraceDiagnosticPath,
  type TraceDiagnosticSeverity,
} from './diagnostics.js';
import { resolveTraceReaderLimits, type TraceReaderLimits } from './limits.js';
import { inspectJsonSafety, type JsonSafetyViolation } from './safety.js';

const DIAGNOSTIC_MESSAGES: Readonly<Record<TraceDiagnosticCode, string>> = Object.freeze({
  SYNTAX_INVALID_UTF8: 'Line is not valid UTF-8.',
  SYNTAX_INVALID_JSON: 'Line is not valid JSON.',
  SCHEMA_INVALID_EVENT: 'Event does not satisfy the canonical trace schema.',
  SCHEMA_MIXED_TRACE_VERSION: 'A trace file must contain exactly one supported schema version.',
  SECURITY_PROHIBITED_KEY: 'Event contains a prohibited object key.',
  RESOURCE_FILE_LIMIT: 'Input exceeds the configured file byte limit.',
  RESOURCE_LINE_LIMIT: 'Line exceeds the configured line byte limit.',
  RESOURCE_DEPTH_LIMIT: 'Event exceeds the configured nesting-depth limit.',
  RESOURCE_OBJECT_KEY_LIMIT: 'An object exceeds the configured key-count limit.',
  RESOURCE_EVENT_ITEM_LIMIT: 'Event exceeds the configured traversed-item limit.',
  RESOURCE_STRING_LIMIT: 'Event contains a string exceeding the configured byte limit.',
  RESOURCE_DIAGNOSTIC_LIMIT: 'Validation stopped after reaching the diagnostic limit.',
  RESOURCE_EVENT_INDEX_LIMIT: 'Validation stopped after reaching the event-index limit.',
  DUPLICATE_IDENTICAL_EVENT: 'An identical duplicate event was ignored.',
  DUPLICATE_CONFLICTING_EVENT: 'A duplicate event ID has conflicting canonical content.',
});

const SAFE_DIAGNOSTIC_PATH_SEGMENT = /^[A-Za-z0-9._:@/+~-]{1,128}$/u;

export interface TraceEventRecord {
  readonly line: number;
  readonly canonicalDigest: `sha256:${string}`;
  readonly event: TraceEvent;
}

export interface TraceReaderHandlers {
  readonly onEvent?: (record: TraceEventRecord) => void | Promise<void>;
  readonly onDiagnostic?: (diagnostic: TraceDiagnostic) => void | Promise<void>;
}

export interface TraceReaderOptions {
  readonly limits?: Partial<TraceReaderLimits>;
  readonly signal?: AbortSignal;
}

export interface TraceReadSummary {
  readonly bytesRead: bigint;
  readonly linesCompleted: bigint;
  readonly eventsAccepted: bigint;
  readonly eventsRejected: bigint;
  readonly eventsIgnored: bigint;
  readonly diagnosticsEmitted: bigint;
  readonly peakBufferedLineBytes: bigint;
  readonly terminatedEarly: boolean;
  readonly terminationCode?: TraceDiagnosticCode;
}

interface MutableReadState {
  bytesRead: bigint;
  linesCompleted: bigint;
  eventsAccepted: bigint;
  eventsRejected: bigint;
  eventsIgnored: bigint;
  diagnosticsEmitted: number;
  peakBufferedLineBytes: number;
  terminatedEarly: boolean;
  terminationCode?: TraceDiagnosticCode;
}

function makeDiagnostic(
  code: TraceDiagnosticCode,
  severity: TraceDiagnosticSeverity,
  category: TraceDiagnosticCategory,
  line?: number,
  path?: TraceDiagnosticPath,
): TraceDiagnostic {
  return Object.freeze({
    code,
    severity,
    category,
    message: DIAGNOSTIC_MESSAGES[code],
    ...(line === undefined ? {} : { line }),
    ...(path === undefined || path.length === 0 ? {} : { path }),
  });
}

function sanitizeDiagnosticPath(path: ReadonlyArray<PropertyKey>): TraceDiagnosticPath {
  return path.map((segment) => {
    if (typeof segment === 'number') {
      return segment;
    }
    if (typeof segment === 'string' && SAFE_DIAGNOSTIC_PATH_SEGMENT.test(segment)) {
      return segment;
    }
    return '<redacted-key>';
  });
}

function categoryForSafetyViolation(violation: JsonSafetyViolation): TraceDiagnosticCategory {
  return violation.code === TRACE_DIAGNOSTIC_CODES.prohibitedKey ? 'security' : 'resource';
}

function canonicalDigest(event: TraceEvent): `sha256:${string}` {
  const digest = createHash('sha256')
    .update(serializeTraceEventJsonText(event), 'utf8')
    .digest('hex');
  return `sha256:${digest}`;
}

function assertNotAborted(signal: AbortSignal | undefined): void {
  if (signal?.aborted === true) {
    throw signal.reason ?? new Error('Trace reading was aborted.');
  }
}

function buildSummary(state: MutableReadState): TraceReadSummary {
  return Object.freeze({
    bytesRead: state.bytesRead,
    linesCompleted: state.linesCompleted,
    eventsAccepted: state.eventsAccepted,
    eventsRejected: state.eventsRejected,
    eventsIgnored: state.eventsIgnored,
    diagnosticsEmitted: BigInt(state.diagnosticsEmitted),
    peakBufferedLineBytes: BigInt(state.peakBufferedLineBytes),
    terminatedEarly: state.terminatedEarly,
    ...(state.terminationCode === undefined ? {} : { terminationCode: state.terminationCode }),
  });
}

export async function readTraceChunks(
  chunks: AsyncIterable<Uint8Array>,
  handlers: TraceReaderHandlers = {},
  options: TraceReaderOptions = {},
): Promise<TraceReadSummary> {
  const limits = resolveTraceReaderLimits(options.limits);
  const state: MutableReadState = {
    bytesRead: 0n,
    linesCompleted: 0n,
    eventsAccepted: 0n,
    eventsRejected: 0n,
    eventsIgnored: 0n,
    diagnosticsEmitted: 0,
    peakBufferedLineBytes: 0,
    terminatedEarly: false,
  };
  const eventIndex = new Map<string, string>();
  const utf8Decoder = new TextDecoder('utf-8', { fatal: true });
  let lineParts: Buffer[] = [];
  let bufferedLineBytes = 0;
  let lineNumber = 1;
  let traceSchemaVersion: TraceEvent['schemaVersion'] | undefined;

  const emitDiagnostic = async (
    diagnostic: TraceDiagnostic,
    terminal = false,
  ): Promise<boolean> => {
    if (!terminal && state.diagnosticsEmitted === limits.maxDiagnostics - 1) {
      const truncation = makeDiagnostic(
        TRACE_DIAGNOSTIC_CODES.diagnosticLimit,
        'error',
        'resource',
        diagnostic.line,
      );
      state.diagnosticsEmitted += 1;
      state.terminatedEarly = true;
      state.terminationCode = truncation.code;
      await handlers.onDiagnostic?.(truncation);
      return false;
    }

    state.diagnosticsEmitted += 1;
    if (terminal) {
      state.terminatedEarly = true;
      state.terminationCode = diagnostic.code;
    }
    await handlers.onDiagnostic?.(diagnostic);
    return !terminal;
  };

  const processLine = async (lineBytes: Buffer, currentLine: number): Promise<boolean> => {
    state.linesCompleted += 1n;
    const effectiveBytes =
      lineBytes.length > 0 && lineBytes[lineBytes.length - 1] === 13
        ? lineBytes.subarray(0, lineBytes.length - 1)
        : lineBytes;

    let lineText: string;
    try {
      lineText = utf8Decoder.decode(effectiveBytes);
    } catch {
      state.eventsRejected += 1n;
      return emitDiagnostic(
        makeDiagnostic(TRACE_DIAGNOSTIC_CODES.invalidUtf8, 'error', 'syntax', currentLine),
      );
    }

    if (lineText.trim().length === 0) {
      return true;
    }

    let rawEvent: unknown;
    try {
      rawEvent = JSON.parse(lineText) as unknown;
    } catch {
      state.eventsRejected += 1n;
      return emitDiagnostic(
        makeDiagnostic(TRACE_DIAGNOSTIC_CODES.invalidJson, 'error', 'syntax', currentLine),
      );
    }

    const safetyViolation = inspectJsonSafety(rawEvent, limits);
    if (safetyViolation !== null) {
      state.eventsRejected += 1n;
      return emitDiagnostic(
        makeDiagnostic(
          safetyViolation.code,
          'error',
          categoryForSafetyViolation(safetyViolation),
          currentLine,
          sanitizeDiagnosticPath(safetyViolation.path),
        ),
      );
    }

    const parsed = safeParseTraceEvent(rawEvent);
    if (!parsed.success) {
      state.eventsRejected += 1n;
      const firstIssue = parsed.error.issues[0];
      return emitDiagnostic(
        makeDiagnostic(
          TRACE_DIAGNOSTIC_CODES.invalidEvent,
          'error',
          'schema',
          currentLine,
          firstIssue === undefined ? undefined : sanitizeDiagnosticPath(firstIssue.path),
        ),
      );
    }

    if (traceSchemaVersion === undefined) {
      traceSchemaVersion = parsed.data.schemaVersion;
    } else if (parsed.data.schemaVersion !== traceSchemaVersion) {
      state.eventsRejected += 1n;
      return emitDiagnostic(
        makeDiagnostic(TRACE_DIAGNOSTIC_CODES.mixedTraceVersion, 'error', 'schema', currentLine, [
          'schemaVersion',
        ]),
        true,
      );
    }

    const digest = canonicalDigest(parsed.data);
    const existingDigest = eventIndex.get(parsed.data.eventId);
    if (existingDigest !== undefined) {
      if (existingDigest === digest) {
        state.eventsIgnored += 1n;
        return emitDiagnostic(
          makeDiagnostic(
            TRACE_DIAGNOSTIC_CODES.identicalDuplicate,
            'info',
            'duplicate',
            currentLine,
            ['eventId'],
          ),
        );
      }

      state.eventsRejected += 1n;
      return emitDiagnostic(
        makeDiagnostic(
          TRACE_DIAGNOSTIC_CODES.conflictingDuplicate,
          'error',
          'duplicate',
          currentLine,
          ['eventId'],
        ),
        true,
      );
    }

    if (eventIndex.size >= limits.maxDistinctEventIds) {
      state.eventsRejected += 1n;
      return emitDiagnostic(
        makeDiagnostic(TRACE_DIAGNOSTIC_CODES.eventIndexLimit, 'error', 'resource', currentLine, [
          'eventId',
        ]),
        true,
      );
    }

    eventIndex.set(parsed.data.eventId, digest);
    state.eventsAccepted += 1n;
    await handlers.onEvent?.(
      Object.freeze({ line: currentLine, canonicalDigest: digest, event: parsed.data }),
    );
    return true;
  };

  const appendSegment = (segment: Buffer): boolean => {
    const nextSize = bufferedLineBytes + segment.length;
    if (nextSize > limits.maxLineBytes) {
      return false;
    }
    if (segment.length > 0) {
      lineParts.push(Buffer.from(segment));
    }
    bufferedLineBytes = nextSize;
    state.peakBufferedLineBytes = Math.max(state.peakBufferedLineBytes, bufferedLineBytes);
    return true;
  };

  assertNotAborted(options.signal);

  for await (const chunk of chunks) {
    if (state.terminatedEarly) {
      break;
    }
    assertNotAborted(options.signal);

    const buffer = Buffer.from(chunk.buffer, chunk.byteOffset, chunk.byteLength);
    state.bytesRead += BigInt(buffer.length);
    if (state.bytesRead > limits.maxFileBytes) {
      await emitDiagnostic(
        makeDiagnostic(TRACE_DIAGNOSTIC_CODES.fileLimit, 'error', 'resource', lineNumber),
        true,
      );
      break;
    }

    let segmentStart = 0;
    while (segmentStart < buffer.length && !state.terminatedEarly) {
      const newlineIndex = buffer.indexOf(10, segmentStart);
      const segmentEnd = newlineIndex === -1 ? buffer.length : newlineIndex;
      const segment = buffer.subarray(segmentStart, segmentEnd);

      if (newlineIndex !== -1 && bufferedLineBytes === 0) {
        if (segment.length > limits.maxLineBytes) {
          state.eventsRejected += 1n;
          await emitDiagnostic(
            makeDiagnostic(TRACE_DIAGNOSTIC_CODES.lineLimit, 'error', 'resource', lineNumber),
            true,
          );
          break;
        }
        state.peakBufferedLineBytes = Math.max(state.peakBufferedLineBytes, segment.length);
        const shouldContinue = await processLine(segment, lineNumber);
        lineNumber += 1;
        if (!shouldContinue) {
          break;
        }
        segmentStart = newlineIndex + 1;
        continue;
      }

      if (!appendSegment(segment)) {
        state.eventsRejected += 1n;
        await emitDiagnostic(
          makeDiagnostic(TRACE_DIAGNOSTIC_CODES.lineLimit, 'error', 'resource', lineNumber),
          true,
        );
        break;
      }

      if (newlineIndex === -1) {
        break;
      }

      const completeLine = Buffer.concat(lineParts, bufferedLineBytes);
      lineParts = [];
      bufferedLineBytes = 0;
      const shouldContinue = await processLine(completeLine, lineNumber);
      lineNumber += 1;
      if (!shouldContinue) {
        break;
      }
      segmentStart = newlineIndex + 1;
    }

    if (state.terminatedEarly) {
      break;
    }
  }

  if (!state.terminatedEarly && bufferedLineBytes > 0) {
    await processLine(Buffer.concat(lineParts, bufferedLineBytes), lineNumber);
  }

  return buildSummary(state);
}

export async function readTraceFile(
  filePath: string,
  handlers: TraceReaderHandlers = {},
  options: TraceReaderOptions = {},
): Promise<TraceReadSummary> {
  const limits = resolveTraceReaderLimits(options.limits);
  const stream = createReadStream(filePath, {
    highWaterMark: limits.readChunkBytes,
    ...(options.signal === undefined ? {} : { signal: options.signal }),
  });

  return readTraceChunks(stream, handlers, { ...options, limits });
}
