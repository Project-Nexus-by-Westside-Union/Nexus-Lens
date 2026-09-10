import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

import { analyzeRedactedEvents, type RuleEvaluationContext } from '@nexus-lens/analyzer-core';
import { redactTraceEvent, type RedactionSuccess } from '@nexus-lens/redaction';
import {
  computeConfigurationDigest,
  serializeLensAnalysis,
  type RuleParameter,
} from '@nexus-lens/report-model';
import { parseTraceEvent, type TraceEvent } from '@nexus-lens/trace-schema';
import { describe, expect, it } from 'vitest';

import {
  STANDARD_RULE_DESCRIPTORS,
  STANDARD_RULE_IDS,
  STANDARD_RULE_PARAMETER_IDS,
  STANDARD_RULE_SET_VERSION,
  StandardRuleError,
  createStandardAnalyzerConfiguration,
  createStandardRuleSet,
  type StandardRuleId,
} from '../src/index.js';

const positiveFixturePath = fileURLToPath(
  new URL('../../../tests/fixtures/rules-standard/all-positive.jsonl', import.meta.url),
);
const positiveLabelsPath = fileURLToPath(
  new URL('../../../tests/fixtures/rules-standard/all-positive.labels.json', import.meta.url),
);
const goldenFindingsPath = fileURLToPath(
  new URL('../../../tests/fixtures/rules-standard/golden-findings.json', import.meta.url),
);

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
    occurredAt: `2026-03-01T00:00:${String(sequence).padStart(2, '0')}Z`,
    observedAt: `2026-03-01T00:00:${String(sequence).padStart(2, '0')}Z`,
    source,
    dataClassification: 'internal',
    eventType,
    payload,
    ...overrides,
  });
}

function session(sequence = 1): TraceEvent {
  return event('session.started', { sessionClass: 'managed' }, sequence, {
    taskId: null,
    executionId: null,
  });
}

function request(sequence: number, priced: boolean): TraceEvent {
  return event(
    'request.completed',
    {
      provider: 'fixture-provider',
      model: 'fixture-model',
      requestClass: 'interactive',
      inputUnits: '10',
      outputUnits: '2',
      cachedInputUnits: '0',
      reasoningUnits: '0',
      durationMs: '10',
      ...(priced
        ? {
            estimatedCostMicros: '0',
            currency: 'CAD',
            pricingVersion: 'pricing.v1',
          }
        : {}),
      finishReason: 'complete',
    },
    sequence,
  );
}

function failedRequest(sequence: number, priced: boolean): TraceEvent {
  return event(
    'request.failed',
    {
      provider: 'fixture-provider',
      model: 'fixture-model',
      requestClass: 'interactive',
      durationMs: '10',
      causeCode: 'provider_failure',
      timeout: false,
      ...(priced
        ? {
            estimatedCostMicros: '0',
            currency: 'CAD',
            pricingVersion: 'pricing.v1',
          }
        : {}),
    },
    sequence,
  );
}

function toolCall(sequence: number, callId = `call-${sequence}`): TraceEvent {
  return event(
    'tool.call_completed',
    {
      toolId: 'status-tool',
      callId,
      operation: 'check_status',
      durationMs: '2',
      requestBytes: '1',
      responseBytes: '1',
      success: true,
      contentStored: false,
    },
    sequence,
  );
}

function retry(sequence: number, strategyId = 'same-strategy'): TraceEvent {
  return event(
    'retry.started',
    {
      retryNumber: String(sequence),
      causeCode: 'same_failure',
      strategyId,
      priorEventId: `prior-${sequence}`,
      accumulatedCostIncluded: true,
    },
    sequence,
  );
}

function fallbackStarted(sequence: number, number: number, toRoute: string): TraceEvent {
  return event(
    'fallback.started',
    {
      fallbackNumber: String(number),
      fromRouteEventId: `from-route-${number}`,
      toRouteEventId: toRoute,
      causeCode: 'route_failure',
      priorExecutionId: `prior-execution-${number}`,
      accumulatedCostIncluded: true,
    },
    sequence,
  );
}

