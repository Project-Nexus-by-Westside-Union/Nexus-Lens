import type { ZodError } from 'zod';

import {
  parseExactDecimal,
  parseNonNegativeInteger,
  serializeExactDecimal,
  serializeNonNegativeInteger,
  type ExactDecimal,
} from './exact.js';
import {
  TraceEventJsonSchema,
  type ContextMeasuredPayloadJson,
  type ExecutionCompletedPayloadJson,
  type ExecutionFailedPayloadJson,
  type FallbackCompletedPayloadJson,
  type FallbackStartedPayloadJson,
  type OutcomeRecordedPayloadJson,
  type RequestCompletedPayloadJson,
  type RequestFailedPayloadJson,
  type ResultCorrectedPayloadJson,
  type ResultAcceptedPayloadJson,
  type RetryStartedPayloadJson,
  type RouteSelectedPayloadJson,
  type SessionStartedPayloadJson,
  type TaskCompletedPayloadJson,
  type TaskFailedPayloadJson,
  type ToolCatalogLoadedPayloadJson,
  type ToolCallCompletedPayloadJson,
  type TraceEventJson,
} from './schemas.js';

type CommonEventV01 = Omit<
  Extract<TraceEventJson, { readonly schemaVersion: 'lens.trace.v0.1' }>,
  'eventType' | 'payload' | 'sequence'
> & {
  readonly sequence: bigint;
};

type CommonEventV02 = Omit<
  Extract<TraceEventJson, { readonly schemaVersion: 'lens.trace.v0.2' }>,
  'eventType' | 'payload' | 'sequence'
> & {
  readonly sequence: bigint;
};

type CommonEvent = CommonEventV01 | CommonEventV02;

export type SessionStartedEvent = CommonEvent & {
  readonly eventType: 'session.started';
  readonly payload: SessionStartedPayloadJson;
};

export type RequestCompletedEvent = CommonEvent & {
  readonly eventType: 'request.completed';
  readonly payload: Omit<
    RequestCompletedPayloadJson,
    | 'inputUnits'
    | 'outputUnits'
    | 'cachedInputUnits'
    | 'reasoningUnits'
    | 'durationMs'
    | 'estimatedCostMicros'
  > & {
    readonly inputUnits: bigint;
    readonly outputUnits: bigint;
    readonly cachedInputUnits: bigint;
    readonly reasoningUnits: bigint;
    readonly durationMs: bigint;
    readonly estimatedCostMicros?: bigint;
  };
};

export type ToolCallCompletedEvent = CommonEvent & {
  readonly eventType: 'tool.call_completed';
  readonly payload: Omit<
    ToolCallCompletedPayloadJson,
    'durationMs' | 'requestBytes' | 'responseBytes' | 'resultRows'
  > & {
    readonly durationMs: bigint;
    readonly requestBytes: bigint;
    readonly responseBytes: bigint;
    readonly resultRows?: bigint;
  };
};

export type ExecutionCompletedEvent = CommonEvent & {
  readonly eventType: 'execution.completed';
  readonly payload: Omit<ExecutionCompletedPayloadJson, 'durationMs'> & {
    readonly durationMs: bigint;
  };
};

export type ResultAcceptedEvent = CommonEvent & {
  readonly eventType: 'result.accepted';
  readonly payload: ResultAcceptedPayloadJson;
};

export type OutcomeRecordedEvent = CommonEvent & {
  readonly eventType: 'outcome.recorded';
  readonly payload: Omit<OutcomeRecordedPayloadJson, 'value' | 'qualityScore'> & {
    readonly value: ExactDecimal;
    readonly qualityScore: ExactDecimal;
  };
};

export type TaskCompletedEvent = CommonEventV02 & {
  readonly eventType: 'task.completed';
  readonly payload: Omit<TaskCompletedPayloadJson, 'durationMs'> & {
    readonly durationMs: bigint;
  };
};

export type TaskFailedEvent = CommonEventV02 & {
  readonly eventType: 'task.failed';
  readonly payload: Omit<TaskFailedPayloadJson, 'durationMs'> & {
    readonly durationMs: bigint;
  };
};

export type RequestFailedEvent = CommonEventV02 & {
  readonly eventType: 'request.failed';
  readonly payload: Omit<RequestFailedPayloadJson, 'durationMs' | 'estimatedCostMicros'> & {
    readonly durationMs: bigint;
    readonly estimatedCostMicros?: bigint;
  };
};

export type ExecutionFailedEvent = CommonEventV02 & {
  readonly eventType: 'execution.failed';
  readonly payload: Omit<ExecutionFailedPayloadJson, 'durationMs'> & {
    readonly durationMs: bigint;
  };
};

