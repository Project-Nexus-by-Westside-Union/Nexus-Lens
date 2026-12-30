import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import {
  TRACE_DIAGNOSTIC_CODES,
  readTraceChunks,
  readTraceFile,
  resolveTraceReaderLimits,
  type TraceDiagnostic,
  type TraceEventRecord,
  type TraceReaderLimits,
} from '../src/index.js';

const readerFixtures = fileURLToPath(
  new URL('../../../tests/fixtures/trace-reader/', import.meta.url),
);
const schemaFixtures = fileURLToPath(
  new URL('../../../tests/fixtures/trace-schema/', import.meta.url),
);

function readText(path: string): string {
  return readFileSync(path, 'utf8');
}

function readJsonAsLine(path: string): string {
  return JSON.stringify(JSON.parse(readText(path)) as unknown);
}

async function* byteChunks(
  input: string | Uint8Array,
  chunkBytes = 64,
): AsyncGenerator<Uint8Array> {
  const bytes = typeof input === 'string' ? Buffer.from(input, 'utf8') : Buffer.from(input);
  for (let offset = 0; offset < bytes.length; offset += chunkBytes) {
    yield bytes.subarray(offset, Math.min(offset + chunkBytes, bytes.length));
  }
}

async function collect(
  input: string | Uint8Array,
  limits: Partial<TraceReaderLimits> = {},
  chunkBytes = 64,
): Promise<{
  readonly events: TraceEventRecord[];
  readonly diagnostics: TraceDiagnostic[];
  readonly summary: Awaited<ReturnType<typeof readTraceChunks>>;
}> {
  const events: TraceEventRecord[] = [];
  const diagnostics: TraceDiagnostic[] = [];
  const summary = await readTraceChunks(
    byteChunks(input, chunkBytes),
    {
      onEvent: (event) => events.push(event),
      onDiagnostic: (diagnostic) => diagnostics.push(diagnostic),
    },
    { limits },
  );
  return { events, diagnostics, summary };
}

function validFixture(name: string): string {
  return readJsonAsLine(`${schemaFixtures}valid/${name}`);
}

describe('bounded trace reading', () => {
  it('streams the canonical six-event example from a file', async () => {
    const examplePath = fileURLToPath(
      new URL('../../../examples/traces/sample-session.jsonl', import.meta.url),
    );
    const events: TraceEventRecord[] = [];
    const diagnostics: TraceDiagnostic[] = [];
    const summary = await readTraceFile(examplePath, {
      onEvent: (event) => events.push(event),
      onDiagnostic: (diagnostic) => diagnostics.push(diagnostic),
    });

    expect(events).toHaveLength(6);
    expect(diagnostics).toEqual([]);
    expect(summary.eventsAccepted).toBe(6n);
    expect(summary.terminatedEarly).toBe(false);
    expect(events.every((record) => /^sha256:[a-f0-9]{64}$/u.test(record.canonicalDigest))).toBe(
      true,
    );
  });

  it('streams every canonical v0.2 event variant from one homogeneous file', async () => {
    const fixturePath = `${schemaFixtures}v0.2/all-events.jsonl`;
    const result = await collect(readText(fixturePath));
    expect(result.events).toHaveLength(17);
    expect(result.events.every((record) => record.event.schemaVersion === 'lens.trace.v0.2')).toBe(
      true,
    );
    expect(result.diagnostics).toEqual([]);
    expect(result.summary).toMatchObject({
      eventsAccepted: 17n,
      eventsRejected: 0n,
      terminatedEarly: false,
    });
  });

  it('fails closed when a file mixes supported trace minor versions', async () => {
    const result = await collect(readText(`${readerFixtures}mixed-versions.jsonl`));
    expect(result.events).toHaveLength(1);
    expect(result.summary).toMatchObject({
      eventsAccepted: 1n,
      eventsRejected: 1n,
      terminatedEarly: true,
      terminationCode: TRACE_DIAGNOSTIC_CODES.mixedTraceVersion,
    });
    expect(result.diagnostics).toEqual([
      {
        code: TRACE_DIAGNOSTIC_CODES.mixedTraceVersion,
        severity: 'error',
        category: 'schema',
        message: 'A trace file must contain exactly one supported schema version.',
        line: 2,
        path: ['schemaVersion'],
      },
    ]);
  });

  it('accepts one-byte chunks without changing the event', async () => {
    const line = validFixture('session-started.json');
    const result = await collect(`${line}\n`, {}, 1);
    expect(result.events).toHaveLength(1);
    expect(result.events[0]?.event.eventId).toBe('evt_session_001');
    expect(result.diagnostics).toEqual([]);
  });

  it('accepts CRLF and ignores blank lines', async () => {
    const line = validFixture('session-started.json');
    const result = await collect(`\r\n${line}\r\n   \r\n`);
    expect(result.events).toHaveLength(1);
    expect(result.summary.linesCompleted).toBe(3n);
  });

  it('stops an oversized line before buffering the complete line', async () => {
    const result = await collect('x'.repeat(80), { maxLineBytes: 32 }, 8);
    expect(result.events).toEqual([]);
    expect(result.diagnostics.map((diagnostic) => diagnostic.code)).toEqual([
      TRACE_DIAGNOSTIC_CODES.lineLimit,
    ]);
    expect(result.summary.peakBufferedLineBytes).toBeLessThanOrEqual(32n);
    expect(result.summary.terminationCode).toBe(TRACE_DIAGNOSTIC_CODES.lineLimit);
  });

  it('does not request another source chunk after a terminal line failure', async () => {
    let chunksYielded = 0;
    async function* trackedChunks(): AsyncGenerator<Uint8Array> {
      for (let index = 0; index < 10; index += 1) {
        chunksYielded += 1;
        yield Buffer.from('xxxxxxxx', 'utf8');
      }
    }

    const summary = await readTraceChunks(trackedChunks(), {}, { limits: { maxLineBytes: 32 } });
    expect(summary.terminationCode).toBe(TRACE_DIAGNOSTIC_CODES.lineLimit);
    expect(chunksYielded).toBe(5);
  });

  it('stops when total bytes exceed the configured file limit', async () => {
    const result = await collect(validFixture('session-started.json'), { maxFileBytes: 40n }, 64);
    expect(result.events).toEqual([]);
    expect(result.diagnostics[0]?.code).toBe(TRACE_DIAGNOSTIC_CODES.fileLimit);
    expect(result.summary.terminatedEarly).toBe(true);
  });
});

