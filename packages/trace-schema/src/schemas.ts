import { z } from 'zod';

import {
  isCanonicalExactDecimalString,
  isCanonicalNonNegativeIntegerString,
  isExactDecimalBetweenZeroAndOne,
} from './exact.js';
import { TRACE_LIMITS } from './limits.js';

const IDENTIFIER_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:@/+~-]*$/u;
const SEMVER_PATTERN =
  /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*)(?:\.(?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*))*))?(?:\+([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?$/u;
const ISO_UTC_PATTERN = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?Z$/u;
const ISO_CURRENCY_PATTERN = /^[A-Z]{3}$/u;
const EXTENSION_NAMESPACE_PATTERN = /^(?:[a-z][a-z0-9-]*\.)+[a-z][a-z0-9_-]*$/u;
const CONTENT_DIGEST_PATTERN = /^(?:sha256|hmac-sha256):[a-f0-9]{64}$/u;
const PROHIBITED_KEYS = new Set(['__proto__', 'prototype', 'constructor']);

function hasAtMostUtf8Bytes(value: string, maximum: number): boolean {
  return Buffer.byteLength(value, 'utf8') <= maximum;
}

function containsUnsupportedControlCharacter(value: string): boolean {
  for (const character of value) {
    const codePoint = character.codePointAt(0);
    if (
      codePoint !== undefined &&
      ((codePoint >= 0 && codePoint <= 8) ||
        codePoint === 11 ||
        codePoint === 12 ||
        (codePoint >= 14 && codePoint <= 31) ||
        codePoint === 127)
    ) {
      return true;
    }
  }

  return false;
}

function boundedString(maximumBytes: number, fieldKind: string) {
  return z
    .string()
    .min(1, `${fieldKind} must not be empty.`)
    .refine((value) => hasAtMostUtf8Bytes(value, maximumBytes), {
      message: `${fieldKind} must not exceed ${maximumBytes} UTF-8 bytes.`,
    })
    .refine((value) => !containsUnsupportedControlCharacter(value), {
      message: `${fieldKind} must not contain control characters.`,
    });
}

export const IdentifierSchema = boundedString(TRACE_LIMITS.idBytes, 'Identifier').regex(
  IDENTIFIER_PATTERN,
  'Identifier contains unsupported characters.',
);

export const EnumNameSchema = boundedString(TRACE_LIMITS.enumNameBytes, 'Name').regex(
  IDENTIFIER_PATTERN,
  'Name contains unsupported characters.',
);

export const VersionStringSchema = boundedString(TRACE_LIMITS.versionBytes, 'Version');

export const SemVerSchema = VersionStringSchema.regex(
  SEMVER_PATTERN,
  'Adapter version must be valid SemVer.',
);

export const NonNegativeIntegerStringSchema = z
  .string()
  .refine(isCanonicalNonNegativeIntegerString, {
    message: 'Expected a canonical non-negative decimal integer string.',
  });

export const ExactDecimalStringSchema = z.string().refine(isCanonicalExactDecimalString, {
  message: 'Expected a canonical exact decimal string.',
});

export const QualityScoreStringSchema = z.string().refine(isExactDecimalBetweenZeroAndOne, {
  message: 'Quality score must be an exact decimal between 0 and 1.',
});

export const PositiveIntegerStringSchema = z
  .string()
  .refine(
    (value) => isCanonicalNonNegativeIntegerString(value) && value !== '0',
    'Expected a canonical positive decimal integer string.',
  );

export const IsoUtcTimestampSchema = z.string().refine((value) => {
  const match = ISO_UTC_PATTERN.exec(value);
  if (match === null) {
    return false;
  }

  const [, year, month, day, hour, minute, second, fractional = '0'] = match;
  const instant = new Date(
    Date.UTC(
      Number(year),
      Number(month) - 1,
      Number(day),
      Number(hour),
      Number(minute),
      Number(second),
      Number(fractional.padEnd(3, '0')),
    ),
  );

  return (
    instant.getUTCFullYear() === Number(year) &&
    instant.getUTCMonth() === Number(month) - 1 &&
    instant.getUTCDate() === Number(day) &&
    instant.getUTCHours() === Number(hour) &&
    instant.getUTCMinutes() === Number(minute) &&
    instant.getUTCSeconds() === Number(second)
  );
}, 'Expected a valid ISO 8601 UTC timestamp ending in Z.');

export const DataClassificationSchema = z.enum([
  'public',
  'internal',
  'confidential',
  'restricted',
]);

export const SourceSchema = z.strictObject({
  adapterId: IdentifierSchema,
  adapterVersion: SemVerSchema,
  runtimeId: IdentifierSchema,
  runtimeVersion: VersionStringSchema,
});

function validateExtensionValue(
  value: unknown,
  context: z.RefinementCtx,
  basePath: PropertyKey[],
  budget: { visitedItems: number },
): boolean {
  const stack: Array<{
    readonly value: unknown;
    readonly path: PropertyKey[];
    readonly depth: number;
  }> = [{ value, path: [], depth: 0 }];

  while (stack.length > 0) {
    const current = stack.pop();
    if (current === undefined) {
      break;
    }

    budget.visitedItems += 1;
    if (budget.visitedItems > TRACE_LIMITS.extensionItems) {
      context.addIssue({
        code: 'custom',
        path: [...basePath, ...current.path],
        message: `Extensions must not exceed ${TRACE_LIMITS.extensionItems} traversed items.`,
      });
      return false;
    }

    if (current.depth > TRACE_LIMITS.extensionDepth) {
      context.addIssue({
        code: 'custom',
        path: [...basePath, ...current.path],
        message: `Extensions must not exceed depth ${TRACE_LIMITS.extensionDepth}.`,
      });
      return true;
    }

    if (typeof current.value === 'string') {
      if (!hasAtMostUtf8Bytes(current.value, TRACE_LIMITS.extensionStringBytes)) {
        context.addIssue({
          code: 'custom',
          path: [...basePath, ...current.path],
          message: `Extension strings must not exceed ${TRACE_LIMITS.extensionStringBytes} UTF-8 bytes.`,
        });
      }
      continue;
    }

    if (
      current.value === null ||
      typeof current.value === 'boolean' ||
      (typeof current.value === 'number' && Number.isFinite(current.value))
    ) {
      continue;
    }

    if (Array.isArray(current.value)) {
      for (let index = current.value.length - 1; index >= 0; index -= 1) {
        stack.push({
          value: current.value[index],
          path: [...current.path, index],
          depth: current.depth + 1,
        });
      }
      continue;
    }

    if (typeof current.value === 'object') {
      const prototype = Object.getPrototypeOf(current.value);
      if (prototype !== Object.prototype && prototype !== null) {
        context.addIssue({
          code: 'custom',
          path: [...basePath, ...current.path],
          message: 'Extension values must contain JSON objects only.',
        });
        continue;
      }

      const entries = Object.entries(current.value as Record<string, unknown>);
      for (let index = entries.length - 1; index >= 0; index -= 1) {
        const entry = entries[index];
        if (entry === undefined) {
          continue;
        }
        const [key, child] = entry;
        if (PROHIBITED_KEYS.has(key)) {
          context.addIssue({
            code: 'custom',
            path: [...basePath, ...current.path, key],
            message: `Extension key "${key}" is prohibited.`,
          });
          continue;
        }
        stack.push({ value: child, path: [...current.path, key], depth: current.depth + 1 });
      }
      continue;
    }

    context.addIssue({
      code: 'custom',
      path: [...basePath, ...current.path],
      message: 'Extension values must be JSON-compatible.',
    });
  }

  return true;
}

export const ExtensionsSchema = z
  .record(z.string(), z.unknown())
  .superRefine((extensions, context) => {
    const budget = { visitedItems: 0 };
    for (const [key, value] of Object.entries(extensions)) {
      if (
        !hasAtMostUtf8Bytes(key, TRACE_LIMITS.extensionKeyBytes) ||
        !EXTENSION_NAMESPACE_PATTERN.test(key) ||
        PROHIBITED_KEYS.has(key)
      ) {
        context.addIssue({
          code: 'custom',
          path: [key],
          message: 'Extension keys must be safe namespaced identifiers.',
        });
        continue;
      }
      if (!validateExtensionValue(value, context, [key], budget)) {
        return;
      }
    }
  });

export const SessionStartedPayloadSchema = z.strictObject({
  sessionClass: z.enum(['interactive', 'managed', 'scheduled', 'batch']),
});

function validateOptionalCostTriplet(
  payload: {
    readonly estimatedCostMicros?: string | undefined;
    readonly currency?: string | undefined;
    readonly pricingVersion?: string | undefined;
  },
  context: z.RefinementCtx,
): void {
  const hasCost = payload.estimatedCostMicros !== undefined;
  if (hasCost && payload.currency === undefined) {
    context.addIssue({
      code: 'custom',
      path: ['currency'],
      message: 'Currency is required when estimatedCostMicros is present.',
    });
  }
  if (hasCost && payload.pricingVersion === undefined) {
    context.addIssue({
      code: 'custom',
      path: ['pricingVersion'],
      message: 'pricingVersion is required when estimatedCostMicros is present.',
    });
  }
  if (!hasCost && payload.currency !== undefined) {
    context.addIssue({
      code: 'custom',
      path: ['currency'],
      message: 'Currency must be omitted when estimatedCostMicros is unavailable.',
    });
  }
  if (!hasCost && payload.pricingVersion !== undefined) {
    context.addIssue({
      code: 'custom',
      path: ['pricingVersion'],
      message: 'pricingVersion must be omitted when estimatedCostMicros is unavailable.',
    });
  }
}

export const RequestCompletedPayloadSchema = z
  .strictObject({
    provider: IdentifierSchema,
    model: IdentifierSchema,
    requestClass: EnumNameSchema,
    inputUnits: NonNegativeIntegerStringSchema,
    outputUnits: NonNegativeIntegerStringSchema,
    cachedInputUnits: NonNegativeIntegerStringSchema,
    reasoningUnits: NonNegativeIntegerStringSchema,
    durationMs: NonNegativeIntegerStringSchema,
    estimatedCostMicros: NonNegativeIntegerStringSchema.optional(),
    currency: z
      .string()
      .regex(ISO_CURRENCY_PATTERN, 'Currency must be an ISO 4217 code.')
      .optional(),
    pricingVersion: VersionStringSchema.optional(),
    finishReason: boundedString(TRACE_LIMITS.reasonBytes, 'Finish reason'),
  })
  .superRefine(validateOptionalCostTriplet);

export const ToolCallCompletedPayloadSchema = z.strictObject({
  toolId: IdentifierSchema,
  callId: IdentifierSchema,
  operation: EnumNameSchema,
  durationMs: NonNegativeIntegerStringSchema,
  requestBytes: NonNegativeIntegerStringSchema,
  responseBytes: NonNegativeIntegerStringSchema,
  resultRows: NonNegativeIntegerStringSchema.optional(),
  success: z.boolean(),
  contentStored: z.boolean(),
  contentDigest: boundedString(TRACE_LIMITS.versionBytes, 'Content digest')
    .regex(CONTENT_DIGEST_PATTERN, 'Content digest has an unsupported format.')
    .optional(),
});

export const ExecutionCompletedPayloadSchema = z.strictObject({
  status: z.literal('completed'),
  durationMs: NonNegativeIntegerStringSchema,
});

export const ResultAcceptedPayloadSchema = z.strictObject({
  resultId: IdentifierSchema,
  acceptedBy: z.enum(['human', 'customer', 'operator', 'policy']),
  correctionRequired: z.boolean(),
});

export const OutcomeRecordedPayloadSchema = z.strictObject({
  outcomeType: IdentifierSchema,
  status: z.enum(['achieved', 'partially_achieved', 'not_achieved', 'unknown']),
  value: ExactDecimalStringSchema,
  unit: EnumNameSchema,
  qualityScore: QualityScoreStringSchema,
  qualityScale: z.literal('0_to_1'),
  evidenceRefs: z.array(IdentifierSchema).max(TRACE_LIMITS.evidenceReferences),
  grader: z.strictObject({
    type: z.enum(['human', 'automated', 'hybrid']),
    version: VersionStringSchema,
  }),
});

export const TaskCompletedPayloadSchema = z.strictObject({
  durationMs: NonNegativeIntegerStringSchema,
});

export const TaskFailedPayloadSchema = z.strictObject({
  durationMs: NonNegativeIntegerStringSchema,
  causeCode: EnumNameSchema,
  timeout: z.boolean(),
});

export const RequestFailedPayloadSchema = z
  .strictObject({
    provider: IdentifierSchema,
    model: IdentifierSchema,
    requestClass: EnumNameSchema,
    durationMs: NonNegativeIntegerStringSchema,
    causeCode: EnumNameSchema,
    timeout: z.boolean(),
    estimatedCostMicros: NonNegativeIntegerStringSchema.optional(),
    currency: z
      .string()
      .regex(ISO_CURRENCY_PATTERN, 'Currency must be an ISO 4217 code.')
      .optional(),
    pricingVersion: VersionStringSchema.optional(),
  })
  .superRefine(validateOptionalCostTriplet);

export const ExecutionFailedPayloadSchema = z.strictObject({
  durationMs: NonNegativeIntegerStringSchema,
  causeCode: EnumNameSchema,
  timeout: z.boolean(),
});

export const MeasurementMethodSchema = z.enum([
  'provider_reported',
  'runtime_reported',
  'adapter_estimated',
]);

export const ContextMeasuredPayloadSchema = z
  .strictObject({
    totalUnits: NonNegativeIntegerStringSchema,
    systemUnits: NonNegativeIntegerStringSchema,
    historyUnits: NonNegativeIntegerStringSchema,
    toolSchemaUnits: NonNegativeIntegerStringSchema,
    toolResultUnits: NonNegativeIntegerStringSchema,
    measurementMethod: MeasurementMethodSchema,
  })
  .superRefine((payload, context) => {
    const classifiedUnits =
      BigInt(payload.systemUnits) +
      BigInt(payload.historyUnits) +
      BigInt(payload.toolSchemaUnits) +
      BigInt(payload.toolResultUnits);
    if (classifiedUnits > BigInt(payload.totalUnits)) {
      context.addIssue({
        code: 'custom',
        path: ['totalUnits'],
        message: 'Total context units must cover all classified context units.',
      });
    }
  });

export const ToolCatalogLoadedPayloadSchema = z.strictObject({
  toolCount: NonNegativeIntegerStringSchema,
  schemaUnits: NonNegativeIntegerStringSchema,
  measurementMethod: MeasurementMethodSchema,
});

export const RetryStartedPayloadSchema = z.strictObject({
  retryNumber: PositiveIntegerStringSchema,
  causeCode: EnumNameSchema,
  strategyId: IdentifierSchema,
  priorEventId: IdentifierSchema,
  accumulatedCostIncluded: z.boolean(),
});

const ReasonCodesSchema = z
  .array(EnumNameSchema)
  .min(1)
  .max(TRACE_LIMITS.categoricalLabels)
  .superRefine((values, context) => {
    if (new Set(values).size !== values.length) {
      context.addIssue({ code: 'custom', message: 'Reason codes must be unique.' });
    }
  });

export const RouteSelectedPayloadSchema = z.strictObject({
  runtimeId: IdentifierSchema,
  modelId: IdentifierSchema,
  infrastructure: z.enum(['local', 'cloud', 'hybrid']),
  reasonCodes: ReasonCodesSchema,
  policyVersion: VersionStringSchema,
  routerVersion: VersionStringSchema,
});

export const FallbackStartedPayloadSchema = z
  .strictObject({
    fallbackNumber: PositiveIntegerStringSchema,
    fromRouteEventId: IdentifierSchema,
    toRouteEventId: IdentifierSchema,
    causeCode: EnumNameSchema,
    priorExecutionId: IdentifierSchema,
    accumulatedCostIncluded: z.boolean(),
  })
  .superRefine((payload, context) => {
    if (payload.fromRouteEventId === payload.toRouteEventId) {
      context.addIssue({
        code: 'custom',
        path: ['toRouteEventId'],
        message: 'Fallback routes must identify different route events.',
      });
    }
  });

export const FallbackCompletedPayloadSchema = z
  .strictObject({
    fallbackNumber: PositiveIntegerStringSchema,
    fromRouteEventId: IdentifierSchema,
    toRouteEventId: IdentifierSchema,
    status: z.enum(['succeeded', 'failed']),
  })
  .superRefine((payload, context) => {
    if (payload.fromRouteEventId === payload.toRouteEventId) {
      context.addIssue({
        code: 'custom',
        path: ['toRouteEventId'],
        message: 'Fallback routes must identify different route events.',
      });
    }
  });

const QualityLabelsSchema = z
  .array(EnumNameSchema)
  .max(TRACE_LIMITS.categoricalLabels)
  .superRefine((values, context) => {
    if (new Set(values).size !== values.length) {
      context.addIssue({ code: 'custom', message: 'Quality labels must be unique.' });
    }
  });

export const ResultCorrectedPayloadSchema = z.strictObject({
  resultId: IdentifierSchema,
  correctionClass: z.enum(['minor', 'material']),
  correctorType: z.enum(['human', 'customer', 'operator', 'policy']),
  correctionDurationMs: NonNegativeIntegerStringSchema,
  acceptedAfterCorrection: z.boolean(),
  qualityLabels: QualityLabelsSchema,
});

const commonEnvelopeShape = {
  eventId: IdentifierSchema,
  traceId: IdentifierSchema,
  sessionId: IdentifierSchema,
  taskId: IdentifierSchema.nullable(),
  executionId: IdentifierSchema.nullable(),
  parentExecutionId: IdentifierSchema.nullable(),
  sequence: NonNegativeIntegerStringSchema,
  occurredAt: IsoUtcTimestampSchema,
  observedAt: IsoUtcTimestampSchema,
  source: SourceSchema,
  dataClassification: DataClassificationSchema,
  extensions: ExtensionsSchema.optional(),
} as const;

const envelopeV01Shape = {
  schemaVersion: z.literal('lens.trace.v0.1'),
  ...commonEnvelopeShape,
} as const;

const envelopeV02Shape = {
  schemaVersion: z.literal('lens.trace.v0.2'),
  ...commonEnvelopeShape,
} as const;

export const SessionStartedEventJsonSchema = z.strictObject({
  ...envelopeV01Shape,
  eventType: z.literal('session.started'),
  payload: SessionStartedPayloadSchema,
});

export const RequestCompletedEventJsonSchema = z.strictObject({
  ...envelopeV01Shape,
  eventType: z.literal('request.completed'),
  payload: RequestCompletedPayloadSchema,
});

export const ToolCallCompletedEventJsonSchema = z.strictObject({
  ...envelopeV01Shape,
  eventType: z.literal('tool.call_completed'),
  payload: ToolCallCompletedPayloadSchema,
});

export const ExecutionCompletedEventJsonSchema = z.strictObject({
  ...envelopeV01Shape,
  eventType: z.literal('execution.completed'),
  payload: ExecutionCompletedPayloadSchema,
});

export const ResultAcceptedEventJsonSchema = z.strictObject({
  ...envelopeV01Shape,
  eventType: z.literal('result.accepted'),
  payload: ResultAcceptedPayloadSchema,
});

export const OutcomeRecordedEventJsonSchema = z.strictObject({
  ...envelopeV01Shape,
  eventType: z.literal('outcome.recorded'),
  payload: OutcomeRecordedPayloadSchema,
});

export const TraceEventV01JsonSchema = z.discriminatedUnion('eventType', [
  SessionStartedEventJsonSchema,
  RequestCompletedEventJsonSchema,
  ToolCallCompletedEventJsonSchema,
  ExecutionCompletedEventJsonSchema,
  ResultAcceptedEventJsonSchema,
  OutcomeRecordedEventJsonSchema,
]);

export const SessionStartedV02EventJsonSchema = z.strictObject({
  ...envelopeV02Shape,
  eventType: z.literal('session.started'),
  payload: SessionStartedPayloadSchema,
});

export const RequestCompletedV02EventJsonSchema = z.strictObject({
  ...envelopeV02Shape,
  eventType: z.literal('request.completed'),
  payload: RequestCompletedPayloadSchema,
});

export const ToolCallCompletedV02EventJsonSchema = z.strictObject({
  ...envelopeV02Shape,
  eventType: z.literal('tool.call_completed'),
  payload: ToolCallCompletedPayloadSchema,
});

export const ExecutionCompletedV02EventJsonSchema = z.strictObject({
  ...envelopeV02Shape,
  eventType: z.literal('execution.completed'),
  payload: ExecutionCompletedPayloadSchema,
});

export const ResultAcceptedV02EventJsonSchema = z.strictObject({
  ...envelopeV02Shape,
  eventType: z.literal('result.accepted'),
  payload: ResultAcceptedPayloadSchema,
});

export const OutcomeRecordedV02EventJsonSchema = z.strictObject({
  ...envelopeV02Shape,
  eventType: z.literal('outcome.recorded'),
  payload: OutcomeRecordedPayloadSchema,
});

export const TaskCompletedEventJsonSchema = z.strictObject({
  ...envelopeV02Shape,
  eventType: z.literal('task.completed'),
  payload: TaskCompletedPayloadSchema,
});

export const TaskFailedEventJsonSchema = z.strictObject({
  ...envelopeV02Shape,
  eventType: z.literal('task.failed'),
  payload: TaskFailedPayloadSchema,
});

export const RequestFailedEventJsonSchema = z.strictObject({
  ...envelopeV02Shape,
  eventType: z.literal('request.failed'),
  payload: RequestFailedPayloadSchema,
});

export const ExecutionFailedEventJsonSchema = z.strictObject({
  ...envelopeV02Shape,
  eventType: z.literal('execution.failed'),
  payload: ExecutionFailedPayloadSchema,
});

export const ContextMeasuredEventJsonSchema = z.strictObject({
  ...envelopeV02Shape,
  eventType: z.literal('context.measured'),
  payload: ContextMeasuredPayloadSchema,
});

export const ToolCatalogLoadedEventJsonSchema = z.strictObject({
  ...envelopeV02Shape,
  eventType: z.literal('tool.catalog_loaded'),
  payload: ToolCatalogLoadedPayloadSchema,
});

export const RetryStartedEventJsonSchema = z.strictObject({
  ...envelopeV02Shape,
  eventType: z.literal('retry.started'),
  payload: RetryStartedPayloadSchema,
});

export const RouteSelectedEventJsonSchema = z.strictObject({
  ...envelopeV02Shape,
  eventType: z.literal('route.selected'),
  payload: RouteSelectedPayloadSchema,
});

export const FallbackStartedEventJsonSchema = z.strictObject({
  ...envelopeV02Shape,
  eventType: z.literal('fallback.started'),
  payload: FallbackStartedPayloadSchema,
});

export const FallbackCompletedEventJsonSchema = z.strictObject({
  ...envelopeV02Shape,
  eventType: z.literal('fallback.completed'),
  payload: FallbackCompletedPayloadSchema,
});

export const ResultCorrectedEventJsonSchema = z.strictObject({
  ...envelopeV02Shape,
  eventType: z.literal('result.corrected'),
  payload: ResultCorrectedPayloadSchema,
});

export const TraceEventV02JsonSchema = z.discriminatedUnion('eventType', [
  SessionStartedV02EventJsonSchema,
  RequestCompletedV02EventJsonSchema,
  ToolCallCompletedV02EventJsonSchema,
  ExecutionCompletedV02EventJsonSchema,
  ResultAcceptedV02EventJsonSchema,
  OutcomeRecordedV02EventJsonSchema,
  TaskCompletedEventJsonSchema,
  TaskFailedEventJsonSchema,
  RequestFailedEventJsonSchema,
  ExecutionFailedEventJsonSchema,
  ContextMeasuredEventJsonSchema,
  ToolCatalogLoadedEventJsonSchema,
  RetryStartedEventJsonSchema,
  RouteSelectedEventJsonSchema,
  FallbackStartedEventJsonSchema,
  FallbackCompletedEventJsonSchema,
  ResultCorrectedEventJsonSchema,
]);

export const TraceEventJsonSchema = z.unknown().transform((input, context) => {
  let candidateSchema: typeof TraceEventV01JsonSchema | typeof TraceEventV02JsonSchema | undefined;
  if (typeof input === 'object' && input !== null && !Array.isArray(input)) {
    const schemaVersion = (input as Record<string, unknown>).schemaVersion;
    if (schemaVersion === 'lens.trace.v0.1') {
      candidateSchema = TraceEventV01JsonSchema;
    } else if (schemaVersion === 'lens.trace.v0.2') {
      candidateSchema = TraceEventV02JsonSchema;
    }
  }

  if (candidateSchema === undefined) {
    context.addIssue({
      code: 'custom',
      path: ['schemaVersion'],
      message: 'Unsupported trace schema version.',
    });
    return z.NEVER;
  }

  const parsed = candidateSchema.safeParse(input);
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      context.addIssue({
        code: 'custom',
        path: issue.path,
        message: issue.message,
      });
    }
    return z.NEVER;
  }
  return parsed.data;
});

export type SessionStartedPayloadJson = z.infer<typeof SessionStartedPayloadSchema>;
export type RequestCompletedPayloadJson = z.infer<typeof RequestCompletedPayloadSchema>;
export type ToolCallCompletedPayloadJson = z.infer<typeof ToolCallCompletedPayloadSchema>;
export type ExecutionCompletedPayloadJson = z.infer<typeof ExecutionCompletedPayloadSchema>;
export type ResultAcceptedPayloadJson = z.infer<typeof ResultAcceptedPayloadSchema>;
export type OutcomeRecordedPayloadJson = z.infer<typeof OutcomeRecordedPayloadSchema>;
export type TaskCompletedPayloadJson = z.infer<typeof TaskCompletedPayloadSchema>;
export type TaskFailedPayloadJson = z.infer<typeof TaskFailedPayloadSchema>;
export type RequestFailedPayloadJson = z.infer<typeof RequestFailedPayloadSchema>;
export type ExecutionFailedPayloadJson = z.infer<typeof ExecutionFailedPayloadSchema>;
export type ContextMeasuredPayloadJson = z.infer<typeof ContextMeasuredPayloadSchema>;
export type ToolCatalogLoadedPayloadJson = z.infer<typeof ToolCatalogLoadedPayloadSchema>;
export type RetryStartedPayloadJson = z.infer<typeof RetryStartedPayloadSchema>;
export type RouteSelectedPayloadJson = z.infer<typeof RouteSelectedPayloadSchema>;
export type FallbackStartedPayloadJson = z.infer<typeof FallbackStartedPayloadSchema>;
export type FallbackCompletedPayloadJson = z.infer<typeof FallbackCompletedPayloadSchema>;
export type ResultCorrectedPayloadJson = z.infer<typeof ResultCorrectedPayloadSchema>;
export type TraceEventV01Json = z.infer<typeof TraceEventV01JsonSchema>;
export type TraceEventV02Json = z.infer<typeof TraceEventV02JsonSchema>;
export type TraceEventJson = z.infer<typeof TraceEventJsonSchema>;