export type ContextMeasuredEvent = CommonEventV02 & {
  readonly eventType: 'context.measured';
  readonly payload: Omit<
    ContextMeasuredPayloadJson,
    'totalUnits' | 'systemUnits' | 'historyUnits' | 'toolSchemaUnits' | 'toolResultUnits'
  > & {
    readonly totalUnits: bigint;
    readonly systemUnits: bigint;
    readonly historyUnits: bigint;
    readonly toolSchemaUnits: bigint;
    readonly toolResultUnits: bigint;
  };
};

export type ToolCatalogLoadedEvent = CommonEventV02 & {
  readonly eventType: 'tool.catalog_loaded';
  readonly payload: Omit<ToolCatalogLoadedPayloadJson, 'toolCount' | 'schemaUnits'> & {
    readonly toolCount: bigint;
    readonly schemaUnits: bigint;
  };
};

export type RetryStartedEvent = CommonEventV02 & {
  readonly eventType: 'retry.started';
  readonly payload: Omit<RetryStartedPayloadJson, 'retryNumber'> & {
    readonly retryNumber: bigint;
  };
};

export type RouteSelectedEvent = CommonEventV02 & {
  readonly eventType: 'route.selected';
  readonly payload: RouteSelectedPayloadJson;
};

export type FallbackStartedEvent = CommonEventV02 & {
  readonly eventType: 'fallback.started';
  readonly payload: Omit<FallbackStartedPayloadJson, 'fallbackNumber'> & {
    readonly fallbackNumber: bigint;
  };
};

export type FallbackCompletedEvent = CommonEventV02 & {
  readonly eventType: 'fallback.completed';
  readonly payload: Omit<FallbackCompletedPayloadJson, 'fallbackNumber'> & {
    readonly fallbackNumber: bigint;
  };
};

export type ResultCorrectedEvent = CommonEventV02 & {
  readonly eventType: 'result.corrected';
  readonly payload: Omit<ResultCorrectedPayloadJson, 'correctionDurationMs'> & {
    readonly correctionDurationMs: bigint;
  };
};

export type TraceEvent =
  | SessionStartedEvent
  | RequestCompletedEvent
  | ToolCallCompletedEvent
  | ExecutionCompletedEvent
  | ResultAcceptedEvent
  | OutcomeRecordedEvent
  | TaskCompletedEvent
  | TaskFailedEvent
  | RequestFailedEvent
  | ExecutionFailedEvent
  | ContextMeasuredEvent
  | ToolCatalogLoadedEvent
  | RetryStartedEvent
  | RouteSelectedEvent
  | FallbackStartedEvent
  | FallbackCompletedEvent
  | ResultCorrectedEvent;

export type SafeParseTraceEventResult =
  | { readonly success: true; readonly data: TraceEvent }
  | { readonly success: false; readonly error: ZodError<TraceEventJson> };

function commonFields(event: TraceEventJson): CommonEvent {
  const { eventType: _eventType, payload: _payload, sequence, ...rest } = event;
  return { ...rest, sequence: parseNonNegativeInteger(sequence) };
}