describe('syntax, safety, and schema diagnostics', () => {
  it('rejects malformed JSON and continues to the next line', async () => {
    const input = `{\n${validFixture('session-started.json')}\n`;
    const result = await collect(input);
    expect(result.diagnostics[0]?.code).toBe(TRACE_DIAGNOSTIC_CODES.invalidJson);
    expect(result.events).toHaveLength(1);
    expect(result.summary.eventsRejected).toBe(1n);
  });

  it('rejects invalid UTF-8 without exposing the bytes', async () => {
    const result = await collect(Uint8Array.from([0xc3, 0x28, 0x0a]));
    expect(result.diagnostics).toEqual([
      {
        code: TRACE_DIAGNOSTIC_CODES.invalidUtf8,
        severity: 'error',
        category: 'syntax',
        message: 'Line is not valid UTF-8.',
        line: 1,
      },
    ]);
  });

  it('returns a stable schema code and exact safe path', async () => {
    const invalid = readJsonAsLine(
      `${schemaFixtures}invalid/execution-completed-negative-duration.json`,
    );
    const result = await collect(invalid);
    expect(result.diagnostics[0]).toMatchObject({
      code: TRACE_DIAGNOSTIC_CODES.invalidEvent,
      path: ['payload', 'durationMs'],
    });
  });

  it.each([
    {
      name: 'depth',
      input: JSON.stringify({ a: { b: { c: {} } } }),
      limits: { maxDepth: 2 },
      code: TRACE_DIAGNOSTIC_CODES.depthLimit,
    },
    {
      name: 'keys per object',
      input: JSON.stringify({ a: 1, b: 2 }),
      limits: { maxKeysPerObject: 1 },
      code: TRACE_DIAGNOSTIC_CODES.objectKeyLimit,
    },
    {
      name: 'traversed items',
      input: JSON.stringify({ a: [1, 2, 3] }),
      limits: { maxItemsPerEvent: 3 },
      code: TRACE_DIAGNOSTIC_CODES.eventItemLimit,
    },
    {
      name: 'string bytes',
      input: JSON.stringify({ a: 'ééé' }),
      limits: { maxStringBytes: 5 },
      code: TRACE_DIAGNOSTIC_CODES.stringLimit,
    },
  ])('rejects an event exceeding the $name limit', async ({ input, limits, code }) => {
    const result = await collect(input, limits);
    expect(result.events).toEqual([]);
    expect(result.diagnostics[0]?.code).toBe(code);
    expect(result.summary.terminatedEarly).toBe(false);
  });

  it('rejects prohibited keys before canonical schema validation', async () => {
    const input = readJsonAsLine(`${schemaFixtures}invalid/prohibited-extension-key.json`);
    const result = await collect(input);
    expect(result.diagnostics[0]).toMatchObject({
      code: TRACE_DIAGNOSTIC_CODES.prohibitedKey,
      category: 'security',
      path: ['extensions', 'com.example.data', 'constructor'],
    });
  });

  it('does not include rejected values in diagnostics', async () => {
    const source = JSON.parse(validFixture('session-started.json')) as Record<string, unknown>;
    source.payload = { sessionClass: 'managed', unexpected: 'private-fixture-value' };
    const result = await collect(JSON.stringify(source));
    expect(JSON.stringify(result.diagnostics)).not.toContain('private-fixture-value');
  });
});

