import { createHash } from 'node:crypto';

import type {
  AnalyzerRuleSet,
  RuleEvaluationContext,
  RuleEvaluationResult,
} from '@nexus-lens/analyzer-core';
import type { RedactionSuccess } from '@nexus-lens/redaction';
import type { AnalyzerConfiguration, Finding, MetricValue } from '@nexus-lens/report-model';
import type { TraceEvent } from '@nexus-lens/trace-schema';

import { resolveStandardRuleThresholds, type StandardRuleThresholds } from './configuration.js';
import {
  STANDARD_RULE_IDS,
  STANDARD_RULE_SET_VERSION,
  STANDARD_RULE_VERSION,
  type StandardRuleId,
} from './contracts.js';
import { STANDARD_RULE_ERROR_CODES, StandardRuleError } from './errors.js';
import { resolveStandardRuleResourceLimits, type StandardRuleResourceLimits } from './limits.js';

export interface StandardRuleSetOptions {
  readonly resourceLimits?: Partial<StandardRuleResourceLimits>;
}

interface EventReference {
  readonly eventId: string;
  readonly traceId: string;
  readonly sequence: bigint;
}

interface CompletionState {
  readonly workKey: string;
  reference: EventReference;
}

interface ContextCandidate {
  readonly reference: EventReference;
  readonly catalogReference?: EventReference;
  readonly totalUnits: bigint;
  readonly toolSchemaUnits: bigint;
}

interface ContextState {
  latestCatalog?: EventReference;
  candidate?: ContextCandidate;
}

interface PollingOperationState {
  lastRequestEpoch: bigint;
  currentCount: bigint;
  currentEvidence: EventReference[];
  bestCount: bigint;
  bestEvidence: EventReference[];
}

interface PollingExecutionState {
  requestEpoch: bigint;
  lastRequest?: EventReference;
  readonly operations: Map<string, PollingOperationState>;
}

interface RetryState {
  readonly groupKey: string;
  count: bigint;
  readonly evidence: EventReference[];
}

interface FallbackState {
  readonly workKey: string;
  starts: bigint;
  returnedToFailedRoute: boolean;
  readonly failedRoutes: Set<string>;
  readonly evidence: EventReference[];
}

interface FindingInput {
  readonly ruleId: StandardRuleId;
  readonly groupIdentity: string;
  readonly severity: Finding['severity'];
  readonly title: string;
  readonly observation: string;
  readonly evidence: readonly EventReference[];
  readonly observed: MetricValue;
  readonly threshold?: MetricValue;
  readonly confidence: Finding['confidence'];
  readonly recommendation: string;
  readonly guardrail?: string;
  readonly impactReason: string;
}

const SEVERITY_ORDER: Readonly<Record<Finding['severity'], number>> = Object.freeze({
  high: 0,
  medium: 1,
  low: 2,
  info: 3,
});

function compareText(left: string, right: string): number {
  return left === right ? 0 : left < right ? -1 : 1;
}

function exactKey(parts: readonly string[]): string {
  return parts.join('\u0000');
}

function reference(event: TraceEvent): EventReference {
  return { eventId: event.eventId, traceId: event.traceId, sequence: event.sequence };
}

function compareReferences(left: EventReference, right: EventReference): number {
  return (
    compareText(left.traceId, right.traceId) ||
    (left.sequence < right.sequence ? -1 : left.sequence > right.sequence ? 1 : 0) ||
    compareText(left.eventId, right.eventId)
  );
}

function canonicalEvidence(references: readonly EventReference[]): string[] {
  const unique = new Map<string, EventReference>();
  for (const item of references) {
    unique.set(item.eventId, item);
  }
  return [...unique.values()].sort(compareReferences).map((item) => item.eventId);
}

function workKey(event: TraceEvent): string | undefined {
  if (event.taskId !== null) {
    return exactKey(['task', event.traceId, event.taskId]);
  }
  if (event.executionId !== null) {
    return exactKey(['execution', event.traceId, event.executionId]);
  }
  return undefined;
}