function parseValidatedTraceEvent(event: TraceEventJson): TraceEvent {
  const common = commonFields(event);

  switch (event.eventType) {
    case 'session.started':
      return { ...common, eventType: event.eventType, payload: event.payload };
    case 'request.completed': {
      const { estimatedCostMicros, ...payload } = event.payload;
      return {
        ...common,
        eventType: event.eventType,
        payload: {
          ...payload,
          inputUnits: parseNonNegativeInteger(payload.inputUnits),
          outputUnits: parseNonNegativeInteger(payload.outputUnits),
          cachedInputUnits: parseNonNegativeInteger(payload.cachedInputUnits),
          reasoningUnits: parseNonNegativeInteger(payload.reasoningUnits),
          durationMs: parseNonNegativeInteger(payload.durationMs),
          ...(estimatedCostMicros === undefined
            ? {}
            : { estimatedCostMicros: parseNonNegativeInteger(estimatedCostMicros) }),
        },
      };
    }
    case 'tool.call_completed': {
      const { resultRows, ...payload } = event.payload;
      return {
        ...common,
        eventType: event.eventType,
        payload: {
          ...payload,
          durationMs: parseNonNegativeInteger(payload.durationMs),
          requestBytes: parseNonNegativeInteger(payload.requestBytes),
          responseBytes: parseNonNegativeInteger(payload.responseBytes),
          ...(resultRows === undefined ? {} : { resultRows: parseNonNegativeInteger(resultRows) }),
        },
      };
    }
    case 'execution.completed':
      return {
        ...common,
        eventType: event.eventType,
        payload: {
          ...event.payload,
          durationMs: parseNonNegativeInteger(event.payload.durationMs),
        },
      };
    case 'result.accepted':
      return { ...common, eventType: event.eventType, payload: event.payload };
    case 'outcome.recorded':
      return {
        ...common,
        eventType: event.eventType,
        payload: {
          ...event.payload,
          value: parseExactDecimal(event.payload.value),
          qualityScore: parseExactDecimal(event.payload.qualityScore),
        },
      };
    case 'task.completed':
      return {
        ...common,
        schemaVersion: event.schemaVersion,
        eventType: event.eventType,
        payload: {
          ...event.payload,
          durationMs: parseNonNegativeInteger(event.payload.durationMs),
        },
      };
    case 'task.failed':
      return {
        ...common,
        schemaVersion: event.schemaVersion,
        eventType: event.eventType,
        payload: {
          ...event.payload,
          durationMs: parseNonNegativeInteger(event.payload.durationMs),
        },
      };
    case 'request.failed': {
      const { estimatedCostMicros, ...payload } = event.payload;
      return {
        ...common,
        schemaVersion: event.schemaVersion,
        eventType: event.eventType,
        payload: {
          ...payload,
          durationMs: parseNonNegativeInteger(payload.durationMs),
          ...(estimatedCostMicros === undefined
            ? {}
            : { estimatedCostMicros: parseNonNegativeInteger(estimatedCostMicros) }),
        },
      };
    }
    case 'execution.failed':
      return {
        ...common,
        schemaVersion: event.schemaVersion,
        eventType: event.eventType,
        payload: {
          ...event.payload,
          durationMs: parseNonNegativeInteger(event.payload.durationMs),
        },
      };
    case 'context.measured':
      return {
        ...common,
        schemaVersion: event.schemaVersion,
        eventType: event.eventType,
        payload: {
          ...event.payload,
          totalUnits: parseNonNegativeInteger(event.payload.totalUnits),
          systemUnits: parseNonNegativeInteger(event.payload.systemUnits),
          historyUnits: parseNonNegativeInteger(event.payload.historyUnits),
          toolSchemaUnits: parseNonNegativeInteger(event.payload.toolSchemaUnits),
          toolResultUnits: parseNonNegativeInteger(event.payload.toolResultUnits),
        },
      };
    case 'tool.catalog_loaded':
      return {
        ...common,
        schemaVersion: event.schemaVersion,
        eventType: event.eventType,
        payload: {
          ...event.payload,
          toolCount: parseNonNegativeInteger(event.payload.toolCount),
          schemaUnits: parseNonNegativeInteger(event.payload.schemaUnits),
        },
      };
    case 'retry.started':
      return {
        ...common,
        schemaVersion: event.schemaVersion,
        eventType: event.eventType,
        payload: {
          ...event.payload,
          retryNumber: parseNonNegativeInteger(event.payload.retryNumber),
        },
      };
    case 'route.selected':
      return {
        ...common,
        schemaVersion: event.schemaVersion,
        eventType: event.eventType,
        payload: event.payload,
      };
    case 'fallback.started':
      return {
        ...common,
        schemaVersion: event.schemaVersion,
        eventType: event.eventType,
        payload: {
          ...event.payload,
          fallbackNumber: parseNonNegativeInteger(event.payload.fallbackNumber),
        },
      };
    case 'fallback.completed':
      return {
        ...common,
        schemaVersion: event.schemaVersion,
        eventType: event.eventType,
        payload: {
          ...event.payload,
          fallbackNumber: parseNonNegativeInteger(event.payload.fallbackNumber),
        },
      };
    case 'result.corrected':
      return {
        ...common,
        schemaVersion: event.schemaVersion,
        eventType: event.eventType,
        payload: {
          ...event.payload,
          correctionDurationMs: parseNonNegativeInteger(event.payload.correctionDurationMs),
        },
      };
  }
}

export function parseTraceEvent(input: unknown): TraceEvent {
  return parseValidatedTraceEvent(TraceEventJsonSchema.parse(input));
}

export function safeParseTraceEvent(input: unknown): SafeParseTraceEventResult {
  const parsed = TraceEventJsonSchema.safeParse(input);
  if (!parsed.success) {
    return parsed;
  }
  return { success: true, data: parseValidatedTraceEvent(parsed.data) };
}

export function parseTraceEventJsonText(json: string): TraceEvent {
  return parseTraceEvent(JSON.parse(json) as unknown);
}

