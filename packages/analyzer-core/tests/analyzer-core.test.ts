import { redactTraceEvent, type RedactionSuccess } from '@nexus-lens/redaction';
import {
  serializeLensAnalysisJsonText,
  type LensAnalysis,
  type Metric,
} from '@nexus-lens/report-model';
import { parseTraceEvent, type TraceEvent } from '@nexus-lens/trace-schema';
import { describe, expect, it } from 'vitest';

import {
  DEFAULT_ANALYZER_CONFIGURATION,
  ANALYZER_ERROR_CODES,
  analyzeRedactedEvents,
  createStreamingAnalyzer,
  nearestRank,
  type AnalyzerRuleSet,
} from '../src/index.js';

const source = {
  adapterId: 'fixture.adapter',
  adapterVersion: '0.1.0',
  runtimeId: 'fixture.runtime',
  runtimeVersion: '1',
} as const;

function event(
  eventType: string,
  payload: Record<string, unknown>,
  sequence: number,
  overrides: Record<string, unknown> = {},
): TraceEvent {
  return parseTraceEvent({
    schemaVersion: 'lens.trace.v0.2',
    eventId: `event-${sequence}`,
    traceId: 'trace-1',
    sessionId: 'session-1',
    taskId: 'task-1',
    executionId: 'execution-1',
    parentExecutionId: null,
    sequence: String(sequence),
    occurredAt: `2026-01-01T00:00:${String(sequence).padStart(2, '0')}Z`,
    observedAt: `2026-01-01T00:00:${String(sequence).padStart(2, '0')}Z`,
    source,
    dataClassification: 'internal',
    eventType,
    payload,
    ...overrides,
  });
}

function redact(events: readonly TraceEvent[]): readonly RedactionSuccess[] {
  return events.map((item) => {
    const result = redactTraceEvent(item);
    if (!result.success) {
      throw new Error(`Fixture redaction failed: ${result.code}`);
    }
    return result;
  });
}

function requestCompleted(
  sequence: number,
  durationMs: number,
  cost: number | undefined,
  currency = 'CAD',
): TraceEvent {
  return event(
    'request.completed',
    {
      provider: 'fixture-provider',
      model: 'fixture-model',
      requestClass: 'interactive',
      inputUnits: '10',
      outputUnits: '4',
      cachedInputUnits: '2',
      reasoningUnits: '1',
      durationMs: String(durationMs),
      ...(cost === undefined
        ? {}
        : {
            estimatedCostMicros: String(cost),
            currency,
            pricingVersion: 'pricing.v1',
          }),
      finishReason: 'complete',
    },
    sequence,
  );
}

function requestFailed(
  sequence: number,
  durationMs: number,
  cost: number | undefined,
  currency = 'CAD',
): TraceEvent {
  return event(
    'request.failed',
    {
      provider: 'fixture-provider',
      model: 'fixture-model',
      requestClass: 'interactive',
      durationMs: String(durationMs),
      causeCode: 'provider_timeout',
      timeout: true,
      ...(cost === undefined
        ? {}
        : {
            estimatedCostMicros: String(cost),
            currency,
            pricingVersion: 'pricing.v1',
          }),
    },
    sequence,
  );
}

function completedWork(startSequence: number): TraceEvent[] {
  return [
    event(
      'route.selected',
      {
        runtimeId: 'fixture.runtime',
        modelId: 'fixture-model',
        infrastructure: 'local',
        reasonCodes: ['fixture_route'],
        policyVersion: 'policy.v1',
        routerVersion: 'router.v1',
      },
      startSequence,
    ),
    event('execution.completed', { status: 'completed', durationMs: '80' }, startSequence + 1),
    event('task.completed', { durationMs: '100' }, startSequence + 2),
    event(
      'result.accepted',
      {
        resultId: 'result-1',
        acceptedBy: 'human',
        correctionRequired: false,
      },
      startSequence + 3,
    ),
    event(
      'outcome.recorded',
      {
        outcomeType: 'booking',
        status: 'achieved',
        value: '2.5',
        unit: 'appointments',
        qualityScore: '0.8',
        qualityScale: '0_to_1',
        evidenceRefs: ['event-evidence'],
        grader: { type: 'human', version: 'grader.v1' },
      },
      startSequence + 4,
    ),
  ];
}