function fallbackCompleted(
  sequence: number,
  number: number,
  toRoute: string,
  status: 'succeeded' | 'failed',
): TraceEvent {
  return event(
    'fallback.completed',
    {
      fallbackNumber: String(number),
      fromRouteEventId: `from-route-${number}`,
      toRouteEventId: toRoute,
      status,
    },
    sequence,
  );
}

function accepted(sequence: number, overrides: Record<string, unknown> = {}): TraceEvent {
  return event(
    'result.accepted',
    {
      resultId: `result-${sequence}`,
      acceptedBy: 'human',
      correctionRequired: false,
    },
    sequence,
    overrides,
  );
}

function outcome(sequence: number): TraceEvent {
  return event(
    'outcome.recorded',
    {
      outcomeType: 'booking',
      status: 'achieved',
      value: '1',
      unit: 'appointments',
      qualityScore: '1',
      qualityScale: '0_to_1',
      evidenceRefs: [`event-${sequence - 1}`],
      grader: { type: 'human', version: 'grader.v1' },
    },
    sequence,
  );
}

function catalog(sequence: number, schemaUnits = '10000'): TraceEvent {
  return event(
    'tool.catalog_loaded',
    {
      toolCount: '20',
      schemaUnits,
      measurementMethod: 'runtime_reported',
    },
    sequence,
  );
}