export function serializeTraceEvent(event: TraceEvent): TraceEventJson {
  const sequence = serializeNonNegativeInteger(event.sequence);
  let serialized: unknown;

  switch (event.eventType) {
    case 'session.started':
      serialized = { ...event, sequence, payload: event.payload };
      break;
    case 'request.completed': {
      const { estimatedCostMicros, ...payload } = event.payload;
      serialized = {
        ...event,
        sequence,
        payload: {
          ...payload,
          inputUnits: serializeNonNegativeInteger(payload.inputUnits),
          outputUnits: serializeNonNegativeInteger(payload.outputUnits),
          cachedInputUnits: serializeNonNegativeInteger(payload.cachedInputUnits),
          reasoningUnits: serializeNonNegativeInteger(payload.reasoningUnits),
          durationMs: serializeNonNegativeInteger(payload.durationMs),
          ...(estimatedCostMicros === undefined
            ? {}
            : { estimatedCostMicros: serializeNonNegativeInteger(estimatedCostMicros) }),
        },
      };
      break;
    }
    case 'tool.call_completed': {
      const { resultRows, ...payload } = event.payload;
      serialized = {
        ...event,
        sequence,
        payload: {
          ...payload,
          durationMs: serializeNonNegativeInteger(payload.durationMs),
          requestBytes: serializeNonNegativeInteger(payload.requestBytes),
          responseBytes: serializeNonNegativeInteger(payload.responseBytes),
          ...(resultRows === undefined
            ? {}
            : { resultRows: serializeNonNegativeInteger(resultRows) }),
        },
      };
      break;
    }
    case 'execution.completed':
      serialized = {
        ...event,
        sequence,
        payload: {
          ...event.payload,
          durationMs: serializeNonNegativeInteger(event.payload.durationMs),
        },
      };
      break;
    case 'result.accepted':
      serialized = { ...event, sequence, payload: event.payload };
      break;
    case 'outcome.recorded':
      serialized = {
        ...event,
        sequence,
        payload: {
          ...event.payload,
          value: serializeExactDecimal(event.payload.value),
          qualityScore: serializeExactDecimal(event.payload.qualityScore),
        },
      };
      break;
    case 'task.completed':
    case 'task.failed':
    case 'execution.failed':
      serialized = {
        ...event,
        sequence,
        payload: {
          ...event.payload,
          durationMs: serializeNonNegativeInteger(event.payload.durationMs),
        },
      };
      break;
    case 'request.failed': {
      const { estimatedCostMicros, ...payload } = event.payload;
      serialized = {
        ...event,
        sequence,
        payload: {
          ...payload,
          durationMs: serializeNonNegativeInteger(payload.durationMs),
          ...(estimatedCostMicros === undefined
            ? {}
            : { estimatedCostMicros: serializeNonNegativeInteger(estimatedCostMicros) }),
        },
      };
      break;
    }
    case 'context.measured':
      serialized = {
        ...event,
        sequence,
        payload: {
          ...event.payload,
          totalUnits: serializeNonNegativeInteger(event.payload.totalUnits),
          systemUnits: serializeNonNegativeInteger(event.payload.systemUnits),
          historyUnits: serializeNonNegativeInteger(event.payload.historyUnits),
          toolSchemaUnits: serializeNonNegativeInteger(event.payload.toolSchemaUnits),
          toolResultUnits: serializeNonNegativeInteger(event.payload.toolResultUnits),
        },
      };
      break;
    case 'tool.catalog_loaded':
      serialized = {
        ...event,
        sequence,
        payload: {
          ...event.payload,
          toolCount: serializeNonNegativeInteger(event.payload.toolCount),
          schemaUnits: serializeNonNegativeInteger(event.payload.schemaUnits),
        },
      };
      break;
    case 'retry.started':
      serialized = {
        ...event,
        sequence,
        payload: {
          ...event.payload,
          retryNumber: serializeNonNegativeInteger(event.payload.retryNumber),
        },
      };
      break;
    case 'route.selected':
      serialized = { ...event, sequence, payload: event.payload };
      break;
    case 'fallback.started':
    case 'fallback.completed':
      serialized = {
        ...event,
        sequence,
        payload: {
          ...event.payload,
          fallbackNumber: serializeNonNegativeInteger(event.payload.fallbackNumber),
        },
      };
      break;
    case 'result.corrected':
      serialized = {
        ...event,
        sequence,
        payload: {
          ...event.payload,
          correctionDurationMs: serializeNonNegativeInteger(event.payload.correctionDurationMs),
        },
      };
      break;
  }

  return TraceEventJsonSchema.parse(serialized);
}

export function serializeTraceEventJsonText(event: TraceEvent): string {
  return JSON.stringify(serializeTraceEvent(event));
}
