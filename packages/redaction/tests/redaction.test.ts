import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { parseTraceEvent, serializeTraceEvent } from '@nexus-lens/trace-schema';
import { describe, expect, it } from 'vitest';

import {
  REDACTION_FAILURE_CODES,
  REDACTION_POLICY_VERSION,
  redactTraceEvent,
  redactTraceEventJson,
  serializeRedactionSummary,
} from '../src/index.js';

const fixturePath = fileURLToPath(
  new URL('../../../tests/fixtures/redaction/credential-and-content-fields.json', import.meta.url),
);
const schemaFixtureDirectory = fileURLToPath(
  new URL('../../../tests/fixtures/trace-schema/valid/', import.meta.url),
);
const v02FixturePath = fileURLToPath(
  new URL('../../../tests/fixtures/trace-schema/v0.2/all-events.jsonl', import.meta.url),
);

function cleanSession(): Record<string, unknown> {
  return {
    schemaVersion: 'lens.trace.v0.1',
    eventId: 'evt-redaction-clean',
    traceId: 'trace-redaction-clean',
    sessionId: 'session-redaction-clean',
    taskId: 'task-redaction-clean',
    executionId: 'execution-redaction-clean',
    parentExecutionId: 'parent-redaction-clean',
    sequence: '1',
    occurredAt: '2026-09-02T12:00:00Z',
    observedAt: '2026-09-02T12:00:01Z',
    source: {
      adapterId: 'synthetic.adapter',
      adapterVersion: '0.0.1',
      runtimeId: 'synthetic.runtime',
      runtimeVersion: 'fixture',
    },
    dataClassification: 'internal',
    eventType: 'session.started',
    payload: { sessionClass: 'managed' },
  };
}