function legacyEvent(
  eventType: string,
  payload: Record<string, unknown>,
  sequence: number,
): TraceEvent {
  return parseTraceEvent({
    schemaVersion: 'lens.trace.v0.1',
    eventId: `legacy-event-${sequence}`,
    traceId: 'legacy-trace',
    sessionId: 'legacy-session',
    taskId: 'legacy-task',
    executionId: 'legacy-execution',
    parentExecutionId: null,
    sequence: String(sequence),
    occurredAt: `2026-01-02T00:00:0${sequence}Z`,
    observedAt: `2026-01-02T00:00:0${sequence}Z`,
    source,
    dataClassification: 'internal',
    eventType,
    payload,
  });
}

function metric(
  analysis: LensAnalysis,
  metricId: string,
  labelValues: Readonly<Record<string, string>> = {},
): Metric {
  const found = analysis.metrics.items.find(
    (item) =>
      item.metricId === metricId &&
      item.labels.length === Object.keys(labelValues).length &&
      item.labels.every((label) => labelValues[label.name] === label.value),
  );
  if (found === undefined) {
    throw new Error(`Missing metric: ${metricId}`);
  }
  return found;
}

function completeness(analysis: LensAnalysis, dimension: string) {
  const found = analysis.completeness.dimensions.find((item) => item.dimension === dimension);
  if (found === undefined) {
    throw new Error(`Missing completeness dimension: ${dimension}`);
  }
  return found;
}

describe('nearestRank', () => {
  it('uses exact nearest-rank median and p95 selection', () => {
    const samples = [100n, 2n, 4n, 1n, 3n];
    expect(nearestRank(samples, 50n, 100n)).toBe(3n);
    expect(nearestRank(samples, 95n, 100n)).toBe(100n);
    expect(samples).toEqual([100n, 2n, 4n, 1n, 3n]);
  });
});

