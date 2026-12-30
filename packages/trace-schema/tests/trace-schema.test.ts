import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import {
  TRACE_LIMITS,
  TraceEventJsonSchema,
  VersionStringSchema,
  parseExactDecimal,
  parseNonNegativeInteger,
  parseTraceEvent,
  parseTraceEventJsonText,
  serializeExactDecimal,
  serializeNonNegativeInteger,
  serializeTraceEvent,
  serializeTraceEventJsonText,
} from '../src/index.js';

const fixturesDirectory = fileURLToPath(
  new URL('../../../tests/fixtures/trace-schema/', import.meta.url),
);

function readFixture(relativePath: string): unknown {
  return JSON.parse(readFileSync(`${fixturesDirectory}${relativePath}`, 'utf8')) as unknown;
}

function readJsonLines(relativePath: string): unknown[] {
  return readFileSync(`${fixturesDirectory}${relativePath}`, 'utf8')
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line) as unknown);
}

const v02OnlyEventTypes = [
  'task.completed',
  'task.failed',
  'request.failed',
  'execution.failed',
  'context.measured',
  'tool.catalog_loaded',
  'retry.started',
  'route.selected',
  'fallback.started',
  'fallback.completed',
  'result.corrected',
] as const;

const validFixtures = [
  'valid/session-started.json',
  'valid/request-completed.json',
  'valid/tool-call-completed.json',
  'valid/execution-completed.json',
  'valid/result-accepted.json',
  'valid/outcome-recorded.json',
  'valid/request-zero-cost.json',
  'valid/request-missing-cost.json',
  'valid/request-non-semver-runtime.json',
  'valid/session-extensions.json',
] as const;

const invalidFixtures = [
  {
    file: 'invalid/session-started-invalid-class.json',
    expectedPath: ['payload', 'sessionClass'],
  },
  {
    file: 'invalid/request-completed-numeric-cost.json',
    expectedPath: ['payload', 'estimatedCostMicros'],
  },
  {
    file: 'invalid/tool-call-completed-missing-success.json',
    expectedPath: ['payload', 'success'],
  },
  {
    file: 'invalid/execution-completed-negative-duration.json',
    expectedPath: ['payload', 'durationMs'],
  },
  {
    file: 'invalid/result-accepted-unknown-field.json',
    expectedPath: ['payload'],
  },
  {
    file: 'invalid/outcome-recorded-quality-out-of-range.json',
    expectedPath: ['payload', 'qualityScore'],
  },
  {
    file: 'invalid/unsupported-schema-version.json',
    expectedPath: ['schemaVersion'],
  },
  {
    file: 'invalid/prohibited-extension-key.json',
    expectedPath: ['extensions', 'com.example.data', 'constructor'],
  },
] as const;