describe('bounded diagnostics and duplicate index', () => {
  it('ignores an identical duplicate and emits an informational diagnostic', async () => {
    const input = readText(`${readerFixtures}identical-duplicate.jsonl`);
    const result = await collect(input);
    expect(result.events).toHaveLength(1);
    expect(result.summary.eventsIgnored).toBe(1n);
    expect(result.diagnostics).toHaveLength(1);
    expect(result.diagnostics[0]).toMatchObject({
      code: TRACE_DIAGNOSTIC_CODES.identicalDuplicate,
      severity: 'info',
    });
  });

  it('uses canonical content rather than input key order for duplicate identity', async () => {
    const original = JSON.parse(validFixture('session-started.json')) as Record<string, unknown>;
    const reordered = { payload: original.payload, ...original };
    const result = await collect(`${JSON.stringify(original)}\n${JSON.stringify(reordered)}\n`);
    expect(result.events).toHaveLength(1);
    expect(result.diagnostics[0]?.code).toBe(TRACE_DIAGNOSTIC_CODES.identicalDuplicate);
  });

  it('fails closed on a conflicting duplicate without counting it as ignored', async () => {
    const input = readText(`${readerFixtures}conflicting-duplicate.jsonl`);
    const result = await collect(input);
    expect(result.events).toHaveLength(1);
    expect(result.summary.eventsAccepted).toBe(1n);
    expect(result.summary.eventsIgnored).toBe(0n);
    expect(result.summary.eventsRejected).toBe(1n);
    expect(result.summary.terminatedEarly).toBe(true);
    expect(result.summary.terminationCode).toBe(TRACE_DIAGNOSTIC_CODES.conflictingDuplicate);
  });

  it('fails immediately when given an already-aborted signal on an empty stream', async () => {
    const controller = new AbortController();
    controller.abort(new Error('already-aborted'));
    async function* empty(): AsyncGenerator<Uint8Array> {}

    await expect(readTraceChunks(empty(), {}, { signal: controller.signal })).rejects.toThrow(
      'already-aborted',
    );
  });

  it('stops rather than weakening duplicate checks when the index is full', async () => {
    const input = `${validFixture('session-started.json')}\n${validFixture('request-completed.json')}\n`;
    const result = await collect(input, { maxDistinctEventIds: 1 });
    expect(result.events).toHaveLength(1);
    expect(result.summary.terminationCode).toBe(TRACE_DIAGNOSTIC_CODES.eventIndexLimit);
    expect(result.diagnostics.at(-1)?.code).toBe(TRACE_DIAGNOSTIC_CODES.eventIndexLimit);
  });

  it('replaces the next non-terminal diagnostic with a truncation summary at the cap', async () => {
    const result = await collect('{\n{\n{\n{\n', { maxDiagnostics: 3 });
    expect(result.diagnostics.map((diagnostic) => diagnostic.code)).toEqual([
      TRACE_DIAGNOSTIC_CODES.invalidJson,
      TRACE_DIAGNOSTIC_CODES.invalidJson,
      TRACE_DIAGNOSTIC_CODES.diagnosticLimit,
    ]);
    expect(result.summary.diagnosticsEmitted).toBe(3n);
    expect(result.summary.terminationCode).toBe(TRACE_DIAGNOSTIC_CODES.diagnosticLimit);
  });

  it('rejects unsafe limit configuration', () => {
    expect(() => resolveTraceReaderLimits({ maxDiagnostics: 1 })).toThrow(RangeError);
    expect(() => resolveTraceReaderLimits({ maxFileBytes: 0n })).toThrow(RangeError);
    expect(() => resolveTraceReaderLimits({ maxLineBytes: Number.NaN })).toThrow(RangeError);
  });
});