function executionKey(event: TraceEvent): string | undefined {
  return event.executionId === null
    ? undefined
    : exactKey(['execution', event.traceId, event.executionId]);
}

function findingId(ruleId: StandardRuleId, groupIdentity: string): string {
  const identity = JSON.stringify({
    schemaVersion: 'lens.finding.identity.v0.1',
    ruleSetVersion: STANDARD_RULE_SET_VERSION,
    ruleId,
    ruleVersion: STANDARD_RULE_VERSION,
    groupIdentity,
  });
  return `finding:${createHash('sha256').update(identity, 'utf8').digest('hex')}`;
}

function createFinding(input: FindingInput): Finding {
  const evidenceEventIds = canonicalEvidence(input.evidence);
  if (evidenceEventIds.length === 0) {
    throw new StandardRuleError(
      STANDARD_RULE_ERROR_CODES.resourceLimit,
      'resource',
      'A triggered standard rule has no retained evidence reference.',
    );
  }
  return {
    findingId: findingId(input.ruleId, input.groupIdentity),
    ruleId: input.ruleId,
    ruleVersion: STANDARD_RULE_VERSION,
    severity: input.severity,
    title: input.title,
    observation: input.observation,
    evidenceEventIds,
    observed: input.observed,
    ...(input.threshold === undefined ? {} : { threshold: input.threshold }),
    impact: { status: 'not_estimated', reasonCode: input.impactReason },
    confidence: input.confidence,
    recommendation: input.recommendation,
    ...(input.guardrail === undefined ? {} : { guardrail: input.guardrail }),
    limitations: [],
    autoApplied: false,
  };
}

class StateBudget {
  readonly #limits: StandardRuleResourceLimits;
  readonly #evidenceKeys = new Set<string>();
  #groups = 0;

  constructor(limits: StandardRuleResourceLimits) {
    this.#limits = limits;
  }

  claimGroup(): void {
    if (this.#groups >= this.#limits.maxStateGroups) {
      throw new StandardRuleError(
        STANDARD_RULE_ERROR_CODES.resourceLimit,
        'resource',
        'Standard-rule state-group limit exceeded.',
      );
    }
    this.#groups += 1;
  }

  claimEvidence(ruleId: StandardRuleId, item: EventReference): void {
    const key = exactKey([ruleId, item.traceId, item.eventId]);
    if (this.#evidenceKeys.has(key)) {
      return;
    }
    if (this.#evidenceKeys.size >= this.#limits.maxEvidenceReferences) {
      throw new StandardRuleError(
        STANDARD_RULE_ERROR_CODES.resourceLimit,
        'resource',
        'Standard-rule evidence-reference limit exceeded.',
      );
    }
    this.#evidenceKeys.add(key);
  }
}

function appendEvidence(
  target: EventReference[],
  item: EventReference,
  maximum: number,
  budget: StateBudget,
  ruleId: StandardRuleId,
): void {
  if (target.some((candidate) => candidate.eventId === item.eventId) || target.length >= maximum) {
    return;
  }
  budget.claimEvidence(ruleId, item);
  target.push(item);
}

function compareFindings(left: Finding, right: Finding): number {
  return (
    SEVERITY_ORDER[left.severity] - SEVERITY_ORDER[right.severity] ||
    compareText(left.ruleId, right.ruleId) ||
    compareText(left.findingId, right.findingId)
  );
}

