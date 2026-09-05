export interface TraceReaderLimits {
  readonly maxFileBytes: bigint;
  readonly maxLineBytes: number;
  readonly maxDepth: number;
  readonly maxKeysPerObject: number;
  readonly maxItemsPerEvent: number;
  readonly maxStringBytes: number;
  readonly maxDiagnostics: number;
  readonly maxDistinctEventIds: number;
  readonly readChunkBytes: number;
}

export const DEFAULT_TRACE_READER_LIMITS: TraceReaderLimits = Object.freeze({
  maxFileBytes: 1_073_741_824n,
  maxLineBytes: 2_097_152,
  maxDepth: 32,
  maxKeysPerObject: 256,
  maxItemsPerEvent: 4_096,
  maxStringBytes: 65_536,
  maxDiagnostics: 100,
  maxDistinctEventIds: 250_000,
  readChunkBytes: 65_536,
});

function requirePositiveSafeInteger(name: string, value: number): void {
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new RangeError(`${name} must be a positive safe integer.`);
  }
}

export function resolveTraceReaderLimits(
  overrides: Partial<TraceReaderLimits> = {},
): TraceReaderLimits {
  const resolved: TraceReaderLimits = Object.freeze({
    ...DEFAULT_TRACE_READER_LIMITS,
    ...overrides,
  });

  if (resolved.maxFileBytes <= 0n) {
    throw new RangeError('maxFileBytes must be a positive bigint.');
  }

  requirePositiveSafeInteger('maxLineBytes', resolved.maxLineBytes);
  requirePositiveSafeInteger('maxDepth', resolved.maxDepth);
  requirePositiveSafeInteger('maxKeysPerObject', resolved.maxKeysPerObject);
  requirePositiveSafeInteger('maxItemsPerEvent', resolved.maxItemsPerEvent);
  requirePositiveSafeInteger('maxStringBytes', resolved.maxStringBytes);
  requirePositiveSafeInteger('maxDiagnostics', resolved.maxDiagnostics);
  requirePositiveSafeInteger('maxDistinctEventIds', resolved.maxDistinctEventIds);
  requirePositiveSafeInteger('readChunkBytes', resolved.readChunkBytes);

  if (resolved.maxDiagnostics < 2) {
    throw new RangeError('maxDiagnostics must be at least 2 to retain a truncation diagnostic.');
  }

  return resolved;
}