describe('streaming analyzer', () => {
  it('requires configured rules to match versioned rule-set plugins exactly', () => {
    const configuration = {
      ...DEFAULT_ANALYZER_CONFIGURATION,
      enabledRuleIds: ['fixture.rule'],
    };
    expect(() => createStreamingAnalyzer({ configuration })).toThrowError(
      expect.objectContaining({ code: ANALYZER_ERROR_CODES.ruleConfigurationMismatch }),
    );

    const ruleSet: AnalyzerRuleSet = {
      ruleSetVersion: 'fixture.rules.v0.1',
      ruleIds: ['fixture.rule'],
      consume: () => undefined,
      finish: () => ({ findings: [], limitations: [] }),
    };
    const analysis = analyzeRedactedEvents(redact([requestCompleted(1, 5, 0)]), {
      configuration,
      ruleSets: [ruleSet],
    });
    expect(analysis.ruleSetVersions).toEqual(['fixture.rules.v0.1']);
  });

  it('rejects findings emitted outside a plugin declared rule boundary', () => {
    const configuration = {
      ...DEFAULT_ANALYZER_CONFIGURATION,
      enabledRuleIds: ['fixture.rule'],
    };
    const ruleSet: AnalyzerRuleSet = {
      ruleSetVersion: 'fixture.rules.v0.1',
      ruleIds: ['fixture.rule'],
      consume: () => undefined,
      finish: () => ({
        findings: [
          {
            findingId: 'fixture-finding',
            ruleId: 'different.rule',
            ruleVersion: '0.1.0',
            severity: 'info',
            title: 'Fixture finding',
            observation: 'Synthetic test observation.',
            evidenceEventIds: ['event-1'],
            observed: { kind: 'count', value: 1n },
            impact: { status: 'not_estimated', reasonCode: 'fixture.only' },
            confidence: 'high',
            recommendation: 'No action; this finding exists only for a contract test.',
            limitations: [],
            autoApplied: false,
          },
        ],
        limitations: [],
      }),
    };
    const analyzer = createStreamingAnalyzer({ configuration, ruleSets: [ruleSet] });
    analyzer.consume(redact([requestCompleted(1, 5, 0)])[0]!);

    expect(() => analyzer.finish()).toThrowError(
      expect.objectContaining({ code: ANALYZER_ERROR_CODES.ruleOutputInvalid }),
    );
    expect(() => analyzer.finish()).toThrowError(
      expect.objectContaining({ code: ANALYZER_ERROR_CODES.ruleOutputInvalid }),
    );
  });

  it('reduces redacted events into deterministic exact metrics and identities', () => {
    const events = redact([
      event('session.started', { sessionClass: 'interactive' }, 1, {
        taskId: null,
        executionId: null,
      }),
      requestCompleted(2, 1, 0),
      requestCompleted(3, 2, 10),
      requestCompleted(4, 3, 20),
      requestCompleted(5, 4, 30),
      requestFailed(6, 100, 40),
      event(
        'tool.call_completed',
        {
          toolId: 'calendar',
          callId: 'call-1',
          operation: 'create_booking',
          durationMs: '12',
          requestBytes: '20',
          responseBytes: '40',
          success: true,
          contentStored: false,
        },
        7,
      ),
      event(
        'retry.started',
        {
          retryNumber: '1',
          causeCode: 'provider_timeout',
          strategyId: 'retry.v1',
          priorEventId: 'event-6',
          accumulatedCostIncluded: true,
        },
        8,
      ),
      event(
        'fallback.started',
        {
          fallbackNumber: '1',
          fromRouteEventId: 'route-a',
          toRouteEventId: 'route-b',
          causeCode: 'provider_timeout',
          priorExecutionId: 'execution-prior',
          accumulatedCostIncluded: true,
        },
        9,
      ),
      event(
        'fallback.completed',
        {
          fallbackNumber: '1',
          fromRouteEventId: 'route-a',
          toRouteEventId: 'route-b',
          status: 'succeeded',
        },
        10,
      ),
      event(
        'result.corrected',
        {
          resultId: 'result-1',
          correctionClass: 'minor',
          correctorType: 'human',
          correctionDurationMs: '20',
          acceptedAfterCorrection: true,
          qualityLabels: ['formatting'],
        },
        11,
      ),
      ...completedWork(12),
    ]);

    const first = analyzeRedactedEvents(events);
    const second = analyzeRedactedEvents(events);

    expect(serializeLensAnalysisJsonText(first)).toBe(serializeLensAnalysisJsonText(second));
    expect(first.findings).toEqual([]);
    expect(first.ruleSetVersions).toEqual([]);
    expect(metric(first, 'duration.request.median_ms').value).toEqual({
      kind: 'duration_ms',
      value: 3n,
    });
    expect(metric(first, 'duration.request.p95_ms').value).toEqual({
      kind: 'duration_ms',
      value: 100n,
    });
    expect(metric(first, 'activity.results_accepted_after_correction').value).toEqual({
      kind: 'count',
      value: 1n,
    });
    expect(metric(first, 'duration.correction.total_ms').value).toEqual({
      kind: 'duration_ms',
      value: 20n,
    });
    expect(metric(first, 'duration.correction.median_ms').value).toEqual({
      kind: 'duration_ms',
      value: 20n,
    });
    expect(metric(first, 'duration.correction.p95_ms').value).toEqual({
      kind: 'duration_ms',
      value: 20n,
    });
    expect(metric(first, 'cost.total', { currency: 'CAD' }).value).toEqual({
      kind: 'money_micros',
      value: 100n,
      currency: 'CAD',
      pricingVersions: ['pricing.v1'],
    });
    expect(
      metric(first, 'cost.per_completed_task', {
        currency: 'CAD',
        numerator_unit: 'money_micros',
      }).value,
    ).toEqual({ kind: 'ratio', numerator: 100n, denominator: 1n });
    expect(metric(first, 'reliability.request_failure_rate').value).toEqual({
      kind: 'ratio',
      numerator: 1n,
      denominator: 5n,
    });
    expect(
      metric(first, 'quality.outcome_score_average', {
        outcome_type: 'booking',
        unit: 'appointments',
      }).value,
    ).toEqual({ kind: 'ratio', numerator: 8n, denominator: 10n });
    expect(completeness(first, 'lifecycle').status).toBe('complete');
    expect(completeness(first, 'pricing').status).toBe('complete');
    expect(completeness(first, 'usage')).toMatchObject({
      status: 'partial',
      observed: 4n,
      eligible: 5n,
    });
  });

  it('preserves explicit zero cost as available data', () => {
    const analysis = analyzeRedactedEvents(
      redact([requestCompleted(1, 5, 0), ...completedWork(2)]),
    );

    expect(metric(analysis, 'cost.total', { currency: 'CAD' }).value).toMatchObject({
      kind: 'money_micros',
      value: 0n,
    });
    expect(
      metric(analysis, 'cost.per_completed_task', {
        currency: 'CAD',
        numerator_unit: 'money_micros',
      }).value,
    ).toEqual({ kind: 'ratio', numerator: 0n, denominator: 1n });
  });

  it('supports homogeneous v0.1 traces without inventing v0.2 lifecycle evidence', () => {
    const analysis = analyzeRedactedEvents(
      redact([
        legacyEvent(
          'request.completed',
          {
            provider: 'fixture-provider',
            model: 'fixture-model',
            requestClass: 'interactive',
            inputUnits: '1',
            outputUnits: '1',
            cachedInputUnits: '0',
            reasoningUnits: '0',
            durationMs: '5',
            estimatedCostMicros: '0',
            currency: 'CAD',
            pricingVersion: 'pricing.v1',
            finishReason: 'complete',
          },
          1,
        ),
        legacyEvent('execution.completed', { status: 'completed', durationMs: '8' }, 2),
        legacyEvent(
          'result.accepted',
          {
            resultId: 'legacy-result',
            acceptedBy: 'human',
            correctionRequired: false,
          },
          3,
        ),
        legacyEvent(
          'outcome.recorded',
          {
            outcomeType: 'booking',
            status: 'achieved',
            value: '1',
            unit: 'appointments',
            qualityScore: '1',
            qualityScale: '0_to_1',
            evidenceRefs: ['legacy-event-3'],
            grader: { type: 'human', version: 'grader.v1' },
          },
          4,
        ),
      ]),
    );

    expect(analysis.scope.traceSchemaVersion).toBe('lens.trace.v0.1');
    expect(metric(analysis, 'activity.tasks_completed').value).toEqual({
      kind: 'count',
      value: 0n,
    });
    expect(completeness(analysis, 'lifecycle').status).toBe('partial');
    expect(completeness(analysis, 'outcomes').status).toBe('complete');
    expect(metric(analysis, 'duration.correction.total_ms').value).toEqual({
      kind: 'unavailable',
      reasonCode: 'duration.correction_not_observed',
    });
    expect(metric(analysis, 'duration.correction.median_ms').value).toEqual({
      kind: 'unavailable',
      reasonCode: 'duration.correction_not_observed',
    });
  });

  it('keeps missing pricing distinct from zero', () => {
    const analysis = analyzeRedactedEvents(
      redact([requestCompleted(1, 5, 12), requestCompleted(2, 6, undefined), ...completedWork(3)]),
    );

    expect(completeness(analysis, 'pricing')).toMatchObject({
      status: 'partial',
      observed: 1n,
      eligible: 2n,
      reasonCodes: ['pricing.incomplete'],
    });
    expect(metric(analysis, 'cost.per_completed_task').value).toEqual({
      kind: 'unavailable',
      reasonCode: 'pricing.incomplete',
    });
  });

  it('reports pricing.not_observed consistently when no request includes pricing', () => {
    const analysis = analyzeRedactedEvents(
      redact([requestCompleted(1, 5, undefined), ...completedWork(2)]),
    );

    expect(completeness(analysis, 'pricing')).toMatchObject({
      status: 'unavailable',
      observed: 0n,
      eligible: 1n,
      reasonCodes: ['pricing.not_observed'],
    });
    expect(metric(analysis, 'cost.total').value).toEqual({
      kind: 'unavailable',
      reasonCode: 'pricing.not_observed',
    });
    expect(metric(analysis, 'cost.per_completed_task').value).toEqual({
      kind: 'unavailable',
      reasonCode: 'pricing.not_observed',
    });
    expect(metric(analysis, 'cost.per_accepted_result').value).toEqual({
      kind: 'unavailable',
      reasonCode: 'pricing.not_observed',
    });
    expect(
      metric(analysis, 'cost.per_outcome_unit', {
        outcome_type: 'booking',
        unit: 'appointments',
      }).value,
    ).toEqual({
      kind: 'unavailable',
      reasonCode: 'pricing.not_observed',
    });
  });

  it('fails closed with a resource limit when pricing-version cardinality exceeds the report bound', () => {
    const analyzer = createStreamingAnalyzer();
    const pricedEvents = redact(
      Array.from({ length: 257 }, (_, index) =>
        event(
          'request.completed',
          {
            provider: 'fixture-provider',
            model: 'fixture-model',
            requestClass: 'interactive',
            inputUnits: '10',
            outputUnits: '4',
            cachedInputUnits: '0',
            reasoningUnits: '0',
            durationMs: '5',
            estimatedCostMicros: '1',
            currency: 'CAD',
            pricingVersion: `pricing.v${index + 1}`,
            finishReason: 'complete',
          },
          index + 1,
          {
            occurredAt: `2026-01-01T00:${String(Math.floor(index / 60)).padStart(2, '0')}:${String(index % 60).padStart(2, '0')}Z`,
            observedAt: `2026-01-01T00:${String(Math.floor(index / 60)).padStart(2, '0')}:${String(index % 60).padStart(2, '0')}Z`,
          },
        ),
      ),
    );

    for (let index = 0; index < 256; index += 1) {
      analyzer.consume(pricedEvents[index]!);
    }
    expect(() => analyzer.consume(pricedEvents[256]!)).toThrowError(
      expect.objectContaining({ code: ANALYZER_ERROR_CODES.resourceLimit }),
    );
  });

  it('separates currencies and suppresses cross-currency unit economics', () => {
    const analysis = analyzeRedactedEvents(
      redact([
        requestCompleted(1, 5, 12, 'CAD'),
        requestCompleted(2, 6, 9, 'USD'),
        ...completedWork(3),
      ]),
    );

    expect(metric(analysis, 'cost.total', { currency: 'CAD' }).value).toMatchObject({
      value: 12n,
      currency: 'CAD',
    });
    expect(metric(analysis, 'cost.total', { currency: 'USD' }).value).toMatchObject({
      value: 9n,
      currency: 'USD',
    });
    expect(metric(analysis, 'cost.per_completed_task').value).toEqual({
      kind: 'unavailable',
      reasonCode: 'pricing.multiple_currencies',
    });
  });

  it('reports completed work without acceptance or outcome evidence as unavailable', () => {
    const analysis = analyzeRedactedEvents(
      redact([
        requestCompleted(1, 5, 1),
        event('execution.completed', { status: 'completed', durationMs: '8' }, 2),
        event('task.completed', { durationMs: '10' }, 3),
      ]),
    );

    expect(completeness(analysis, 'outcomes')).toEqual({
      dimension: 'outcomes',
      status: 'unavailable',
      observed: 0n,
      eligible: 1n,
      reasonCodes: ['outcomes.not_observed'],
    });
    expect(metric(analysis, 'outcomes.value').value).toEqual({
      kind: 'unavailable',
      reasonCode: 'outcomes.not_observed',
    });
  });

  it('marks partial lifecycle traces without manufacturing terminal events', () => {
    const analysis = analyzeRedactedEvents(
      redact([
        requestCompleted(1, 5, 1),
        event('execution.completed', { status: 'completed', durationMs: '8' }, 2),
      ]),
    );

    expect(completeness(analysis, 'lifecycle')).toMatchObject({
      status: 'partial',
      observed: 1n,
      eligible: 2n,
      reasonCodes: ['lifecycle.partial'],
    });
    expect(metric(analysis, 'activity.tasks_completed').value).toEqual({
      kind: 'count',
      value: 0n,
    });
  });

  it('records non-monotonic order as a completeness limitation', () => {
    const first = requestCompleted(2, 5, 1);
    const second = event('execution.completed', { status: 'completed', durationMs: '8' }, 1, {
      eventId: 'event-out-of-order',
      observedAt: '2026-01-01T00:00:03Z',
    });
    const analysis = analyzeRedactedEvents(redact([first, second]));

    expect(analysis.limitations).toEqual([
      expect.objectContaining({
        limitationId: 'ordering.non_monotonic',
        scope: 'completeness',
        targetIds: ['lifecycle', 'routing'],
      }),
    ]);
  });

  it('fails explicitly instead of dropping state at a resource boundary', () => {
    const analyzer = createStreamingAnalyzer({ resourceLimits: { maxEvents: 1 } });
    const events = redact([requestCompleted(1, 5, 1), requestCompleted(2, 6, 1)]);
    const first = events[0];
    const second = events[1];
    if (first === undefined || second === undefined) {
      throw new Error('Expected fixture events.');
    }
    analyzer.consume(first);

    expect(() => analyzer.consume(second)).toThrowError(
      expect.objectContaining({ code: ANALYZER_ERROR_CODES.resourceLimit }),
    );
    expect(() => analyzer.finish()).toThrowError(
      expect.objectContaining({ code: ANALYZER_ERROR_CODES.resourceLimit }),
    );
  });

  it('does not let callers raise analyzer resource ceilings', () => {
    expect(() => createStreamingAnalyzer({ resourceLimits: { maxEvents: 250_001 } })).toThrow(
      'maxEvents must not exceed the hard maximum 250000.',
    );
  });
});
