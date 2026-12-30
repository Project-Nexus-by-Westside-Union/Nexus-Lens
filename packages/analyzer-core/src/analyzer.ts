import { Buffer } from 'node:buffer';

import { REDACTION_POLICY_VERSION, type RedactionSuccess } from '@nexus-lens/redaction';
import {
  REPORT_MODEL_LIMITS,
  TraceDigestAccumulator,
  compareCanonicalText,
  computeAnalysisId,
  computeConfigurationDigest,
  parseAnalyzerConfiguration,
  parseLensAnalysis,
  serializeAnalyzerConfiguration,
  serializeLensAnalysis,
  type AnalyzerConfiguration,
  type CompletenessDimension,
  type CompletenessDimensionName,
  type Finding,
  type LensAnalysis,
  type Limitation,
  type Metric,
  type MetricLabelJson,
  type MetricValue,
} from '@nexus-lens/report-model';
import type { ExactDecimal, TraceEvent } from '@nexus-lens/trace-schema';

import { ANALYZER_ERROR_CODES, AnalyzerError } from './errors.js';
import { addExactDecimal, nearestRankFromSorted, type DecimalAccumulator } from './exact.js';
import { resolveAnalyzerResourceLimits, type AnalyzerResourceLimits } from './limits.js';
import type { AnalyzerRuleSet, RuleEvaluationContext, RuleEvaluationResult } from './rules.js';

export const ANALYZER_VERSION = '0.2.0';

export const DEFAULT_ANALYZER_CONFIGURATION: AnalyzerConfiguration = Object.freeze({
  schemaVersion: 'lens.config.analysis.v0.1',
  redactionPolicyVersion: REDACTION_POLICY_VERSION,
  enabledRuleIds: [],
  ruleParameters: [],
  limits: Object.freeze({
    maxMetrics: BigInt(REPORT_MODEL_LIMITS.metrics),
    maxFindings: BigInt(REPORT_MODEL_LIMITS.findings),
    maxLimitations: BigInt(REPORT_MODEL_LIMITS.limitations),
    maxEvidenceEventIdsPerFinding: BigInt(REPORT_MODEL_LIMITS.evidenceReferences),
  }),
});

export interface StreamingAnalyzerOptions {
  readonly configuration?: AnalyzerConfiguration;
  readonly resourceLimits?: Partial<AnalyzerResourceLimits>;
  readonly ruleSets?: readonly AnalyzerRuleSet[];
}

interface CostAggregate {
  totalMicros: bigint;
  readonly pricingVersions: Set<string>;
}

interface RequestAggregate {
  readonly runtimeId: string;
  readonly provider: string;
  readonly model: string;
  readonly requestClass: string;
  total: bigint;
  completed: bigint;
  failed: bigint;
  inputUnits: bigint;
  outputUnits: bigint;
  cachedInputUnits: bigint;
  reasoningUnits: bigint;
  readonly costs: Map<string, CostAggregate>;
}

interface OutcomeAggregate {
  readonly outcomeType: string;
  readonly unit: string;
  count: bigint;
  achieved: bigint;
  readonly value: DecimalAccumulator;
  readonly quality: DecimalAccumulator;
}

interface MutableCounters {
  requestCompleted: bigint;
  requestFailed: bigint;
  taskCompleted: bigint;
  taskFailed: bigint;
  executionCompleted: bigint;
  executionFailed: bigint;
  resultAccepted: bigint;
  resultCorrected: bigint;
  resultsAcceptedAfterCorrection: bigint;
  totalCorrectionDurationMs: bigint;
  outcomeRecorded: bigint;
  retryStarted: bigint;
  fallbackStarted: bigint;
  fallbackCompleted: bigint;
  fallbackSucceeded: bigint;
  timeoutFailures: bigint;
  totalFailures: bigint;
  inputUnits: bigint;
  outputUnits: bigint;
  cachedInputUnits: bigint;
  reasoningUnits: bigint;
  toolRequestBytes: bigint;
  toolResponseBytes: bigint;
}

const NUMERIC_STRING_BYTES = REPORT_MODEL_LIMITS.numericStringBytes;

function resourceError(kind: string): AnalyzerError {
  return new AnalyzerError(
    ANALYZER_ERROR_CODES.resourceLimit,
    'resource',
    `Analyzer ${kind} resource limit exceeded.`,
  );
}

function addBounded(set: Set<string>, value: string, limit: number, kind: string): void {
  if (!set.has(value) && set.size >= limit) {
    throw resourceError(kind);
  }
  set.add(value);
}

function unionSize(left: ReadonlySet<string>, right: ReadonlySet<string>): number {
  const [smaller, larger] = left.size <= right.size ? [left, right] : [right, left];
  let overlap = 0;
  for (const item of smaller) {
    if (larger.has(item)) {
      overlap += 1;
    }
  }
  return left.size + right.size - overlap;
}

function labels(entries: ReadonlyArray<readonly [string, string]>): readonly MetricLabelJson[] {
  return Object.freeze(
    entries
      .map(([name, value]) => Object.freeze({ name, value }))
      .sort((left, right) => compareCanonicalText(left.name, right.name)),
  );
}

function requestLabels(group: RequestAggregate): readonly MetricLabelJson[] {
  return labels([
    ['model', group.model],
    ['provider', group.provider],
    ['request_class', group.requestClass],
    ['runtime', group.runtimeId],
  ]);
}

function exactKey(parts: readonly string[]): string {
  return parts.join('\u0000');
}

function compareTimestamp(left: string, right: string): number {
  const instantDifference = Date.parse(left) - Date.parse(right);
  return instantDifference === 0 ? compareCanonicalText(left, right) : instantDifference;
}