describe('structural redaction', () => {
  it.each([
    'session-started.json',
    'request-completed.json',
    'tool-call-completed.json',
    'execution-completed.json',
    'result-accepted.json',
    'outcome-recorded.json',
  ])('preserves the canonical %s event contract', (fixtureName) => {
    const input = JSON.parse(
      readFileSync(`${schemaFixtureDirectory}${fixtureName}`, 'utf8'),
    ) as unknown;
    const result = redactTraceEventJson(input);
    expect(result.success).toBe(true);
  });

  it('preserves every canonical v0.2 event contract', () => {
    const events = readFileSync(v02FixturePath, 'utf8')
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line) as unknown);
    const results = events.map((event) => redactTraceEventJson(event));
    expect(results).toHaveLength(17);
    expect(results.every((result) => result.success)).toBe(true);
  });

  it('preserves canonical v0.2 categorical arrays while removing extension content', () => {
    const route = readFileSync(v02FixturePath, 'utf8')
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line) as Record<string, unknown>)
      .find((event) => event.eventType === 'route.selected');
    expect(route).toBeDefined();
    const input = structuredClone(route) as Record<string, unknown>;
    input.extensions = {
      'com.nexus.fixture': {
        region: 'ca-central',
        message: 'fictional customer content',
        apiKey: 'fictional-placeholder',
      },
    };
    const result = redactTraceEventJson(input);
    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.eventJson.payload).toMatchObject({ reasonCodes: ['privacy_fit', 'cost_fit'] });
    expect(result.eventJson.extensions).toEqual({
      'com.nexus.fixture': { region: 'ca-central' },
    });
    expect(result.summary.removed).toMatchObject({
      credentialFields: 1n,
      contentFields: 1n,
    });
  });

  it('removes credential, content, and noncanonical fields before validation', () => {
    const fixture = JSON.parse(readFileSync(fixturePath, 'utf8')) as unknown;
    const result = redactTraceEventJson(fixture);

    expect(result.success).toBe(true);
    if (!result.success) return;

    expect(result.eventJson).toMatchObject({
      source: {
        adapterId: 'synthetic.adapter',
        adapterVersion: '0.0.1',
        runtimeId: 'synthetic.runtime',
        runtimeVersion: 'fixture',
      },
      payload: { sessionClass: 'managed' },
      extensions: {
        'com.nexus.fixture': {
          nested: { safeFlag: true },
          region: 'ca-central',
        },
      },
    });
    expect(result.summary.removed).toEqual({
      credentialFields: 4n,
      contentFields: 3n,
      nonCanonicalFields: 2n,
      optionalIdentifiers: 0n,
    });
    expect(result.eventJsonText).not.toContain('fictional customer content');
    expect(result.eventJsonText).not.toContain('fictional-placeholder');
  });

  it('keeps required correlation identifiers by default', () => {
    const result = redactTraceEventJson(cleanSession());
    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.event.taskId).toBe('task-redaction-clean');
    expect(result.event.executionId).toBe('execution-redaction-clean');
    expect(result.event.parentExecutionId).toBe('parent-redaction-clean');
  });

  it('can remove only nullable correlation identifiers', () => {
    const result = redactTraceEventJson(cleanSession(), {
      identifiers: { mode: 'remove-optional-correlation' },
    });
    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.event.eventId).toBe('evt-redaction-clean');
    expect(result.event.traceId).toBe('trace-redaction-clean');
    expect(result.event.sessionId).toBe('session-redaction-clean');
    expect(result.event.taskId).toBeNull();
    expect(result.event.executionId).toBeNull();
    expect(result.event.parentExecutionId).toBeNull();
    expect(result.summary.removed.optionalIdentifiers).toBe(3n);
  });

  it('produces byte-stable output for equivalent input key order', () => {
    const input = cleanSession();
    const reordered = {
      payload: input.payload,
      eventType: input.eventType,
      dataClassification: input.dataClassification,
      source: input.source,
      observedAt: input.observedAt,
      occurredAt: input.occurredAt,
      sequence: input.sequence,
      parentExecutionId: input.parentExecutionId,
      executionId: input.executionId,
      taskId: input.taskId,
      sessionId: input.sessionId,
      traceId: input.traceId,
      eventId: input.eventId,
      schemaVersion: input.schemaVersion,
    };
    const first = redactTraceEventJson(input);
    const second = redactTraceEventJson(reordered);
    expect(first.success).toBe(true);
    expect(second.success).toBe(true);
    if (!first.success || !second.success) return;
    expect(first.eventJsonText).toBe(second.eventJsonText);
  });
});

