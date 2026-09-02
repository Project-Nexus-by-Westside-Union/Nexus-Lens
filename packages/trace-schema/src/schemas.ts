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
): void {
  const stack: Array<{
    readonly value: unknown;
    readonly path: PropertyKey[];
    readonly depth: number;
  }> = [{ value, path: [], depth: 0 }];
  let visitedItems = 0;

  while (stack.length > 0) {
    const current = stack.pop();
    if (current === undefined) {
      break;
    }

    visitedItems += 1;
    if (visitedItems > TRACE_LIMITS.extensionItems) {
      context.addIssue({
        code: 'custom',
        path: [...basePath, ...current.path],
        message: `Extensions must not exceed ${TRACE_LIMITS.extensionItems} traversed items.`,
      });
      return;
    }

    if (current.depth > TRACE_LIMITS.extensionDepth) {
      context.addIssue({
        code: 'custom',
        path: [...basePath, ...current.path],
        message: `Extensions must not exceed depth ${TRACE_LIMITS.extensionDepth}.`,
      });
      return;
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
}

export const ExtensionsSchema = z
  .record(z.string(), z.unknown())
  .superRefine((extensions, context) => {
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
      validateExtensionValue(value, context, [key]);
    }
  });

export const SessionStartedPayloadSchema = z.strictObject({
  sessionClass: z.enum(['interactive', 'managed', 'scheduled', 'batch']),
});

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
  .superRefine((payload, context) => {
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
  });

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

const envelopeShape = {
  schemaVersion: z.literal('lens.trace.v0.1'),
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

export const SessionStartedEventJsonSchema = z.strictObject({
  ...envelopeShape,
  eventType: z.literal('session.started'),
  payload: SessionStartedPayloadSchema,
});

export const RequestCompletedEventJsonSchema = z.strictObject({
  ...envelopeShape,
  eventType: z.literal('request.completed'),
  payload: RequestCompletedPayloadSchema,
});

export const ToolCallCompletedEventJsonSchema = z.strictObject({
  ...envelopeShape,
  eventType: z.literal('tool.call_completed'),
  payload: ToolCallCompletedPayloadSchema,
});

export const ExecutionCompletedEventJsonSchema = z.strictObject({
  ...envelopeShape,
  eventType: z.literal('execution.completed'),
  payload: ExecutionCompletedPayloadSchema,
});

export const ResultAcceptedEventJsonSchema = z.strictObject({
  ...envelopeShape,
  eventType: z.literal('result.accepted'),
  payload: ResultAcceptedPayloadSchema,
});

export const OutcomeRecordedEventJsonSchema = z.strictObject({
  ...envelopeShape,
  eventType: z.literal('outcome.recorded'),
  payload: OutcomeRecordedPayloadSchema,
});

export const TraceEventJsonSchema = z.discriminatedUnion('eventType', [
  SessionStartedEventJsonSchema,
  RequestCompletedEventJsonSchema,
  ToolCallCompletedEventJsonSchema,
  ExecutionCompletedEventJsonSchema,
  ResultAcceptedEventJsonSchema,
  OutcomeRecordedEventJsonSchema,
]);

export type SessionStartedPayloadJson = z.infer<typeof SessionStartedPayloadSchema>;
export type RequestCompletedPayloadJson = z.infer<typeof RequestCompletedPayloadSchema>;
export type ToolCallCompletedPayloadJson = z.infer<typeof ToolCallCompletedPayloadSchema>;
export type ExecutionCompletedPayloadJson = z.infer<typeof ExecutionCompletedPayloadSchema>;
export type ResultAcceptedPayloadJson = z.infer<typeof ResultAcceptedPayloadSchema>;
export type OutcomeRecordedPayloadJson = z.infer<typeof OutcomeRecordedPayloadSchema>;
export type TraceEventJson = z.infer<typeof TraceEventJsonSchema>;