function context(sequence: number, toolSchemaUnits: string, totalUnits = '40000'): TraceEvent {
  return event(
    'context.measured',
    {
      totalUnits,
      systemUnits: '1000',
      historyUnits: '1000',
      toolSchemaUnits,
      toolResultUnits: '0',
      measurementMethod: 'runtime_reported',
    },
    sequence,
  );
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

function analyzeRule(
  ruleId: StandardRuleId,
  events: readonly TraceEvent[],
  ruleParameters: readonly RuleParameter[] = [],
) {
  const configuration = createStandardAnalyzerConfiguration({
    enabledRuleIds: [ruleId],
    ruleParameters,
  });
  return analyzeRedactedEvents(redact(events), {
    configuration,
    ruleSets: [createStandardRuleSet(configuration)],
  });
}

async function readRedactedFixture(): Promise<readonly RedactionSuccess[]> {
  const contents = await readFile(positiveFixturePath, 'utf8');
  return redact(
    contents
      .trim()
      .split('\n')
      .map((line) => parseTraceEvent(JSON.parse(line) as unknown)),
  );
}

function ruleIds(findings: ReadonlyArray<{ readonly ruleId: string }>): string[] {
  return findings.map((finding) => finding.ruleId).sort();
}

describe('standard rule contracts and configuration', () => {
  it('publishes six versioned descriptors in canonical rule order', () => {
    expect(STANDARD_RULE_SET_VERSION).toBe('lens.rules.standard.v0.1');
    expect(STANDARD_RULE_DESCRIPTORS.map((descriptor) => descriptor.ruleId)).toEqual(
      STANDARD_RULE_IDS,
    );
  });

  it('accepts bounded exact threshold overrides', () => {
    const parameter: RuleParameter = {
      ruleId: 'reliability.retry_loop',
      parameterId: STANDARD_RULE_PARAMETER_IDS.retryMinimumCount,
      value: { kind: 'count', value: 4n },
    };
    const defaults = createStandardAnalyzerConfiguration({
      enabledRuleIds: ['reliability.retry_loop'],
    });
    const overridden = createStandardAnalyzerConfiguration({
      enabledRuleIds: ['reliability.retry_loop'],
      ruleParameters: [parameter],
    });
    expect(computeConfigurationDigest(overridden)).not.toBe(computeConfigurationDigest(defaults));
    expect(
      analyzeRedactedEvents(redact([session(), retry(2), retry(3), retry(4)]), {
        configuration: overridden,
        ruleSets: [createStandardRuleSet(overridden)],
      }).findings,
    ).toEqual([]);
  });

  it('rejects unknown and unsafe parameter values', () => {
    const unknown: RuleParameter = {
      ruleId: 'reliability.retry_loop',
      parameterId: 'unknown_parameter',
      value: { kind: 'count', value: 3n },
    };
    const unknownConfiguration = createStandardAnalyzerConfiguration({
      enabledRuleIds: ['reliability.retry_loop'],
      ruleParameters: [unknown],
    });
    expect(() => createStandardRuleSet(unknownConfiguration)).toThrowError(StandardRuleError);

    const unsafe: RuleParameter = {
      ruleId: 'reliability.retry_loop',
      parameterId: STANDARD_RULE_PARAMETER_IDS.retryMinimumCount,
      value: { kind: 'count', value: 101n },
    };
    const unsafeConfiguration = createStandardAnalyzerConfiguration({
      enabledRuleIds: ['reliability.retry_loop'],
      ruleParameters: [unsafe],
    });
    expect(() => createStandardRuleSet(unsafeConfiguration)).toThrowError(StandardRuleError);

    const tooSmallShare: RuleParameter = {
      ruleId: 'context.tool_schema_dominance',
      parameterId: STANDARD_RULE_PARAMETER_IDS.toolSchemaMinimumShare,
      value: { kind: 'ratio', numerator: 1n, denominator: 101n },
    };
    const tooSmallShareConfiguration = createStandardAnalyzerConfiguration({
      enabledRuleIds: ['context.tool_schema_dominance'],
      ruleParameters: [tooSmallShare],
    });
    expect(() => createStandardRuleSet(tooSmallShareConfiguration)).toThrowError(StandardRuleError);
  });
});

describe('observability.missing_outcome', () => {
  it('fires for explicitly completed work without acceptance or outcome', () => {
    const analysis = analyzeRule('observability.missing_outcome', [
      session(),
      event('task.completed', { durationMs: '20' }, 2),
    ]);
    expect(ruleIds(analysis.findings)).toEqual(['observability.missing_outcome']);
  });

  it('does not fire when the completed work has an accepted result', () => {
    expect(
      analyzeRule('observability.missing_outcome', [
        session(),
        event('task.completed', { durationMs: '20' }, 2),
        accepted(3),
      ]).findings,
    ).toEqual([]);
  });

  it('uses exact work identity at the linkage boundary', () => {
    const analysis = analyzeRule('observability.missing_outcome', [
      session(),
      event('task.completed', { durationMs: '20' }, 2),
      accepted(3, { taskId: 'different-task', executionId: 'different-execution' }),
    ]);
    expect(ruleIds(analysis.findings)).toEqual(['observability.missing_outcome']);
  });

  it('does not infer missing outcome without completion evidence', () => {
    expect(analyzeRule('observability.missing_outcome', [session(), outcome(2)]).findings).toEqual(
      [],
    );
  });
});

describe('observability.unpriced_usage', () => {
  it('fires when a terminal request has no cost triplet', () => {
    expect(
      ruleIds(analyzeRule('observability.unpriced_usage', [session(), request(2, false)]).findings),
    ).toEqual(['observability.unpriced_usage']);
  });

  it('applies the same pricing requirement to failed requests', () => {
    expect(
      ruleIds(
        analyzeRule('observability.unpriced_usage', [session(), failedRequest(2, false)]).findings,
      ),
    ).toEqual(['observability.unpriced_usage']);
  });

  it('does not fire when request pricing is present', () => {
    expect(
      analyzeRule('observability.unpriced_usage', [session(), request(2, true)]).findings,
    ).toEqual([]);
  });

  it('treats explicit zero cost as priced at the boundary', () => {
    expect(
      analyzeRule('observability.unpriced_usage', [session(), request(2, true)]).findings,
    ).toEqual([]);
  });

  it('does not fire without eligible request evidence', () => {
    expect(analyzeRule('observability.unpriced_usage', [session()]).findings).toEqual([]);
  });
});

describe('context.tool_schema_dominance', () => {
  it('fires above both context thresholds', () => {
    expect(
      ruleIds(
        analyzeRule('context.tool_schema_dominance', [
          session(),
          catalog(2, '11000'),
          context(3, '11000'),
        ]).findings,
      ),
    ).toEqual(['context.tool_schema_dominance']);
  });

  it('does not fire below the minimum share', () => {
    expect(
      analyzeRule('context.tool_schema_dominance', [
        session(),
        catalog(2),
        context(3, '10000', '50000'),
      ]).findings,
    ).toEqual([]);
  });

  it('fires exactly at 10000 units and 25 percent', () => {
    expect(
      ruleIds(
        analyzeRule('context.tool_schema_dominance', [session(), catalog(2), context(3, '10000')])
          .findings,
      ),
    ).toEqual(['context.tool_schema_dominance']);
  });

  it('does not fire when catalog evidence is missing', () => {
    expect(
      analyzeRule('context.tool_schema_dominance', [session(), context(2, '10000')]).findings,
    ).toEqual([]);
  });
});

describe('workflow.model_mediated_polling', () => {
  it('fires when repeated polls have model requests between them', () => {
    const analysis = analyzeRule('workflow.model_mediated_polling', [
      session(),
      toolCall(2),
      request(3, true),
      toolCall(4),
      request(5, true),
      toolCall(6),
      request(7, true),
      toolCall(8),
    ]);
    expect(ruleIds(analysis.findings)).toEqual(['workflow.model_mediated_polling']);
  });

  it('does not fire for repeated tools without intervening model requests', () => {
    expect(
      analyzeRule('workflow.model_mediated_polling', [
        session(),
        toolCall(2),
        toolCall(3),
        toolCall(4),
      ]).findings,
    ).toEqual([]);
  });

  it('fires at exactly three mediated polls', () => {
    const analysis = analyzeRule('workflow.model_mediated_polling', [
      session(),
      toolCall(2),
      request(3, true),
      toolCall(4),
      request(5, true),
      toolCall(6),
    ]);
    expect(analysis.findings[0]?.observed).toEqual({ kind: 'count', value: 3n });
  });

  it('does not fire with only two mediated polls', () => {
    expect(
      analyzeRule('workflow.model_mediated_polling', [
        session(),
        toolCall(2),
        request(3, true),
        toolCall(4),
      ]).findings,
    ).toEqual([]);
  });
});

describe('reliability.retry_loop', () => {
  it('fires above the repeated retry threshold', () => {
    expect(
      ruleIds(
        analyzeRule('reliability.retry_loop', [session(), retry(2), retry(3), retry(4), retry(5)])
          .findings,
      ),
    ).toEqual(['reliability.retry_loop']);
  });

  it('does not combine retries that use different strategies', () => {
    expect(
      analyzeRule('reliability.retry_loop', [
        session(),
        retry(2, 'strategy-a'),
        retry(3, 'strategy-b'),
        retry(4, 'strategy-c'),
      ]).findings,
    ).toEqual([]);
  });

  it('fires at exactly three identical retries', () => {
    const analysis = analyzeRule('reliability.retry_loop', [
      session(),
      retry(2),
      retry(3),
      retry(4),
    ]);
    expect(analysis.findings[0]?.observed).toEqual({ kind: 'count', value: 3n });
  });

  it('does not fire with only two retry events', () => {
    expect(analyzeRule('reliability.retry_loop', [session(), retry(2), retry(3)]).findings).toEqual(
      [],
    );
  });
});

describe('reliability.fallback_thrashing', () => {
  it('fires when a fallback returns to a route that already failed', () => {
    const parameter: RuleParameter = {
      ruleId: 'reliability.fallback_thrashing',
      parameterId: STANDARD_RULE_PARAMETER_IDS.fallbackMinimumCount,
      value: { kind: 'count', value: 3n },
    };
    const analysis = analyzeRule(
      'reliability.fallback_thrashing',
      [
        session(),
        fallbackStarted(2, 1, 'route-b'),
        fallbackCompleted(3, 1, 'route-b', 'failed'),
        fallbackStarted(4, 2, 'route-b'),
        accepted(5),
      ],
      [parameter],
    );
    expect(ruleIds(analysis.findings)).toEqual(['reliability.fallback_thrashing']);
  });

  it('does not fire when the threshold chain reaches an accepted result', () => {
    expect(
      analyzeRule('reliability.fallback_thrashing', [
        session(),
        fallbackStarted(2, 1, 'route-b'),
        fallbackCompleted(3, 1, 'route-b', 'succeeded'),
        fallbackStarted(4, 2, 'route-c'),
        accepted(5),
      ]).findings,
    ).toEqual([]);
  });

  it('fires at exactly two fallbacks without an accepted result', () => {
    const analysis = analyzeRule('reliability.fallback_thrashing', [
      session(),
      fallbackStarted(2, 1, 'route-b'),
      fallbackStarted(3, 2, 'route-c'),
    ]);
    expect(analysis.findings[0]?.observed).toEqual({ kind: 'count', value: 2n });
  });

  it('does not fire with only one fallback and no failed-route return', () => {
    expect(
      analyzeRule('reliability.fallback_thrashing', [session(), fallbackStarted(2, 1, 'route-b')])
        .findings,
    ).toEqual([]);
  });
});

describe('ordering, bounds, and golden output', () => {
  it('suppresses order-dependent findings when a trace sequence is non-monotonic', () => {
    const outOfOrder = toolCall(2, 'later-call');
    const earlier = request(1, true);
    const analysis = analyzeRule('workflow.model_mediated_polling', [
      session(3),
      outOfOrder,
      earlier,
      toolCall(4),
      request(5, true),
      toolCall(6),
    ]);
    expect(analysis.findings).toEqual([]);
    expect(analysis.limitations.map((limitation) => limitation.code)).toContain(
      'ordering.non_monotonic',
    );
  });

  it('fails instead of dropping rule evidence at its resource ceiling', () => {
    const configuration = createStandardAnalyzerConfiguration({
      enabledRuleIds: ['reliability.retry_loop'],
    });
    const ruleSet = createStandardRuleSet(configuration, {
      resourceLimits: { maxEvidenceReferences: 1 },
    });
    let failure: Error | undefined;
    expect(() => {
      for (const item of redact([retry(1), retry(2)])) {
        try {
          ruleSet.consume(item);
        } catch (error) {
          failure = error as Error;
          throw error;
        }
      }
    }).toThrowError(StandardRuleError);
    expect(() => ruleSet.consume(redact([retry(3)])[0]!)).toThrow(failure);
    const context: RuleEvaluationContext = {
      orderingReliable: true,
      maxFindings: Number(configuration.limits.maxFindings),
      maxEvidenceEventIdsPerFinding: Number(configuration.limits.maxEvidenceEventIdsPerFinding),
    };
    expect(() => ruleSet.finish(context)).toThrow(failure);
  });

  it('matches the labeled all-positive fixture and byte-stable golden findings', async () => {
    const configuration = createStandardAnalyzerConfiguration();
    const events = await readRedactedFixture();
    const first = analyzeRedactedEvents(events, {
      configuration,
      ruleSets: [createStandardRuleSet(configuration)],
    });
    const second = analyzeRedactedEvents(events, {
      configuration,
      ruleSets: [createStandardRuleSet(configuration)],
    });
    const labels = JSON.parse(await readFile(positiveLabelsPath, 'utf8')) as {
      readonly expectedRuleIds: string[];
    };
    const golden = JSON.stringify(
      JSON.parse(await readFile(goldenFindingsPath, 'utf8')) as unknown,
      null,
      2,
    );
    const firstJson = JSON.stringify(serializeLensAnalysis(first).findings, null, 2);
    const secondJson = JSON.stringify(serializeLensAnalysis(second).findings, null, 2);

    expect(ruleIds(first.findings)).toEqual([...labels.expectedRuleIds].sort());
    expect(firstJson).toBe(secondJson);
    expect(firstJson).toBe(golden);
  });
});