export class StandardRuleSet implements AnalyzerRuleSet {
  readonly ruleSetVersion = STANDARD_RULE_SET_VERSION;
  readonly ruleIds: readonly string[];
  readonly #enabled: ReadonlySet<string>;
  readonly #thresholds: StandardRuleThresholds;
  readonly #evidencePerFinding: number;
  readonly #budget: StateBudget;
  readonly #completions = new Map<string, CompletionState>();
  readonly #declaredWork = new Set<string>();
  #unpricedRequests = 0n;
  readonly #unpricedEvidence: EventReference[] = [];
  readonly #contexts = new Map<string, ContextState>();
  readonly #polling = new Map<string, PollingExecutionState>();
  readonly #retries = new Map<string, RetryState>();
  readonly #fallbacks = new Map<string, FallbackState>();
  readonly #acceptedWork = new Set<string>();
  #failure: Error | undefined;
  #finalized: RuleEvaluationResult | undefined;

  constructor(configuration: AnalyzerConfiguration, options: StandardRuleSetOptions = {}) {
    this.#enabled = new Set(configuration.enabledRuleIds);
    this.ruleIds = Object.freeze(STANDARD_RULE_IDS.filter((ruleId) => this.#enabled.has(ruleId)));
    this.#thresholds = resolveStandardRuleThresholds(configuration);
    this.#evidencePerFinding = Number(configuration.limits.maxEvidenceEventIdsPerFinding);
    this.#budget = new StateBudget(resolveStandardRuleResourceLimits(options.resourceLimits));
    if (this.ruleIds.length === 0) {
      throw new StandardRuleError(
        STANDARD_RULE_ERROR_CODES.configurationInvalid,
        'configuration',
        'Standard rule set requires at least one enabled standard rule.',
      );
    }
  }

  consume(redacted: RedactionSuccess): void {
    if (this.#finalized !== undefined) {
      throw new StandardRuleError(
        STANDARD_RULE_ERROR_CODES.finalized,
        'state',
        'Standard rule set is already finalized.',
      );
    }
    if (this.#failure !== undefined) {
      throw this.#failure;
    }
    try {
      this.#consume(redacted);
    } catch (error) {
      const failure =
        error instanceof Error
          ? error
          : new StandardRuleError(
              STANDARD_RULE_ERROR_CODES.resourceLimit,
              'resource',
              'Standard rule evaluation failed.',
            );
      this.#failure = failure;
      throw failure;
    }
  }

  #consume(redacted: RedactionSuccess): void {
    const event = redacted.event;
    if (this.#enabled.has('observability.missing_outcome')) {
      this.#consumeMissingOutcome(event);
    }
    if (this.#enabled.has('observability.unpriced_usage')) {
      this.#consumeUnpricedUsage(event);
    }
    if (this.#enabled.has('context.tool_schema_dominance')) {
      this.#consumeToolSchemaContext(event);
    }
    if (this.#enabled.has('workflow.model_mediated_polling')) {
      this.#consumePolling(event);
    }
    if (this.#enabled.has('reliability.retry_loop')) {
      this.#consumeRetry(event);
    }
    if (this.#enabled.has('reliability.fallback_thrashing')) {
      this.#consumeFallback(event);
    }
  }

  finish(context: RuleEvaluationContext): RuleEvaluationResult {
    if (this.#finalized !== undefined) {
      return this.#finalized;
    }
    if (this.#failure !== undefined) {
      throw this.#failure;
    }
    try {
      return this.#finish(context);
    } catch (error) {
      const failure =
        error instanceof Error
          ? error
          : new StandardRuleError(
              STANDARD_RULE_ERROR_CODES.resourceLimit,
              'resource',
              'Standard rule finalization failed.',
            );
      this.#failure = failure;
      throw failure;
    }
  }

  #finish(context: RuleEvaluationContext): RuleEvaluationResult {
    if (context.maxEvidenceEventIdsPerFinding !== this.#evidencePerFinding) {
      throw new StandardRuleError(
        STANDARD_RULE_ERROR_CODES.configurationInvalid,
        'configuration',
        'Analyzer and standard-rule evidence limits do not match.',
      );
    }
    const findings: Finding[] = [];
    const push = (finding: Finding): void => {
      if (findings.length >= context.maxFindings) {
        throw new StandardRuleError(
          STANDARD_RULE_ERROR_CODES.resourceLimit,
          'resource',
          'Standard-rule finding limit exceeded.',
        );
      }
      findings.push(finding);
    };

    this.#finishMissingOutcomes(push);
    this.#finishUnpricedUsage(push);
    if (context.orderingReliable) {
      this.#finishToolSchemaDominance(push);
      this.#finishPolling(push);
      this.#finishFallbackThrashing(push);
    }
    this.#finishRetryLoops(push);
    findings.sort(compareFindings);
    this.#finalized = Object.freeze({ findings: Object.freeze(findings), limitations: [] });
    return this.#finalized;
  }