function boundedNumeric(value: bigint): void {
  if (Buffer.byteLength(value.toString(10), 'utf8') > NUMERIC_STRING_BYTES) {
    throw new AnalyzerError(
      ANALYZER_ERROR_CODES.numericLimit,
      'resource',
      'An exact analyzer result exceeds the report numeric limit.',
    );
  }
}

function scalar(kind: 'count' | 'units' | 'bytes' | 'duration_ms', value: bigint): MetricValue {
  boundedNumeric(value);
  return { kind, value };
}

function ratio(numerator: bigint, denominator: bigint, reasonCode: string): MetricValue {
  if (denominator <= 0n) {
    return { kind: 'unavailable', reasonCode };
  }
  boundedNumeric(numerator);
  boundedNumeric(denominator);
  return { kind: 'ratio', numerator, denominator };
}

function unavailable(reasonCode: string): MetricValue {
  return { kind: 'unavailable', reasonCode };
}

function sameSortedValues(left: readonly string[], right: readonly string[]): boolean {
  if (left.length !== right.length) {
    return false;
  }
  return left.every((value, index) => value === right[index]);
}

function normalizeRuleSets(
  configuredRuleIds: readonly string[],
  ruleSets: readonly AnalyzerRuleSet[],
): readonly AnalyzerRuleSet[] {
  const orderedSets = [...ruleSets].sort((left, right) =>
    compareCanonicalText(left.ruleSetVersion, right.ruleSetVersion),
  );
  const versions = orderedSets.map((ruleSet) => ruleSet.ruleSetVersion);
  if (new Set(versions).size !== versions.length) {
    throw new AnalyzerError(
      ANALYZER_ERROR_CODES.ruleConfigurationMismatch,
      'policy',
      'Analyzer rule-set versions must be unique.',
    );
  }

  const providedRuleIds = orderedSets.flatMap((ruleSet) => [...ruleSet.ruleIds]);
  if (
    orderedSets.some((ruleSet) => ruleSet.ruleIds.length === 0) ||
    new Set(providedRuleIds).size !== providedRuleIds.length
  ) {
    throw new AnalyzerError(
      ANALYZER_ERROR_CODES.ruleConfigurationMismatch,
      'policy',
      'Analyzer rule sets must expose non-empty, unique rule identifiers.',
    );
  }
  providedRuleIds.sort(compareCanonicalText);
  const expectedRuleIds = [...configuredRuleIds].sort(compareCanonicalText);
  if (!sameSortedValues(providedRuleIds, expectedRuleIds)) {
    throw new AnalyzerError(
      ANALYZER_ERROR_CODES.ruleConfigurationMismatch,
      'policy',
      'Configured rule identifiers do not match the provided rule sets.',
    );
  }
  return Object.freeze(orderedSets);
}

function createCompletenessDimension(
  dimension: CompletenessDimensionName,
  observed: bigint,
  eligible: bigint,
  partialReason: string,
  unavailableReason: string,
): CompletenessDimension {
  if (eligible > 0n && observed === eligible) {
    return { dimension, status: 'complete', observed, eligible, reasonCodes: [] };
  }
  if (observed > 0n && observed < eligible) {
    return {
      dimension,
      status: 'partial',
      observed,
      eligible,
      reasonCodes: [partialReason],
    };
  }
  return {
    dimension,
    status: 'unavailable',
    observed: 0n,
    eligible,
    reasonCodes: [unavailableReason],
  };
}

function terminalWorkKey(event: TraceEvent): string | undefined {
  if (event.taskId !== null) {
    return exactKey(['task', event.traceId, event.taskId]);
  }
  if (event.executionId !== null) {
    return exactKey(['execution', event.traceId, event.executionId]);
  }
  return undefined;
}

function newCounters(): MutableCounters {
  return {
    requestCompleted: 0n,
    requestFailed: 0n,
    taskCompleted: 0n,
    taskFailed: 0n,
    executionCompleted: 0n,
    executionFailed: 0n,
    resultAccepted: 0n,
    resultCorrected: 0n,
    resultsAcceptedAfterCorrection: 0n,
    totalCorrectionDurationMs: 0n,
    outcomeRecorded: 0n,
    retryStarted: 0n,
    fallbackStarted: 0n,
    fallbackCompleted: 0n,
    fallbackSucceeded: 0n,
    timeoutFailures: 0n,
    totalFailures: 0n,
    inputUnits: 0n,
    outputUnits: 0n,
    cachedInputUnits: 0n,
    reasoningUnits: 0n,
    toolRequestBytes: 0n,
    toolResponseBytes: 0n,
  };
}

export class StreamingAnalyzer {
  readonly #configuration: AnalyzerConfiguration;
  readonly #resourceLimits: AnalyzerResourceLimits;
  readonly #ruleSets: readonly AnalyzerRuleSet[];
  readonly #traceDigest = new TraceDigestAccumulator();
  readonly #counters = newCounters();
  readonly #traceIds = new Set<string>();
  readonly #sessionIds = new Set<string>();
  readonly #taskIds = new Set<string>();
  readonly #executionIds = new Set<string>();
  readonly #toolCallIds = new Set<string>();
  readonly #succeededToolCallIds = new Set<string>();
  readonly #acceptedResultIds = new Set<string>();
  readonly #correctedResultIds = new Set<string>();
  readonly #completedTaskIds = new Set<string>();
  readonly #failedTaskIds = new Set<string>();
  readonly #completedExecutionIds = new Set<string>();
  readonly #failedExecutionIds = new Set<string>();
  readonly #routeExecutionIds = new Set<string>();
  readonly #completedWorkKeys = new Set<string>();
  readonly #outcomeWorkKeys = new Set<string>();
  readonly #lastSequenceByTrace = new Map<string, bigint>();
  readonly #requestGroups = new Map<string, RequestAggregate>();
  readonly #costs = new Map<string, CostAggregate>();
  readonly #outcomes = new Map<string, OutcomeAggregate>();
  readonly #requestDurations: bigint[] = [];
  readonly #executionDurations: bigint[] = [];
  readonly #taskDurations: bigint[] = [];
  readonly #correctionDurations: bigint[] = [];
  #traceSchemaVersion: TraceEvent['schemaVersion'] | undefined;
  #sourceObservedFrom: string | undefined;
  #sourceObservedThrough: string | undefined;
  #events = 0;
  #durationSamples = 0;
  #costGroups = 0;
  #pricedRequests = 0n;
  #orderingNonMonotonic = false;
  #failure: Error | undefined;
  #finalized: LensAnalysis | undefined;