describe('trace event contract fixtures', () => {
  for (const fixture of validFixtures) {
    it(`accepts ${fixture}`, () => {
      const parsed = TraceEventJsonSchema.safeParse(readFixture(fixture));
      expect(parsed.success).toBe(true);
    });
  }

  for (const fixture of invalidFixtures) {
    it(`rejects ${fixture} at the expected path`, () => {
      const parsed = TraceEventJsonSchema.safeParse(readFixture(fixture.file));
      expect(parsed.success).toBe(false);
      if (parsed.success) {
        return;
      }

      expect(parsed.error.issues.map((issue) => issue.path)).toContainEqual(fixture.expectedPath);
    });
  }

  it('accepts the six-event canonical example', () => {
    const examplePath = fileURLToPath(
      new URL('../../../examples/traces/sample-session.jsonl', import.meta.url),
    );
    const events = readFileSync(examplePath, 'utf8')
      .trim()
      .split('\n')
      .map((line) => parseTraceEventJsonText(line));

    expect(events.map((event) => event.eventType)).toEqual([
      'session.started',
      'request.completed',
      'tool.call_completed',
      'execution.completed',
      'result.accepted',
      'outcome.recorded',
    ]);
  });

  it('accepts and round-trips all seventeen v0.2 event variants', () => {
    const events = readJsonLines('v0.2/all-events.jsonl');
    expect(events).toHaveLength(17);
    expect(
      events.map((input) => {
        const event = parseTraceEvent(input);
        expect(event.schemaVersion).toBe('lens.trace.v0.2');
        expect(serializeTraceEvent(event)).toEqual(input);
        return event.eventType;
      }),
    ).toEqual([
      'session.started',
      'request.completed',
      'tool.call_completed',
      'execution.completed',
      'result.accepted',
      'outcome.recorded',
      ...v02OnlyEventTypes,
    ]);
  });

  it.each(v02OnlyEventTypes)('%s requires lens.trace.v0.2', (eventType) => {
    const source = readJsonLines('v0.2/all-events.jsonl').find(
      (candidate): candidate is Record<string, unknown> =>
        typeof candidate === 'object' &&
        candidate !== null &&
        (candidate as Record<string, unknown>).eventType === eventType,
    );
    expect(source).toBeDefined();
    const downgraded = structuredClone(source) as Record<string, unknown>;
    downgraded.schemaVersion = 'lens.trace.v0.1';
    expect(TraceEventJsonSchema.safeParse(downgraded).success).toBe(false);
  });

  it.each(v02OnlyEventTypes)(
    '%s rejects a missing field, wrong field type, and unknown payload field',
    (eventType) => {
      const source = readJsonLines('v0.2/all-events.jsonl').find(
        (candidate): candidate is Record<string, unknown> =>
          typeof candidate === 'object' &&
          candidate !== null &&
          (candidate as Record<string, unknown>).eventType === eventType,
      );
      expect(source).toBeDefined();
      const payload = (source as Record<string, unknown>).payload as Record<string, unknown>;
      const firstField = Object.keys(payload)[0];
      expect(firstField).toBeDefined();

      const missing = structuredClone(source) as Record<string, unknown>;
      delete (missing.payload as Record<string, unknown>)[firstField as string];
      expect(TraceEventJsonSchema.safeParse(missing).success).toBe(false);

      const wrongType = structuredClone(source) as Record<string, unknown>;
      (wrongType.payload as Record<string, unknown>)[firstField as string] = 1;
      expect(TraceEventJsonSchema.safeParse(wrongType).success).toBe(false);

      const unknown = structuredClone(source) as Record<string, unknown>;
      (unknown.payload as Record<string, unknown>).unexpected = 'not-canonical';
      expect(TraceEventJsonSchema.safeParse(unknown).success).toBe(false);
    },
  );
});

describe('exact numeric codecs', () => {
  it('round-trips integers beyond the safe JavaScript number range', () => {
    const source = readFixture('valid/request-completed.json');
    const parsed = parseTraceEvent(source);
    expect(parsed.eventType).toBe('request.completed');
    if (parsed.eventType !== 'request.completed') {
      return;
    }

    expect(parsed.payload.inputUnits).toBe(900719925474099312345678901234567890n);
    expect(serializeTraceEvent(parsed)).toEqual(source);
    expect(parseNonNegativeInteger('9007199254740993')).toBe(9007199254740993n);
    expect(serializeNonNegativeInteger(9007199254740993n)).toBe('9007199254740993');
  });

  it('round-trips exact decimals without binary floating-point conversion', () => {
    const decimal = parseExactDecimal('-12345678901234567890.004200');
    expect(decimal).toEqual({ significand: -12345678901234567890004200n, scale: 6 });
    expect(serializeExactDecimal(decimal)).toBe('-12345678901234567890.004200');
  });

  it('rejects negative integer values and non-canonical leading zeros', () => {
    expect(() => parseNonNegativeInteger('-1')).toThrow();
    expect(() => parseNonNegativeInteger('01')).toThrow();
    expect(() => serializeNonNegativeInteger(-1n)).toThrow();
  });

  it('keeps missing provider cost distinct from explicit zero', () => {
    const zero = parseTraceEvent(readFixture('valid/request-zero-cost.json'));
    const unavailable = parseTraceEvent(readFixture('valid/request-missing-cost.json'));

    expect(zero.eventType).toBe('request.completed');
    expect(unavailable.eventType).toBe('request.completed');
    if (zero.eventType !== 'request.completed' || unavailable.eventType !== 'request.completed') {
      return;
    }

    expect(zero.payload.estimatedCostMicros).toBe(0n);
    expect('estimatedCostMicros' in zero.payload).toBe(true);
    expect('estimatedCostMicros' in unavailable.payload).toBe(false);
  });
});