describe('residual scanning and fail-closed behavior', () => {
  it('removes a credential field before scanning its value', () => {
    const secret = ['s', 'k-', 'fixture', 'x'.repeat(24)].join('');
    const input = cleanSession();
    input.extensions = {
      'com.nexus.fixture': { apiKey: secret, safeFlag: true },
    };
    const result = redactTraceEventJson(input);
    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.summary.removed.credentialFields).toBe(1n);
    expect(result.eventJsonText).not.toContain(secret);
  });

  it('fails closed without returning a surviving strong secret', () => {
    const secret = ['s', 'k-', 'fixture', 'x'.repeat(24)].join('');
    const input = cleanSession();
    input.extensions = { 'com.nexus.fixture': { safeLabel: secret } };

    const result = redactTraceEventJson(input);
    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.code).toBe(REDACTION_FAILURE_CODES.residualSecret);
    expect(result.category).toBe('security');
    expect(
      JSON.stringify({ ...result, summary: serializeRedactionSummary(result.summary) }),
    ).not.toContain(secret);
    expect('eventJsonText' in result).toBe(false);
  });

  it('fails closed on case-insensitive bearer tokens and encrypted private-key markers', () => {
    const bearerValue = ['b', 'earer ', 'a'.repeat(24)].join('');
    const bearerInput = cleanSession();
    bearerInput.extensions = { 'com.nexus.fixture': { safeHeader: bearerValue } };
    const bearerResult = redactTraceEventJson(bearerInput);
    expect(bearerResult.success).toBe(false);
    if (!bearerResult.success) {
      expect(bearerResult.code).toBe(REDACTION_FAILURE_CODES.residualSecret);
      expect(JSON.stringify(bearerResult.path)).not.toContain(bearerValue);
    }

    const pemMarker = ['-----BEGIN ', 'ENCRYPTED ', 'PRIVATE KEY-----'].join('');
    const pemInput = cleanSession();
    pemInput.extensions = { 'com.nexus.fixture': { safeNote: pemMarker } };
    const pemResult = redactTraceEventJson(pemInput);
    expect(pemResult.success).toBe(false);
    if (!pemResult.success) {
      expect(pemResult.code).toBe(REDACTION_FAILURE_CODES.residualSecret);
    }
  });

  it('reports entropy-only extension strings as warnings rather than failures', () => {
    const input = cleanSession();
    input.extensions = {
      'com.nexus.fixture': {
        opaqueValue: [
          'Ab9!',
          'Cd8@',
          'Ef7#',
          'Gh6$',
          'Ij5%',
          'Kl4^',
          'Mn3&',
          'Op2*',
          'Qr1(',
          'St0)',
        ].join(''),
      },
    };
    const result = redactTraceEventJson(input);
    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.summary.warnings.entropyOnlyCandidates).toBe(1n);
  });

  it('rejects accessors without invoking them', () => {
    const input = cleanSession();
    let invoked = false;
    Object.defineProperty(input, 'payload', {
      enumerable: true,
      get() {
        invoked = true;
        return { sessionClass: 'managed' };
      },
    });
    const result = redactTraceEventJson(input);
    expect(result.success).toBe(false);
    expect(invoked).toBe(false);
    if (!result.success) {
      expect(result.code).toBe(REDACTION_FAILURE_CODES.unsafeInput);
    }
  });

  it('rejects prototype-pollution keys before copying extension values', () => {
    const input = cleanSession();
    input.extensions = JSON.parse(
      '{"com.nexus.fixture":{"constructor":{"safeFlag":true}}}',
    ) as unknown;
    const result = redactTraceEventJson(input);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.code).toBe(REDACTION_FAILURE_CODES.unsafeInput);
      expect(result.path).toEqual(['extensions', 'com.nexus.fixture', 'constructor']);
    }
  });

  it('returns a fixed safe schema failure without rejected values', () => {
    const input = cleanSession();
    input.payload = { sessionClass: 'not-a-real-class' };
    const result = redactTraceEventJson(input);
    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.code).toBe(REDACTION_FAILURE_CODES.invalidEvent);
    expect(result.path).toEqual(['payload', 'sessionClass']);
    expect(
      JSON.stringify({ ...result, summary: serializeRedactionSummary(result.summary) }),
    ).not.toContain('not-a-real-class');
  });
});

describe('pseudonymization boundary and codecs', () => {
  it('fails closed when the deferred keyed-pseudonymization policy is requested', () => {
    const result = redactTraceEventJson(cleanSession(), {
      identifiers: {
        mode: 'keyed-pseudonymization',
        algorithm: 'hmac-sha256',
        keySource: { kind: 'key-file', reference: '/protected/fixture.key' },
      },
    });
    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.code).toBe(REDACTION_FAILURE_CODES.pseudonymizationUnavailable);
    expect(
      JSON.stringify({ ...result, summary: serializeRedactionSummary(result.summary) }),
    ).not.toContain('/protected/fixture.key');
  });

  it('serializes exact summary counts as decimal strings', () => {
    const result = redactTraceEventJson(cleanSession());
    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(serializeRedactionSummary(result.summary)).toMatchObject({
      policyVersion: REDACTION_POLICY_VERSION,
      identifierMode: 'preserve-correlation',
      removed: { optionalIdentifiers: '0' },
    });
  });

  it('accepts an internal TraceEvent through the typed convenience API', () => {
    const event = parseTraceEvent(cleanSession());
    const result = redactTraceEvent(event);
    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.eventJson).toEqual(serializeTraceEvent(event));
  });
});