  constructor(options: StreamingAnalyzerOptions = {}) {
    this.#configuration = parseAnalyzerConfiguration(
      serializeAnalyzerConfiguration(options.configuration ?? DEFAULT_ANALYZER_CONFIGURATION),
    );
    this.#resourceLimits = resolveAnalyzerResourceLimits(options.resourceLimits);
    this.#ruleSets = normalizeRuleSets(this.#configuration.enabledRuleIds, options.ruleSets ?? []);
    if (this.#configuration.redactionPolicyVersion !== REDACTION_POLICY_VERSION) {
      throw new AnalyzerError(
        ANALYZER_ERROR_CODES.redactionPolicyMismatch,
        'policy',
        'Analyzer configuration does not match the active redaction policy.',
      );
    }
  }

  consume(redacted: RedactionSuccess): void {
    if (this.#finalized !== undefined) {
      throw new AnalyzerError(
        ANALYZER_ERROR_CODES.alreadyFinalized,
        'analysis',
        'Analyzer is already finalized.',
      );
    }
    if (this.#failure !== undefined) {
      throw this.#failure;
    }

    try {
      this.#consumeRedacted(redacted);
    } catch (error) {
      const failure =
        error instanceof Error
          ? error
          : new AnalyzerError(
              ANALYZER_ERROR_CODES.resourceLimit,
              'analysis',
              'Analyzer failed while reducing a redacted event.',
            );
      this.#failure = failure;
      throw failure;
    }
  }

  #consumeRedacted(redacted: RedactionSuccess): void {
    if (redacted.summary.policyVersion !== this.#configuration.redactionPolicyVersion) {
      throw new AnalyzerError(
        ANALYZER_ERROR_CODES.redactionPolicyMismatch,
        'policy',
        'Redacted event policy does not match the analyzer configuration.',
      );
    }
    if (this.#events >= this.#resourceLimits.maxEvents) {
      throw resourceError('event');
    }

    const event = redacted.event;
    if (
      this.#traceSchemaVersion !== undefined &&
      this.#traceSchemaVersion !== event.schemaVersion
    ) {
      throw new AnalyzerError(
        ANALYZER_ERROR_CODES.mixedTraceSchema,
        'input',
        'Analyzer input must use one trace schema version.',
      );
    }
    this.#traceSchemaVersion ??= event.schemaVersion;
    this.#events += 1;
    this.#traceDigest.update(event);
    this.#trackEnvelope(event);
    this.#reduce(event);
    for (const ruleSet of this.#ruleSets) {
      ruleSet.consume(redacted);
    }
  }

  finish(): LensAnalysis {
    if (this.#finalized !== undefined) {
      return this.#finalized;
    }
    if (this.#failure !== undefined) {
      throw this.#failure;
    }
    try {
      return this.#finishAnalysis();
    } catch (error) {
      const failure =
        error instanceof Error
          ? error
          : new AnalyzerError(
              ANALYZER_ERROR_CODES.ruleOutputInvalid,
              'analysis',
              'Analyzer failed while finalizing rule output.',
            );
      this.#failure = failure;
      throw failure;
    }
  }

  #finishAnalysis(): LensAnalysis {
    if (
      this.#events === 0 ||
      this.#traceSchemaVersion === undefined ||
      this.#sourceObservedFrom === undefined ||
      this.#sourceObservedThrough === undefined
    ) {
      throw new AnalyzerError(
        ANALYZER_ERROR_CODES.emptyInput,
        'input',
        'Analyzer input contains no redacted events.',
      );
    }

    const metrics = this.#buildMetrics();
    if (BigInt(metrics.length) > this.#configuration.limits.maxMetrics) {
      throw new AnalyzerError(
        ANALYZER_ERROR_CODES.metricLimit,
        'resource',
        'Generated metrics exceed the configured metric limit.',
      );
    }
    const ruleOutput = this.#finishRules();
    const limitations = [...this.#buildLimitations(), ...ruleOutput.limitations];
    if (BigInt(limitations.length) > this.#configuration.limits.maxLimitations) {
      throw resourceError('limitation');
    }

    const traceDigest = this.#traceDigest.finish();
    const configurationDigest = computeConfigurationDigest(this.#configuration);
    const identity = {
      traceDigest,
      configurationDigest,
      analyzerVersion: ANALYZER_VERSION,
      ruleSetVersions: this.#ruleSets.map((ruleSet) => ruleSet.ruleSetVersion),
    } as const;
    const analysis: LensAnalysis = {
      schemaVersion: 'lens.analysis.v0.1',
      analysisId: computeAnalysisId(identity),
      analyzerVersion: ANALYZER_VERSION,
      ruleSetVersions: identity.ruleSetVersions,
      traceDigest,
      configurationDigest,
      sourceObservedThrough: this.#sourceObservedThrough,
      scope: {
        inputKind: 'canonical_jsonl',
        traceSchemaVersion: this.#traceSchemaVersion,
        redactionPolicyVersion: this.#configuration.redactionPolicyVersion,
        eventCount: BigInt(this.#events),
        sourceObservedFrom: this.#sourceObservedFrom,
      },
      completeness: { dimensions: this.#buildCompleteness() },
      metrics: { items: metrics },
      findings: ruleOutput.findings,
      limitations,
    };

    this.#finalized = parseLensAnalysis(serializeLensAnalysis(analysis));
    return this.#finalized;
  }

  #finishRules(): RuleEvaluationResult {
    const context: RuleEvaluationContext = Object.freeze({
      orderingReliable: !this.#orderingNonMonotonic,
      maxFindings: Number(this.#configuration.limits.maxFindings),
      maxEvidenceEventIdsPerFinding: Number(
        this.#configuration.limits.maxEvidenceEventIdsPerFinding,
      ),
    });
    const findings: Finding[] = [];
    const limitations: Limitation[] = [];
    const configuredRules = new Set(this.#configuration.enabledRuleIds);

    for (const ruleSet of this.#ruleSets) {
      const result = ruleSet.finish(context);
      const declaredRules = new Set(ruleSet.ruleIds);
      for (const finding of result.findings) {
        if (!configuredRules.has(finding.ruleId) || !declaredRules.has(finding.ruleId)) {
          throw new AnalyzerError(
            ANALYZER_ERROR_CODES.ruleOutputInvalid,
            'analysis',
            'A rule set emitted a finding for an unconfigured or undeclared rule.',
          );
        }
        if (finding.evidenceEventIds.length > context.maxEvidenceEventIdsPerFinding) {
          throw new AnalyzerError(
            ANALYZER_ERROR_CODES.ruleOutputInvalid,
            'resource',
            'A rule finding exceeds the configured evidence limit.',
          );
        }
        findings.push(finding);
        if (findings.length > context.maxFindings) {
          throw new AnalyzerError(
            ANALYZER_ERROR_CODES.ruleOutputInvalid,
            'resource',
            'Rule findings exceed the configured finding limit.',
          );
        }
      }
      limitations.push(...result.limitations);
    }
    return Object.freeze({
      findings: Object.freeze(findings),
      limitations: Object.freeze(limitations),
    });
  }

  #trackEnvelope(event: TraceEvent): void {
    addBounded(this.#traceIds, event.traceId, this.#resourceLimits.maxTraces, 'trace');
    addBounded(
      this.#sessionIds,
      exactKey(['session', event.traceId, event.sessionId]),
      this.#resourceLimits.maxSessions,
      'session',
    );
    if (event.taskId !== null) {
      addBounded(
        this.#taskIds,
        exactKey(['task', event.traceId, event.taskId]),
        this.#resourceLimits.maxTasks,
        'task',
      );
    }
    if (event.executionId !== null) {
      addBounded(
        this.#executionIds,
        exactKey(['execution', event.traceId, event.executionId]),
        this.#resourceLimits.maxExecutions,
        'execution',
      );
    }

    const previous = this.#lastSequenceByTrace.get(event.traceId);
    if (previous !== undefined && event.sequence <= previous) {
      this.#orderingNonMonotonic = true;
    }
    this.#lastSequenceByTrace.set(event.traceId, event.sequence);

    if (
      this.#sourceObservedFrom === undefined ||
      compareTimestamp(event.observedAt, this.#sourceObservedFrom) < 0
    ) {
      this.#sourceObservedFrom = event.observedAt;
    }
    if (
      this.#sourceObservedThrough === undefined ||
      compareTimestamp(event.observedAt, this.#sourceObservedThrough) > 0
    ) {
      this.#sourceObservedThrough = event.observedAt;
    }
  }

  #addDuration(target: bigint[], duration: bigint): void {
    if (this.#durationSamples >= this.#resourceLimits.maxDurationSamples) {
      throw resourceError('duration-sample');
    }
    target.push(duration);
    this.#durationSamples += 1;
  }

  #requestGroup(
    event: Extract<TraceEvent, { eventType: 'request.completed' | 'request.failed' }>,
  ): RequestAggregate {
    const key = exactKey([
      event.source.runtimeId,
      event.payload.provider,
      event.payload.model,
      event.payload.requestClass,
    ]);
    const existing = this.#requestGroups.get(key);
    if (existing !== undefined) {
      return existing;
    }
    if (this.#requestGroups.size >= this.#resourceLimits.maxRequestGroups) {
      throw resourceError('request-group');
    }
    const created: RequestAggregate = {
      runtimeId: event.source.runtimeId,
      provider: event.payload.provider,
      model: event.payload.model,
      requestClass: event.payload.requestClass,
      total: 0n,
      completed: 0n,
      failed: 0n,
      inputUnits: 0n,
      outputUnits: 0n,
      cachedInputUnits: 0n,
      reasoningUnits: 0n,
      costs: new Map(),
    };
    this.#requestGroups.set(key, created);
    return created;
  }

  #addCost(
    target: Map<string, CostAggregate>,
    event: Extract<TraceEvent, { eventType: 'request.completed' | 'request.failed' }>,
  ): void {
    const cost = event.payload.estimatedCostMicros;
    const currency = event.payload.currency;
    const pricingVersion = event.payload.pricingVersion;
    if (cost === undefined || currency === undefined || pricingVersion === undefined) {
      return;
    }
    let aggregate = target.get(currency);
    if (aggregate === undefined) {
      if (this.#costGroups >= this.#resourceLimits.maxCostGroups) {
        throw resourceError('cost-group');
      }
      aggregate = { totalMicros: 0n, pricingVersions: new Set() };
      target.set(currency, aggregate);
      this.#costGroups += 1;
    }
    aggregate.totalMicros += cost;
    addBounded(
      aggregate.pricingVersions,
      pricingVersion,
      REPORT_MODEL_LIMITS.ruleSets,
      'pricing-version',
    );
  }

  #reduceRequest(
    event: Extract<TraceEvent, { eventType: 'request.completed' | 'request.failed' }>,
  ): void {
    const group = this.#requestGroup(event);
    group.total += 1n;
    this.#addDuration(this.#requestDurations, event.payload.durationMs);
    if (event.payload.estimatedCostMicros !== undefined) {
      this.#pricedRequests += 1n;
    }
    this.#addCost(this.#costs, event);
    this.#addCost(group.costs, event);

    if (event.eventType === 'request.completed') {
      this.#counters.requestCompleted += 1n;
      group.completed += 1n;
      this.#counters.inputUnits += event.payload.inputUnits;
      this.#counters.outputUnits += event.payload.outputUnits;
      this.#counters.cachedInputUnits += event.payload.cachedInputUnits;
      this.#counters.reasoningUnits += event.payload.reasoningUnits;
      group.inputUnits += event.payload.inputUnits;
      group.outputUnits += event.payload.outputUnits;
      group.cachedInputUnits += event.payload.cachedInputUnits;
      group.reasoningUnits += event.payload.reasoningUnits;
    } else {
      this.#counters.requestFailed += 1n;
      this.#counters.totalFailures += 1n;
      if (event.payload.timeout) {
        this.#counters.timeoutFailures += 1n;
      }
      group.failed += 1n;
    }
  }

  #reduceOutcome(event: Extract<TraceEvent, { eventType: 'outcome.recorded' }>): void {
    const key = exactKey([event.payload.outcomeType, event.payload.unit]);
    let group = this.#outcomes.get(key);
    if (group === undefined) {
      if (this.#outcomes.size >= this.#resourceLimits.maxOutcomeGroups) {
        throw resourceError('outcome-group');
      }
      group = {
        outcomeType: event.payload.outcomeType,
        unit: event.payload.unit,
        count: 0n,
        achieved: 0n,
        value: { significand: 0n, scale: 0 },
        quality: { significand: 0n, scale: 0 },
      };
      this.#outcomes.set(key, group);
    }
    group.count += 1n;
    if (event.payload.status === 'achieved') {
      group.achieved += 1n;
    }
    addExactDecimal(group.value, event.payload.value);
    addExactDecimal(group.quality, event.payload.qualityScore);
    this.#counters.outcomeRecorded += 1n;
    const workKey = terminalWorkKey(event);
    if (workKey !== undefined) {
      addBounded(
        this.#outcomeWorkKeys,
        workKey,
        this.#resourceLimits.maxTasks + this.#resourceLimits.maxExecutions,
        'outcome-link',
      );
    }
  }

  #reduce(event: TraceEvent): void {
    switch (event.eventType) {
      case 'session.started':
      case 'context.measured':
      case 'tool.catalog_loaded':
        return;
      case 'request.completed':
      case 'request.failed':
        this.#reduceRequest(event);
        return;
      case 'tool.call_completed': {
        const callKey = exactKey(['tool_call', event.traceId, event.payload.callId]);
        addBounded(this.#toolCallIds, callKey, this.#resourceLimits.maxToolCalls, 'tool-call');
        if (event.payload.success) {
          addBounded(
            this.#succeededToolCallIds,
            callKey,
            this.#resourceLimits.maxToolCalls,
            'successful-tool-call',
          );
        }
        this.#counters.toolRequestBytes += event.payload.requestBytes;
        this.#counters.toolResponseBytes += event.payload.responseBytes;
        return;
      }
      case 'task.completed': {
        this.#counters.taskCompleted += 1n;
        this.#addDuration(this.#taskDurations, event.payload.durationMs);
        const workKey = terminalWorkKey(event);
        if (workKey !== undefined) {
          addBounded(this.#completedWorkKeys, workKey, this.#resourceLimits.maxTasks, 'work');
        }
        if (event.taskId !== null) {
          addBounded(
            this.#completedTaskIds,
            exactKey(['task', event.traceId, event.taskId]),
            this.#resourceLimits.maxTasks,
            'completed-task',
          );
        }
        return;
      }
      case 'task.failed':
        this.#counters.taskFailed += 1n;
        this.#counters.totalFailures += 1n;
        if (event.payload.timeout) {
          this.#counters.timeoutFailures += 1n;
        }
        this.#addDuration(this.#taskDurations, event.payload.durationMs);
        if (event.taskId !== null) {
          addBounded(
            this.#failedTaskIds,
            exactKey(['task', event.traceId, event.taskId]),
            this.#resourceLimits.maxTasks,
            'failed-task',
          );
        }
        return;
      case 'execution.completed': {
        this.#counters.executionCompleted += 1n;
        this.#addDuration(this.#executionDurations, event.payload.durationMs);
        if (event.executionId !== null) {
          addBounded(
            this.#completedExecutionIds,
            exactKey(['execution', event.traceId, event.executionId]),
            this.#resourceLimits.maxExecutions,
            'completed-execution',
          );
        }
        if (this.#traceSchemaVersion === 'lens.trace.v0.1') {
          const workKey = terminalWorkKey(event);
          if (workKey !== undefined) {
            addBounded(
              this.#completedWorkKeys,
              workKey,
              this.#resourceLimits.maxExecutions,
              'work',
            );
          }
        }
        return;
      }
      case 'execution.failed':
        this.#counters.executionFailed += 1n;
        this.#counters.totalFailures += 1n;
        if (event.payload.timeout) {
          this.#counters.timeoutFailures += 1n;
        }
        this.#addDuration(this.#executionDurations, event.payload.durationMs);
        if (event.executionId !== null) {
          addBounded(
            this.#failedExecutionIds,
            exactKey(['execution', event.traceId, event.executionId]),
            this.#resourceLimits.maxExecutions,
            'failed-execution',
          );
        }
        return;
      case 'result.accepted': {
        this.#counters.resultAccepted += 1n;
        addBounded(
          this.#acceptedResultIds,
          exactKey(['result', event.traceId, event.payload.resultId]),
          this.#resourceLimits.maxResults,
          'accepted-result',
        );
        const workKey = terminalWorkKey(event);
        if (workKey !== undefined) {
          addBounded(
            this.#outcomeWorkKeys,
            workKey,
            this.#resourceLimits.maxTasks + this.#resourceLimits.maxExecutions,
            'outcome-link',
          );
        }
        return;
      }
      case 'result.corrected':
        this.#counters.resultCorrected += 1n;
        this.#counters.totalCorrectionDurationMs += event.payload.correctionDurationMs;
        if (event.payload.acceptedAfterCorrection) {
          this.#counters.resultsAcceptedAfterCorrection += 1n;
        }
        this.#addDuration(this.#correctionDurations, event.payload.correctionDurationMs);
        addBounded(
          this.#correctedResultIds,
          exactKey(['result', event.traceId, event.payload.resultId]),
          this.#resourceLimits.maxResults,
          'corrected-result',
        );
        return;
      case 'outcome.recorded':
        this.#reduceOutcome(event);
        return;
      case 'retry.started':
        this.#counters.retryStarted += 1n;
        return;
      case 'route.selected':
        if (event.executionId !== null) {
          addBounded(
            this.#routeExecutionIds,
            exactKey(['execution', event.traceId, event.executionId]),
            this.#resourceLimits.maxExecutions,
            'routed-execution',
          );
        }
        return;
      case 'fallback.started':
        this.#counters.fallbackStarted += 1n;
        return;
      case 'fallback.completed':
        this.#counters.fallbackCompleted += 1n;
        if (event.payload.status === 'succeeded') {
          this.#counters.fallbackSucceeded += 1n;
        }
        return;
    }
  }

  #buildCompleteness(): readonly CompletenessDimension[] {
    const lifecycleEligible = BigInt(this.#taskIds.size + this.#executionIds.size);
    const lifecycleObserved = BigInt(
      unionSize(this.#completedTaskIds, this.#failedTaskIds) +
        unionSize(this.#completedExecutionIds, this.#failedExecutionIds),
    );
    const requestCount = this.#counters.requestCompleted + this.#counters.requestFailed;
    const completedWork = BigInt(this.#completedWorkKeys.size);
    let observedWork = 0n;
    for (const workKey of this.#completedWorkKeys) {
      if (this.#outcomeWorkKeys.has(workKey)) {
        observedWork += 1n;
      }
    }
    const outcomeCount = this.#counters.outcomeRecorded;

    return Object.freeze([
      createCompletenessDimension(
        'lifecycle',
        lifecycleObserved,
        lifecycleEligible,
        'lifecycle.partial',
        'lifecycle.not_observed',
      ),
      createCompletenessDimension(
        'usage',
        this.#counters.requestCompleted,
        requestCount,
        'usage.failed_request_units_missing',
        'usage.not_observed',
      ),
      createCompletenessDimension(
        'pricing',
        this.#pricedRequests,
        requestCount,
        'pricing.incomplete',
        'pricing.not_observed',
      ),
      createCompletenessDimension(
        'outcomes',
        observedWork,
        completedWork,
        'outcomes.incomplete',
        'outcomes.not_observed',
      ),
      createCompletenessDimension(
        'quality',
        outcomeCount,
        outcomeCount,
        'quality.incomplete',
        'quality.not_observed',
      ),
      createCompletenessDimension(
        'routing',
        BigInt(this.#routeExecutionIds.size),
        BigInt(this.#executionIds.size),
        'routing.incomplete',
        'routing.not_observed',
      ),
    ]);
  }

  #buildLimitations(): readonly Limitation[] {
    if (!this.#orderingNonMonotonic) {
      return [];
    }
    return [
      {
        limitationId: 'ordering.non_monotonic',
        code: 'ordering.non_monotonic',
        severity: 'warning',
        scope: 'completeness',
        targetIds: ['lifecycle', 'routing'],
        message:
          'At least one trace sequence was non-monotonic; order-dependent analysis must remain suppressed.',
      },
    ];
  }

  #buildMetrics(): readonly Metric[] {
    const metrics: Metric[] = [];
    const push = (
      metricId: string,
      value: MetricValue,
      metricLabels: readonly MetricLabelJson[] = [],
    ): void => {
      if (metrics.length >= Number(this.#configuration.limits.maxMetrics)) {
        throw new AnalyzerError(
          ANALYZER_ERROR_CODES.metricLimit,
          'resource',
          'Generated metrics exceed the configured metric limit.',
        );
      }
      metrics.push({ metricId, labels: metricLabels, value });
    };

    const requestCount = this.#counters.requestCompleted + this.#counters.requestFailed;
    const executionTerminal = this.#counters.executionCompleted + this.#counters.executionFailed;
    const taskTerminal = this.#counters.taskCompleted + this.#counters.taskFailed;
    const knownResultCount = BigInt(unionSize(this.#acceptedResultIds, this.#correctedResultIds));

    push('activity.sessions', scalar('count', BigInt(this.#sessionIds.size)));
    push('activity.tasks', scalar('count', BigInt(this.#taskIds.size)));
    push('activity.executions', scalar('count', BigInt(this.#executionIds.size)));
    push('activity.requests', scalar('count', requestCount));
    push('activity.requests_completed', scalar('count', this.#counters.requestCompleted));
    push('activity.requests_failed', scalar('count', this.#counters.requestFailed));
    push('activity.tool_calls', scalar('count', BigInt(this.#toolCallIds.size)));
    push('activity.tasks_completed', scalar('count', this.#counters.taskCompleted));
    push('activity.tasks_failed', scalar('count', this.#counters.taskFailed));
    push('activity.executions_completed', scalar('count', this.#counters.executionCompleted));
    push('activity.executions_failed', scalar('count', this.#counters.executionFailed));
    push('activity.results_accepted', scalar('count', this.#counters.resultAccepted));
    push('activity.results_corrected', scalar('count', this.#counters.resultCorrected));
    push(
      'activity.results_accepted_after_correction',
      scalar('count', this.#counters.resultsAcceptedAfterCorrection),
    );
    push('activity.outcomes_recorded', scalar('count', this.#counters.outcomeRecorded));
    push('activity.retries_started', scalar('count', this.#counters.retryStarted));
    push('activity.fallbacks_started', scalar('count', this.#counters.fallbackStarted));
    push('activity.fallbacks_completed', scalar('count', this.#counters.fallbackCompleted));

    push('usage.input_units', scalar('units', this.#counters.inputUnits));
    push('usage.output_units', scalar('units', this.#counters.outputUnits));
    push('usage.cached_input_units', scalar('units', this.#counters.cachedInputUnits));
    push('usage.reasoning_units', scalar('units', this.#counters.reasoningUnits));
    push('tools.request_bytes', scalar('bytes', this.#counters.toolRequestBytes));
    push('tools.response_bytes', scalar('bytes', this.#counters.toolResponseBytes));
    push(
      'tools.success_rate',
      ratio(
        BigInt(this.#succeededToolCallIds.size),
        BigInt(this.#toolCallIds.size),
        'denominator.no_tool_calls',
      ),
    );

    this.#addDurationMetrics(push, 'request', this.#requestDurations);
    this.#addDurationMetrics(push, 'execution', this.#executionDurations);
    this.#addDurationMetrics(push, 'task', this.#taskDurations);
    push(
      'duration.correction.total_ms',
      this.#traceSchemaVersion === 'lens.trace.v0.1'
        ? unavailable('duration.correction_not_observed')
        : scalar('duration_ms', this.#counters.totalCorrectionDurationMs),
    );
    this.#addDurationMetrics(push, 'correction', this.#correctionDurations);

    push(
      'reliability.task_completion_rate',
      ratio(this.#counters.taskCompleted, taskTerminal, 'denominator.no_terminal_tasks'),
    );
    push(
      'reliability.request_failure_rate',
      ratio(this.#counters.requestFailed, requestCount, 'denominator.no_requests'),
    );
    push(
      'reliability.execution_failure_rate',
      ratio(
        this.#counters.executionFailed,
        executionTerminal,
        'denominator.no_terminal_executions',
      ),
    );
    push(
      'reliability.retry_rate',
      ratio(this.#counters.retryStarted, requestCount, 'denominator.no_requests'),
    );
    push(
      'reliability.fallback_rate',
      ratio(
        this.#counters.fallbackStarted,
        executionTerminal,
        'denominator.no_terminal_executions',
      ),
    );
    push(
      'reliability.fallback_success_rate',
      ratio(
        this.#counters.fallbackSucceeded,
        this.#counters.fallbackCompleted,
        'denominator.no_completed_fallbacks',
      ),
    );
    push(
      'reliability.timeout_failure_rate',
      ratio(
        this.#counters.timeoutFailures,
        this.#counters.totalFailures,
        'denominator.no_failures',
      ),
    );
    push(
      'quality.acceptance_rate',
      ratio(BigInt(this.#acceptedResultIds.size), knownResultCount, 'denominator.no_known_results'),
    );
    push(
      'quality.correction_rate',
      ratio(
        BigInt(this.#correctedResultIds.size),
        knownResultCount,
        'denominator.no_known_results',
      ),
    );

    this.#addCostMetrics(push, requestCount);
    this.#addOutcomeMetrics(push, requestCount);
    this.#addRequestGroupMetrics(push);
    return metrics;
  }

  #addDurationMetrics(
    push: (id: string, value: MetricValue, labels?: readonly MetricLabelJson[]) => void,
    kind: 'request' | 'execution' | 'task' | 'correction',
    samples: readonly bigint[],
  ): void {
    const ordered =
      samples.length === 0
        ? samples
        : [...samples].sort((left, right) => (left < right ? -1 : left > right ? 1 : 0));
    const median = nearestRankFromSorted(ordered, 50n, 100n);
    const p95 = nearestRankFromSorted(ordered, 95n, 100n);
    push(
      `duration.${kind}.median_ms`,
      median === undefined
        ? unavailable(`duration.${kind}_not_observed`)
        : scalar('duration_ms', median),
    );
    push(
      `duration.${kind}.p95_ms`,
      p95 === undefined ? unavailable(`duration.${kind}_not_observed`) : scalar('duration_ms', p95),
    );
  }

  #addCostMetrics(
    push: (id: string, value: MetricValue, labels?: readonly MetricLabelJson[]) => void,
    requestCount: bigint,
  ): void {
    const orderedCosts = [...this.#costs.entries()].sort(([left], [right]) =>
      compareCanonicalText(left, right),
    );
    if (orderedCosts.length === 0) {
      push('cost.total', unavailable('pricing.not_observed'));
    } else {
      for (const [currency, aggregate] of orderedCosts) {
        boundedNumeric(aggregate.totalMicros);
        push(
          'cost.total',
          {
            kind: 'money_micros',
            value: aggregate.totalMicros,
            currency,
            pricingVersions: [...aggregate.pricingVersions].sort(compareCanonicalText),
          },
          labels([['currency', currency]]),
        );
      }
    }

    const completeSingleCurrency =
      requestCount > 0n && this.#pricedRequests === requestCount && orderedCosts.length === 1;
    if (!completeSingleCurrency) {
      const reason =
        this.#pricedRequests === 0n
          ? 'pricing.not_observed'
          : this.#pricedRequests < requestCount
            ? 'pricing.incomplete'
            : 'pricing.multiple_currencies';
      push('cost.per_completed_task', unavailable(reason));
      push('cost.per_accepted_result', unavailable(reason));
      return;
    }

    const only = orderedCosts[0];
    if (only === undefined) {
      return;
    }
    const [currency, aggregate] = only;
    const costLabels = labels([
      ['currency', currency],
      ['numerator_unit', 'money_micros'],
    ]);
    push(
      'cost.per_completed_task',
      ratio(aggregate.totalMicros, this.#counters.taskCompleted, 'denominator.no_completed_tasks'),
      costLabels,
    );
    push(
      'cost.per_accepted_result',
      ratio(
        aggregate.totalMicros,
        BigInt(this.#acceptedResultIds.size),
        'denominator.no_accepted_results',
      ),
      costLabels,
    );
  }

  #addOutcomeMetrics(
    push: (id: string, value: MetricValue, labels?: readonly MetricLabelJson[]) => void,
    requestCount: bigint,
  ): void {
    const ordered = [...this.#outcomes.values()].sort(
      (left, right) =>
        compareCanonicalText(left.outcomeType, right.outcomeType) ||
        compareCanonicalText(left.unit, right.unit),
    );
    if (ordered.length === 0) {
      push('outcomes.value', unavailable('outcomes.not_observed'));
      push('cost.per_outcome_unit', unavailable('outcomes.not_observed'));
      return;
    }

    for (const outcome of ordered) {
      boundedNumeric(outcome.value.significand);
      boundedNumeric(outcome.quality.significand);
      const outcomeLabels = labels([
        ['outcome_type', outcome.outcomeType],
        ['unit', outcome.unit],
      ]);
      push(
        'outcomes.value',
        {
          kind: 'exact_decimal',
          significand: outcome.value.significand,
          scale: BigInt(outcome.value.scale),
          unit: outcome.unit,
        },
        outcomeLabels,
      );
      push('outcomes.recorded', scalar('count', outcome.count), outcomeLabels);
      push('outcomes.achieved', scalar('count', outcome.achieved), outcomeLabels);
      push(
        'quality.outcome_score_average',
        ratio(
          outcome.quality.significand,
          outcome.count * 10n ** BigInt(outcome.quality.scale),
          'denominator.no_outcomes',
        ),
        outcomeLabels,
      );
    }

    const costs = [...this.#costs.entries()];
    const costComplete = requestCount > 0n && this.#pricedRequests === requestCount;
    if (ordered.length !== 1 || !costComplete || costs.length !== 1) {
      const reason =
        ordered.length !== 1
          ? 'outcomes.incomparable_groups'
          : this.#pricedRequests === 0n
            ? 'pricing.not_observed'
            : !costComplete
              ? 'pricing.incomplete'
              : 'pricing.multiple_currencies';
      for (const outcome of ordered) {
        push(
          'cost.per_outcome_unit',
          unavailable(reason),
          labels([
            ['outcome_type', outcome.outcomeType],
            ['unit', outcome.unit],
          ]),
        );
      }
      return;
    }

    const outcome = ordered[0];
    const cost = costs[0];
    if (outcome === undefined || cost === undefined) {
      return;
    }
    const [currency, aggregate] = cost;
    push(
      'cost.per_outcome_unit',
      outcome.value.significand <= 0n
        ? unavailable('denominator.non_positive_outcome')
        : ratio(
            aggregate.totalMicros * 10n ** BigInt(outcome.value.scale),
            outcome.value.significand,
            'denominator.non_positive_outcome',
          ),
      labels([
        ['currency', currency],
        ['numerator_unit', 'money_micros'],
        ['outcome_type', outcome.outcomeType],
        ['unit', outcome.unit],
      ]),
    );
  }

  #addRequestGroupMetrics(
    push: (id: string, value: MetricValue, labels?: readonly MetricLabelJson[]) => void,
  ): void {
    const groups = [...this.#requestGroups.values()].sort(
      (left, right) =>
        compareCanonicalText(left.runtimeId, right.runtimeId) ||
        compareCanonicalText(left.provider, right.provider) ||
        compareCanonicalText(left.model, right.model) ||
        compareCanonicalText(left.requestClass, right.requestClass),
    );
    for (const group of groups) {
      const groupLabels = requestLabels(group);
      push('activity.requests', scalar('count', group.total), groupLabels);
      push('activity.requests_completed', scalar('count', group.completed), groupLabels);
      push('activity.requests_failed', scalar('count', group.failed), groupLabels);
      push('usage.input_units', scalar('units', group.inputUnits), groupLabels);
      push('usage.output_units', scalar('units', group.outputUnits), groupLabels);
      push('usage.cached_input_units', scalar('units', group.cachedInputUnits), groupLabels);
      push('usage.reasoning_units', scalar('units', group.reasoningUnits), groupLabels);
      for (const [currency, aggregate] of [...group.costs.entries()].sort(([left], [right]) =>
        compareCanonicalText(left, right),
      )) {
        boundedNumeric(aggregate.totalMicros);
        push(
          'cost.total',
          {
            kind: 'money_micros',
            value: aggregate.totalMicros,
            currency,
            pricingVersions: [...aggregate.pricingVersions].sort(compareCanonicalText),
          },
          labels([
            ['currency', currency],
            ['model', group.model],
            ['provider', group.provider],
            ['request_class', group.requestClass],
            ['runtime', group.runtimeId],
          ]),
        );
      }
    }
  }
}

export function createStreamingAnalyzer(options: StreamingAnalyzerOptions = {}): StreamingAnalyzer {
  return new StreamingAnalyzer(options);
}

export function analyzeRedactedEvents(
  events: Iterable<RedactionSuccess>,
  options: StreamingAnalyzerOptions = {},
): LensAnalysis {
  const analyzer = createStreamingAnalyzer(options);
  for (const event of events) {
    analyzer.consume(event);
  }
  return analyzer.finish();
}

export type { ExactDecimal };