describe('boundary behavior', () => {
  it('accepts a bounded non-SemVer runtime version while enforcing adapter SemVer', () => {
    const source = readFixture('valid/request-non-semver-runtime.json');
    expect(TraceEventJsonSchema.safeParse(source).success).toBe(true);

    const invalidAdapter = structuredClone(source) as Record<string, unknown>;
    invalidAdapter.source = {
      ...(invalidAdapter.source as Record<string, unknown>),
      adapterVersion: 'release 2026.09',
    };
    const parsed = TraceEventJsonSchema.safeParse(invalidAdapter);
    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      expect(parsed.error.issues.map((issue) => issue.path)).toContainEqual([
        'source',
        'adapterVersion',
      ]);
    }
  });

  it('measures bounded strings in UTF-8 bytes', () => {
    expect(VersionStringSchema.safeParse('a'.repeat(TRACE_LIMITS.versionBytes)).success).toBe(true);
    expect(VersionStringSchema.safeParse('é'.repeat(TRACE_LIMITS.versionBytes)).success).toBe(
      false,
    );
  });

  it('rejects impossible UTC calendar dates at the timestamp field', () => {
    const source = readFixture('valid/session-started.json') as Record<string, unknown>;
    source.occurredAt = '2026-02-30T12:00:00.000Z';
    const parsed = TraceEventJsonSchema.safeParse(source);
    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      expect(parsed.error.issues.map((issue) => issue.path)).toContainEqual(['occurredAt']);
    }
  });

  it('preserves namespaced extensions through the internal codec', () => {
    const source = readFixture('valid/session-extensions.json');
    const event = parseTraceEvent(source);
    expect(serializeTraceEvent(event)).toEqual(source);
  });

  it('produces stable compact JSON for the same canonical event', () => {
    const event = parseTraceEvent(readFixture('valid/outcome-recorded.json'));
    expect(serializeTraceEventJsonText(event)).toBe(serializeTraceEventJsonText(event));
  });

  it('rejects malformed JSON before schema parsing', () => {
    const malformed = readFileSync(`${fixturesDirectory}invalid/malformed.jsonl`, 'utf8');
    expect(() => parseTraceEventJsonText(malformed)).toThrow(SyntaxError);
  });

  it('enforces v0.2 cross-field and uniqueness invariants', () => {
    const events = readJsonLines('v0.2/all-events.jsonl') as Array<Record<string, unknown>>;
    const byType = (eventType: string): Record<string, unknown> => {
      const event = events.find((candidate) => candidate.eventType === eventType);
      if (event === undefined) throw new Error(`Missing fixture event ${eventType}.`);
      return structuredClone(event);
    };

    const context = byType('context.measured');
    (context.payload as Record<string, unknown>).totalUnits = '1';
    expect(TraceEventJsonSchema.safeParse(context).success).toBe(false);

    const failedRequest = byType('request.failed');
    delete (failedRequest.payload as Record<string, unknown>).currency;
    expect(TraceEventJsonSchema.safeParse(failedRequest).success).toBe(false);

    const unpricedFailure = byType('request.failed');
    const unpricedPayload = unpricedFailure.payload as Record<string, unknown>;
    delete unpricedPayload.estimatedCostMicros;
    delete unpricedPayload.pricingVersion;
    expect(TraceEventJsonSchema.safeParse(unpricedFailure).success).toBe(false);

    const route = byType('route.selected');
    (route.payload as Record<string, unknown>).reasonCodes = ['cost_fit', 'cost_fit'];
    expect(TraceEventJsonSchema.safeParse(route).success).toBe(false);

    const retry = byType('retry.started');
    (retry.payload as Record<string, unknown>).retryNumber = '0';
    expect(TraceEventJsonSchema.safeParse(retry).success).toBe(false);

    const fallback = byType('fallback.started');
    const fallbackPayload = fallback.payload as Record<string, unknown>;
    fallbackPayload.toRouteEventId = fallbackPayload.fromRouteEventId;
    expect(TraceEventJsonSchema.safeParse(fallback).success).toBe(false);

    const corrected = byType('result.corrected');
    (corrected.payload as Record<string, unknown>).qualityLabels = ['fact_fixed', 'fact_fixed'];
    expect(TraceEventJsonSchema.safeParse(corrected).success).toBe(false);
  });

  it('enforces the total extension-item budget across multiple top-level namespaces', () => {
    const source = readFixture('valid/session-started.json') as Record<string, unknown>;
    const halfLimit = Math.floor(TRACE_LIMITS.extensionItems / 2) + 10;
    source.extensions = {
      'com.example.first': Array.from({ length: halfLimit }, () => 1),
      'com.example.second': Array.from({ length: halfLimit }, () => 1),
    };
    const parsed = TraceEventJsonSchema.safeParse(source);
    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      expect(parsed.error.issues.some((issue) => issue.path[0] === 'extensions')).toBe(true);
    }
  });
});
