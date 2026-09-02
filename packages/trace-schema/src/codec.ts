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
  type ExecutionCompletedPayloadJson,
  type OutcomeRecordedPayloadJson,
  type RequestCompletedPayloadJson,
  type ResultAcceptedPayloadJson,
  type SessionStartedPayloadJson,
  type ToolCallCompletedPayloadJson,
  type TraceEventJson,
} from './schemas.js';

type CommonEvent = Omit<
  Extract<TraceEventJson, { eventType: 'session.started' }>,
  'eventType' | 'payload' | 'sequence'
> & {
  readonly sequence: bigint;
};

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

export type TraceEvent =
  | SessionStartedEvent
  | RequestCompletedEvent
  | ToolCallCompletedEvent
  | ExecutionCompletedEvent
  | ResultAcceptedEvent
  | OutcomeRecordedEvent;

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
  let serialized: TraceEventJson;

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
  }

  return TraceEventJsonSchema.parse(serialized);
}

export function serializeTraceEventJsonText(event: TraceEvent): string {
  return JSON.stringify(serializeTraceEvent(event));
}