  #newGroup<T>(map: Map<string, T>, key: string, create: () => T): T {
    const existing = map.get(key);
    if (existing !== undefined) {
      return existing;
    }
    this.#budget.claimGroup();
    const created = create();
    map.set(key, created);
    return created;
  }

  #addBoundedValue(target: Set<string>, value: string): void {
    if (target.has(value)) {
      return;
    }
    this.#budget.claimGroup();
    target.add(value);
  }

  #consumeMissingOutcome(event: TraceEvent): void {
    const key = workKey(event);
    if (key === undefined) {
      return;
    }
    if (event.eventType === 'result.accepted' || event.eventType === 'outcome.recorded') {
      this.#addBoundedValue(this.#declaredWork, key);
      return;
    }
    const isCompletion =
      event.eventType === 'task.completed' ||
      (event.schemaVersion === 'lens.trace.v0.1' && event.eventType === 'execution.completed');
    if (!isCompletion) {
      return;
    }
    const item = reference(event);
    const state = this.#newGroup(this.#completions, key, () => {
      this.#budget.claimEvidence('observability.missing_outcome', item);
      return { workKey: key, reference: item };
    });
    if (compareReferences(item, state.reference) < 0) {
      this.#budget.claimEvidence('observability.missing_outcome', item);
      state.reference = item;
    }
  }

  #consumeUnpricedUsage(event: TraceEvent): void {
    if (
      (event.eventType !== 'request.completed' && event.eventType !== 'request.failed') ||
      event.payload.estimatedCostMicros !== undefined
    ) {
      return;
    }
    if (this.#unpricedRequests === 0n) {
      this.#budget.claimGroup();
    }
    this.#unpricedRequests += 1n;
    appendEvidence(
      this.#unpricedEvidence,
      reference(event),
      this.#evidencePerFinding,
      this.#budget,
      'observability.unpriced_usage',
    );
  }

  #consumeToolSchemaContext(event: TraceEvent): void {
    if (event.eventType !== 'tool.catalog_loaded' && event.eventType !== 'context.measured') {
      return;
    }
    const key = executionKey(event);
    if (key === undefined) {
      return;
    }
    const state = this.#newGroup(this.#contexts, key, (): ContextState => ({}));
    const item = reference(event);
    if (event.eventType === 'tool.catalog_loaded') {
      this.#budget.claimEvidence('context.tool_schema_dominance', item);
      state.latestCatalog = item;
      return;
    }
    if (state.candidate === undefined) {
      this.#budget.claimEvidence('context.tool_schema_dominance', item);
      state.candidate = {
        reference: item,
        ...(state.latestCatalog === undefined ? {} : { catalogReference: state.latestCatalog }),
        totalUnits: event.payload.totalUnits,
        toolSchemaUnits: event.payload.toolSchemaUnits,
      };
    }
  }

  #pollingExecution(event: TraceEvent): PollingExecutionState | undefined {
    const key = executionKey(event);
    if (key === undefined) {
      return undefined;
    }
    return this.#newGroup(this.#polling, key, () => ({
      requestEpoch: 0n,
      operations: new Map(),
    }));
  }

  #consumePolling(event: TraceEvent): void {
    if (event.eventType === 'request.completed' || event.eventType === 'request.failed') {
      const execution = this.#pollingExecution(event);
      if (execution !== undefined) {
        execution.requestEpoch += 1n;
        execution.lastRequest = reference(event);
      }
      return;
    }
    if (event.eventType !== 'tool.call_completed') {
      return;
    }
    const execution = this.#pollingExecution(event);
    if (execution === undefined) {
      return;
    }
    const operationKey = exactKey([event.payload.toolId, event.payload.operation]);
    const item = reference(event);
    const operation = this.#newGroup(execution.operations, operationKey, () => {
      const initial: EventReference[] = [];
      appendEvidence(
        initial,
        item,
        this.#evidencePerFinding,
        this.#budget,
        'workflow.model_mediated_polling',
      );
      return {
        lastRequestEpoch: execution.requestEpoch,
        currentCount: 1n,
        currentEvidence: initial,
        bestCount: 1n,
        bestEvidence: [...initial],
      };
    });
    if (operation.bestCount === 1n && operation.currentEvidence[0]?.eventId === item.eventId) {
      return;
    }

    if (
      execution.lastRequest !== undefined &&
      execution.requestEpoch > operation.lastRequestEpoch
    ) {
      operation.currentCount += 1n;
      appendEvidence(
        operation.currentEvidence,
        execution.lastRequest,
        this.#evidencePerFinding,
        this.#budget,
        'workflow.model_mediated_polling',
      );
      appendEvidence(
        operation.currentEvidence,
        item,
        this.#evidencePerFinding,
        this.#budget,
        'workflow.model_mediated_polling',
      );
    } else {
      operation.currentCount = 1n;
      operation.currentEvidence = [];
      appendEvidence(
        operation.currentEvidence,
        item,
        this.#evidencePerFinding,
        this.#budget,
        'workflow.model_mediated_polling',
      );
    }
    operation.lastRequestEpoch = execution.requestEpoch;
    if (operation.currentCount > operation.bestCount) {
      operation.bestCount = operation.currentCount;
      operation.bestEvidence = [...operation.currentEvidence];
    }
  }

  #consumeRetry(event: TraceEvent): void {
    if (event.eventType !== 'retry.started' || event.executionId === null) {
      return;
    }
    const key = exactKey([
      'retry',
      event.traceId,
      event.executionId,
      event.payload.causeCode,
      event.payload.strategyId,
    ]);
    const state = this.#newGroup(this.#retries, key, () => ({
      groupKey: key,
      count: 0n,
      evidence: [],
    }));
    state.count += 1n;
    appendEvidence(
      state.evidence,
      reference(event),
      this.#evidencePerFinding,
      this.#budget,
      'reliability.retry_loop',
    );
  }

  #consumeFallback(event: TraceEvent): void {
    const key = workKey(event);
    if (key === undefined) {
      return;
    }
    if (event.eventType === 'result.accepted') {
      this.#addBoundedValue(this.#acceptedWork, key);
      return;
    }
    if (event.eventType !== 'fallback.started' && event.eventType !== 'fallback.completed') {
      return;
    }
    const state = this.#newGroup(
      this.#fallbacks,
      key,
      (): FallbackState => ({
        workKey: key,
        starts: 0n,
        returnedToFailedRoute: false,
        failedRoutes: new Set<string>(),
        evidence: [],
      }),
    );
    if (event.eventType === 'fallback.started') {
      state.starts += 1n;
      if (state.failedRoutes.has(event.payload.toRouteEventId)) {
        state.returnedToFailedRoute = true;
      }
    } else if (event.payload.status === 'failed') {
      this.#addBoundedValue(state.failedRoutes, event.payload.toRouteEventId);
    }
    appendEvidence(
      state.evidence,
      reference(event),
      this.#evidencePerFinding,
      this.#budget,
      'reliability.fallback_thrashing',
    );
  }

  #finishMissingOutcomes(push: (finding: Finding) => void): void {
    if (!this.#enabled.has('observability.missing_outcome')) {
      return;
    }
    for (const state of [...this.#completions.values()].sort((left, right) =>
      compareText(left.workKey, right.workKey),
    )) {
      if (this.#declaredWork.has(state.workKey)) {
        continue;
      }
      push(
        createFinding({
          ruleId: 'observability.missing_outcome',
          groupIdentity: state.workKey,
          severity: 'info',
          title: 'Completed work has no recorded outcome',
          observation:
            'A completed work item has neither an accepted result nor a recorded business outcome.',
          evidence: [state.reference],
          observed: { kind: 'count', value: 0n },
          threshold: { kind: 'count', value: 1n },
          confidence: 'medium',
          recommendation:
            'Add an acceptance or outcome hook so useful completion can be distinguished from activity.',
          guardrail: 'Do not infer success from completion alone.',
          impactReason: 'outcome.value_not_observed',
        }),
      );
    }
  }

  #finishUnpricedUsage(push: (finding: Finding) => void): void {
    if (!this.#enabled.has('observability.unpriced_usage') || this.#unpricedRequests === 0n) {
      return;
    }
    push(
      createFinding({
        ruleId: 'observability.unpriced_usage',
        groupIdentity: 'unpriced_requests',
        severity: 'medium',
        title: 'Request usage is missing price evidence',
        observation: `${this.#unpricedRequests} terminal request event(s) do not contain a complete recorded cost triplet.`,
        evidence: this.#unpricedEvidence,
        observed: { kind: 'count', value: this.#unpricedRequests },
        threshold: { kind: 'count', value: 1n },
        confidence: 'high',
        recommendation:
          'Record estimated cost micros, ISO currency, and pricing version together for every terminal request.',
        guardrail: 'Never replace missing prices with zero.',
        impactReason: 'pricing.incomplete',
      }),
    );
  }

  #finishToolSchemaDominance(push: (finding: Finding) => void): void {
    if (!this.#enabled.has('context.tool_schema_dominance')) {
      return;
    }
    for (const [key, state] of [...this.#contexts.entries()].sort(([left], [right]) =>
      compareText(left, right),
    )) {
      const candidate = state.candidate;
      if (candidate?.catalogReference === undefined || candidate.totalUnits <= 0n) {
        continue;
      }
      const shareMeetsThreshold =
        candidate.toolSchemaUnits * this.#thresholds.toolSchemaMinimumShare.denominator >=
        candidate.totalUnits * this.#thresholds.toolSchemaMinimumShare.numerator;
      if (
        candidate.toolSchemaUnits < this.#thresholds.toolSchemaMinimumUnits ||
        !shareMeetsThreshold
      ) {
        continue;
      }
      push(
        createFinding({
          ruleId: 'context.tool_schema_dominance',
          groupIdentity: key,
          severity: 'low',
          title: 'Tool schemas dominate measured context',
          observation: `${candidate.toolSchemaUnits} of ${candidate.totalUnits} measured context units are tool schemas.`,
          evidence: [candidate.catalogReference, candidate.reference],
          observed: {
            kind: 'ratio',
            numerator: candidate.toolSchemaUnits,
            denominator: candidate.totalUnits,
          },
          threshold: {
            kind: 'ratio',
            numerator: this.#thresholds.toolSchemaMinimumShare.numerator,
            denominator: this.#thresholds.toolSchemaMinimumShare.denominator,
          },
          confidence: 'high',
          recommendation:
            'Consider narrower or on-demand tool loading while preserving required tool availability.',
          guardrail: 'Tool availability and tool-selection quality must not regress.',
          impactReason: 'counterfactual.not_measured',
        }),
      );
    }
  }

  #finishPolling(push: (finding: Finding) => void): void {
    if (!this.#enabled.has('workflow.model_mediated_polling')) {
      return;
    }
    for (const [execution, state] of [...this.#polling.entries()].sort(([left], [right]) =>
      compareText(left, right),
    )) {
      for (const [operation, candidate] of [...state.operations.entries()].sort(([left], [right]) =>
        compareText(left, right),
      )) {
        if (candidate.bestCount < this.#thresholds.pollingMinimumCalls) {
          continue;
        }
        push(
          createFinding({
            ruleId: 'workflow.model_mediated_polling',
            groupIdentity: exactKey([execution, operation]),
            severity: 'medium',
            title: 'Repeated polling is mediated by model requests',
            observation: `${candidate.bestCount} consecutive calls to the same tool operation had model requests between polls.`,
            evidence: candidate.bestEvidence,
            observed: { kind: 'count', value: candidate.bestCount },
            threshold: { kind: 'count', value: this.#thresholds.pollingMinimumCalls },
            confidence: 'high',
            recommendation:
              'Move deterministic status polling into code and return only meaningful state changes or the final result.',
            guardrail: 'Preserve cancellation, timeout, and error semantics.',
            impactReason: 'counterfactual.not_measured',
          }),
        );
      }
    }
  }

  #finishRetryLoops(push: (finding: Finding) => void): void {
    if (!this.#enabled.has('reliability.retry_loop')) {
      return;
    }
    for (const state of [...this.#retries.values()].sort((left, right) =>
      compareText(left.groupKey, right.groupKey),
    )) {
      if (state.count < this.#thresholds.retryMinimumCount) {
        continue;
      }
      push(
        createFinding({
          ruleId: 'reliability.retry_loop',
          groupIdentity: state.groupKey,
          severity: 'high',
          title: 'Retry loop repeats the same strategy',
          observation: `${state.count} retries share the same cause and strategy within one execution.`,
          evidence: state.evidence,
          observed: { kind: 'count', value: state.count },
          threshold: { kind: 'count', value: this.#thresholds.retryMinimumCount },
          confidence: 'high',
          recommendation:
            'Cap identical retries, change the recovery strategy, or escalate after the configured threshold.',
          guardrail: 'Preserve retry behavior required for transient failures.',
          impactReason: 'counterfactual.not_measured',
        }),
      );
    }
  }

  #finishFallbackThrashing(push: (finding: Finding) => void): void {
    if (!this.#enabled.has('reliability.fallback_thrashing')) {
      return;
    }
    for (const state of [...this.#fallbacks.values()].sort((left, right) =>
      compareText(left.workKey, right.workKey),
    )) {
      const lacksAcceptedResult = !this.#acceptedWork.has(state.workKey);
      if (
        !state.returnedToFailedRoute &&
        (state.starts < this.#thresholds.fallbackMinimumCount || !lacksAcceptedResult)
      ) {
        continue;
      }
      push(
        createFinding({
          ruleId: 'reliability.fallback_thrashing',
          groupIdentity: state.workKey,
          severity: 'high',
          title: 'Fallback chain is not converging',
          observation: state.returnedToFailedRoute
            ? 'A fallback returned to a route that had already failed.'
            : `${state.starts} fallback attempts completed without a recorded accepted result.`,
          evidence: state.evidence,
          observed: { kind: 'count', value: state.starts },
          threshold: { kind: 'count', value: this.#thresholds.fallbackMinimumCount },
          confidence: state.returnedToFailedRoute ? 'high' : 'medium',
          recommendation:
            'Use a bounded fallback chain with health gates, explicit stop conditions, and human escalation.',
          guardrail: 'Do not remove the last safe route or human escalation path.',
          impactReason: 'counterfactual.not_measured',
        }),
      );
    }
  }
}

export function createStandardRuleSet(
  configuration: AnalyzerConfiguration,
  options: StandardRuleSetOptions = {},
): StandardRuleSet {
  return new StandardRuleSet(configuration, options);
}
