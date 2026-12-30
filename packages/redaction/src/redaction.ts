import {
  TRACE_LIMITS,
  safeParseTraceEvent,
  serializeNonNegativeInteger,
  serializeTraceEvent,
  serializeTraceEventJsonText,
  type TraceEvent,
  type TraceEventJson,
} from '@nexus-lens/trace-schema';

export const REDACTION_POLICY_VERSION = 'lens.redaction.v0.2' as const;

export const REDACTION_FAILURE_CODES = Object.freeze({
  invalidInput: 'REDACTION_INVALID_INPUT',
  unsafeInput: 'REDACTION_UNSAFE_INPUT',
  residualSecret: 'REDACTION_RESIDUAL_SECRET',
  invalidEvent: 'REDACTION_INVALID_EVENT',
  pseudonymizationUnavailable: 'REDACTION_PSEUDONYMIZATION_UNAVAILABLE',
} as const);

export type RedactionFailureCode =
  (typeof REDACTION_FAILURE_CODES)[keyof typeof REDACTION_FAILURE_CODES];
export type RedactionFailureCategory = 'input' | 'security' | 'schema' | 'policy';

export interface PseudonymizationKeySource {
  readonly kind: 'key-file' | 'protected-provider';
  readonly reference: string;
}

export interface KeyedPseudonymizationPolicy {
  readonly mode: 'keyed-pseudonymization';
  readonly algorithm: 'hmac-sha256';
  readonly keySource: PseudonymizationKeySource;
}

export type RedactionIdentifierPolicy =
  | { readonly mode: 'preserve-correlation' }
  | { readonly mode: 'remove-optional-correlation' }
  | KeyedPseudonymizationPolicy;

export interface RedactionOptions {
  readonly identifiers?: RedactionIdentifierPolicy;
}

export const DEFAULT_REDACTION_IDENTIFIER_POLICY: RedactionIdentifierPolicy = Object.freeze({
  mode: 'preserve-correlation',
});

export interface RedactionSummary {
  readonly policyVersion: typeof REDACTION_POLICY_VERSION;
  readonly identifierMode: RedactionIdentifierPolicy['mode'];
  readonly removed: {
    readonly credentialFields: bigint;
    readonly contentFields: bigint;
    readonly nonCanonicalFields: bigint;
    readonly optionalIdentifiers: bigint;
  };
  readonly scanned: {
    readonly keys: bigint;
    readonly stringValues: bigint;
  };
  readonly warnings: {
    readonly entropyOnlyCandidates: bigint;
  };
}

export interface RedactionSummaryJson {
  readonly policyVersion: typeof REDACTION_POLICY_VERSION;
  readonly identifierMode: RedactionIdentifierPolicy['mode'];
  readonly removed: {
    readonly credentialFields: string;
    readonly contentFields: string;
    readonly nonCanonicalFields: string;
    readonly optionalIdentifiers: string;
  };
  readonly scanned: {
    readonly keys: string;
    readonly stringValues: string;
  };
  readonly warnings: {
    readonly entropyOnlyCandidates: string;
  };
}

export interface RedactionFailure {
  readonly success: false;
  readonly code: RedactionFailureCode;
  readonly category: RedactionFailureCategory;
  readonly message: string;
  readonly path?: ReadonlyArray<string | number>;
  readonly summary: RedactionSummary;
}

export interface RedactionSuccess {
  readonly success: true;
  readonly event: TraceEvent;
  readonly eventJson: TraceEventJson;
  readonly eventJsonText: string;
  readonly summary: RedactionSummary;
}

export type RedactionResult = RedactionSuccess | RedactionFailure;

type RemovalCategory = 'credential' | 'content' | 'noncanonical';

interface MutableSummary {
  credentialFields: bigint;
  contentFields: bigint;
  nonCanonicalFields: bigint;
  optionalIdentifiers: bigint;
  keysScanned: bigint;
  stringValuesScanned: bigint;
  entropyOnlyCandidates: bigint;
}

class RedactionAbort extends Error {
  readonly code: RedactionFailureCode;
  readonly category: RedactionFailureCategory;
  readonly safePath: ReadonlyArray<string | number> | undefined;

  constructor(
    code: RedactionFailureCode,
    category: RedactionFailureCategory,
    message: string,
    path?: ReadonlyArray<PropertyKey>,
  ) {
    super(message);
    this.name = 'RedactionAbort';
    this.code = code;
    this.category = category;
    this.safePath = path === undefined ? undefined : sanitizePath(path);
  }
}

const SAFE_PATH_SEGMENT = /^[A-Za-z0-9._:@/+~-]{1,128}$/u;
const PROHIBITED_OBJECT_KEYS = new Set(['__proto__', 'prototype', 'constructor']);

const ROOT_FIELDS = Object.freeze([
  'schemaVersion',
  'eventId',
  'traceId',
  'sessionId',
  'taskId',
  'executionId',
  'parentExecutionId',
  'sequence',
  'occurredAt',
  'observedAt',
  'source',
  'dataClassification',
  'extensions',
  'eventType',
  'payload',
]);
const SOURCE_FIELDS = Object.freeze(['adapterId', 'adapterVersion', 'runtimeId', 'runtimeVersion']);
const GRADER_FIELDS = Object.freeze(['type', 'version']);
const PAYLOAD_FIELDS: Readonly<Record<string, ReadonlyArray<string>>> = Object.freeze({
  'session.started': Object.freeze(['sessionClass']),
  'request.completed': Object.freeze([
    'provider',
    'model',
    'requestClass',
    'inputUnits',
    'outputUnits',
    'cachedInputUnits',
    'reasoningUnits',
    'durationMs',
    'estimatedCostMicros',
    'currency',
    'pricingVersion',
    'finishReason',
  ]),
  'tool.call_completed': Object.freeze([
    'toolId',
    'callId',
    'operation',
    'durationMs',
    'requestBytes',
    'responseBytes',
    'resultRows',
    'success',
    'contentStored',
    'contentDigest',
  ]),
  'execution.completed': Object.freeze(['status', 'durationMs']),
  'result.accepted': Object.freeze(['resultId', 'acceptedBy', 'correctionRequired']),
  'outcome.recorded': Object.freeze([
    'outcomeType',
    'status',
    'value',
    'unit',
    'qualityScore',
    'qualityScale',
    'evidenceRefs',
    'grader',
  ]),
  'task.completed': Object.freeze(['durationMs']),
  'task.failed': Object.freeze(['durationMs', 'causeCode', 'timeout']),
  'request.failed': Object.freeze([
    'provider',
    'model',
    'requestClass',
    'durationMs',
    'causeCode',
    'timeout',
    'estimatedCostMicros',
    'currency',
    'pricingVersion',
  ]),
  'execution.failed': Object.freeze(['durationMs', 'causeCode', 'timeout']),
  'context.measured': Object.freeze([
    'totalUnits',
    'systemUnits',
    'historyUnits',
    'toolSchemaUnits',
    'toolResultUnits',
    'measurementMethod',
  ]),
  'tool.catalog_loaded': Object.freeze(['toolCount', 'schemaUnits', 'measurementMethod']),
  'retry.started': Object.freeze([
    'retryNumber',
    'causeCode',
    'strategyId',
    'priorEventId',
    'accumulatedCostIncluded',
  ]),
  'route.selected': Object.freeze([
    'runtimeId',
    'modelId',
    'infrastructure',
    'reasonCodes',
    'policyVersion',
    'routerVersion',
  ]),
  'fallback.started': Object.freeze([
    'fallbackNumber',
    'fromRouteEventId',
    'toRouteEventId',
    'causeCode',
    'priorExecutionId',
    'accumulatedCostIncluded',
  ]),
  'fallback.completed': Object.freeze([
    'fallbackNumber',
    'fromRouteEventId',
    'toRouteEventId',
    'status',
  ]),
  'result.corrected': Object.freeze([
    'resultId',
    'correctionClass',
    'correctorType',
    'correctionDurationMs',
    'acceptedAfterCorrection',
    'qualityLabels',
  ]),
});

const PAYLOAD_ARRAY_FIELDS: Readonly<Record<string, ReadonlyArray<string>>> = Object.freeze({
  'outcome.recorded': Object.freeze(['evidenceRefs']),
  'route.selected': Object.freeze(['reasonCodes']),
  'result.corrected': Object.freeze(['qualityLabels']),
});

const CREDENTIAL_KEY_NAMES = new Set([
  'authorization',
  'proxyauthorization',
  'authheader',
  'apikey',
  'xapikey',
  'accesstoken',
  'refreshtoken',
  'idtoken',
  'password',
  'passwd',
  'secret',
  'clientsecret',
  'clientcredential',
  'credential',
  'credentials',
  'cookie',
  'setcookie',
  'privatekey',
  'bearer',
]);
const CREDENTIAL_KEY_SUFFIXES = Object.freeze([
  'apikey',
  'accesstoken',
  'refreshtoken',
  'clientsecret',
  'credentials',
  'privatekey',
]);
const CONTENT_KEY_NAMES = new Set([
  'prompt',
  'prompts',
  'completion',
  'completions',
  'message',
  'messages',
  'body',
  'requestbody',
  'responsebody',
  'content',
  'toolarguments',
  'toolargs',
  'toolresult',
  'toolresults',
  'sourcecode',
  'environment',
  'env',
  'headers',
  'email',
  'emailaddress',
  'phone',
  'phonenumber',
  'customername',
  'accountid',
]);
const CONTENT_KEY_SUFFIXES = Object.freeze([
  'prompt',
  'messages',
  'toolarguments',
  'toolresult',
  'sourcecode',
  'emailaddress',
  'phonenumber',
  'customername',
  'accountid',
]);

function buildPattern(parts: ReadonlyArray<string>, flags = 'u'): RegExp {
  return new RegExp(parts.join(''), flags);
}

const STRONG_SECRET_PATTERNS = Object.freeze([
  buildPattern(['s', 'k-', '(?:proj-)?', '[A-Za-z0-9_-]{24,}']),
  buildPattern(['A', 'K', 'IA', '[A-Z0-9]{16}']),
  buildPattern(['gh', '[pousr]_', '[A-Za-z0-9]{24,}']),
  buildPattern(['xox', '[abprs]-', '[A-Za-z0-9-]{20,}']),
  buildPattern(['AI', 'za', '[A-Za-z0-9_-]{24,}']),
  buildPattern(['ey', 'J[A-Za-z0-9_-]{10,}\\.[A-Za-z0-9_-]{10,}\\.[A-Za-z0-9_-]{10,}']),
  buildPattern(['B', 'earer\\s+[A-Za-z0-9._~+/=-]{20,}'], 'iu'),
  buildPattern(['-----BEGIN ', '(?:RSA |DSA |EC |OPENSSH |ENCRYPTED )?', 'PRIVATE KEY-----']),
  buildPattern(['nxl', '_secret_', '[A-Za-z0-9_-]{16,}']),
]);

function sanitizePath(path: ReadonlyArray<PropertyKey>): ReadonlyArray<string | number> {
  return path.map((segment) => {
    if (typeof segment === 'number') {
      return segment;
    }
    if (typeof segment === 'string' && SAFE_PATH_SEGMENT.test(segment)) {
      return segment;
    }
    return '<redacted-key>';
  });
}

function createMutableSummary(): MutableSummary {
  return {
    credentialFields: 0n,
    contentFields: 0n,
    nonCanonicalFields: 0n,
    optionalIdentifiers: 0n,
    keysScanned: 0n,
    stringValuesScanned: 0n,
    entropyOnlyCandidates: 0n,
  };
}

function buildSummary(
  state: MutableSummary,
  identifierMode: RedactionIdentifierPolicy['mode'],
): RedactionSummary {
  return Object.freeze({
    policyVersion: REDACTION_POLICY_VERSION,
    identifierMode,
    removed: Object.freeze({
      credentialFields: state.credentialFields,
      contentFields: state.contentFields,
      nonCanonicalFields: state.nonCanonicalFields,
      optionalIdentifiers: state.optionalIdentifiers,
    }),
    scanned: Object.freeze({
      keys: state.keysScanned,
      stringValues: state.stringValuesScanned,
    }),
    warnings: Object.freeze({
      entropyOnlyCandidates: state.entropyOnlyCandidates,
    }),
  });
}

export function serializeRedactionSummary(summary: RedactionSummary): RedactionSummaryJson {
  return {
    policyVersion: summary.policyVersion,
    identifierMode: summary.identifierMode,
    removed: {
      credentialFields: serializeNonNegativeInteger(summary.removed.credentialFields),
      contentFields: serializeNonNegativeInteger(summary.removed.contentFields),
      nonCanonicalFields: serializeNonNegativeInteger(summary.removed.nonCanonicalFields),
      optionalIdentifiers: serializeNonNegativeInteger(summary.removed.optionalIdentifiers),
    },
    scanned: {
      keys: serializeNonNegativeInteger(summary.scanned.keys),
      stringValues: serializeNonNegativeInteger(summary.scanned.stringValues),
    },
    warnings: {
      entropyOnlyCandidates: serializeNonNegativeInteger(summary.warnings.entropyOnlyCandidates),
    },
  };
}

function normalizedKey(key: string): string {
  return key.replace(/[^a-z0-9]/giu, '').toLowerCase();
}

function classifyRemovedKey(key: string): RemovalCategory {
  const normalized = normalizedKey(key);
  if (
    CREDENTIAL_KEY_NAMES.has(normalized) ||
    CREDENTIAL_KEY_SUFFIXES.some((suffix) => normalized.endsWith(suffix))
  ) {
    return 'credential';
  }
  if (
    CONTENT_KEY_NAMES.has(normalized) ||
    CONTENT_KEY_SUFFIXES.some((suffix) => normalized.endsWith(suffix))
  ) {
    return 'content';
  }
  return 'noncanonical';
}

function incrementRemoval(state: MutableSummary, category: RemovalCategory): void {
  switch (category) {
    case 'credential':
      state.credentialFields += 1n;
      break;
    case 'content':
      state.contentFields += 1n;
      break;
    case 'noncanonical':
      state.nonCanonicalFields += 1n;
      break;
  }
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return false;
  }
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function readDataProperty(
  record: Record<string, unknown>,
  key: string,
  path: ReadonlyArray<PropertyKey>,
): { readonly present: false } | { readonly present: true; readonly value: unknown } {
  const descriptor = Object.getOwnPropertyDescriptor(record, key);
  if (descriptor === undefined || !descriptor.enumerable) {
    return { present: false };
  }
  if (!('value' in descriptor)) {
    throw new RedactionAbort(
      REDACTION_FAILURE_CODES.unsafeInput,
      'security',
      'Input contains an accessor where a data property is required.',
      path,
    );
  }
  return { present: true, value: descriptor.value };
}

function selectFields(
  value: unknown,
  allowedFields: ReadonlyArray<string>,
  state: MutableSummary,
  path: ReadonlyArray<PropertyKey>,
): unknown {
  if (!isPlainRecord(value)) {
    if (value !== null && typeof value === 'object') {
      throw new RedactionAbort(
        REDACTION_FAILURE_CODES.unsafeInput,
        'security',
        'Input contains a non-JSON object.',
        path,
      );
    }
    return value;
  }

  const allowed = new Set(allowedFields);
  for (const key of Object.keys(value)) {
    if (PROHIBITED_OBJECT_KEYS.has(key)) {
      throw new RedactionAbort(
        REDACTION_FAILURE_CODES.unsafeInput,
        'security',
        'Input contains a prohibited object key.',
        [...path, key],
      );
    }
    if (!allowed.has(key)) {
      incrementRemoval(state, classifyRemovedKey(key));
    }
  }

  const selected: Record<string, unknown> = {};
  for (const key of allowedFields) {
    const property = readDataProperty(value, key, [...path, key]);
    if (property.present) {
      selected[key] = property.value;
    }
  }
  return selected;
}

function assertExtensionBudget(state: { items: number }, path: ReadonlyArray<PropertyKey>): void {
  state.items += 1;
  if (state.items > TRACE_LIMITS.extensionItems) {
    throw new RedactionAbort(
      REDACTION_FAILURE_CODES.unsafeInput,
      'security',
      'Extensions exceed the supported item limit.',
      path,
    );
  }
}

function sanitizeExtensionValue(
  value: unknown,
  state: MutableSummary,
  budget: { items: number },
  path: ReadonlyArray<PropertyKey>,
  depth: number,
): unknown {
  assertExtensionBudget(budget, path);
  if (depth > TRACE_LIMITS.extensionDepth) {
    throw new RedactionAbort(
      REDACTION_FAILURE_CODES.unsafeInput,
      'security',
      'Extensions exceed the supported depth limit.',
      path,
    );
  }

  if (typeof value === 'string') {
    if (Buffer.byteLength(value, 'utf8') > TRACE_LIMITS.extensionStringBytes) {
      throw new RedactionAbort(
        REDACTION_FAILURE_CODES.unsafeInput,
        'security',
        'An extension string exceeds the supported byte limit.',
        path,
      );
    }
    return value;
  }
  if (
    value === null ||
    typeof value === 'boolean' ||
    (typeof value === 'number' && Number.isFinite(value))
  ) {
    return value;
  }
  if (Array.isArray(value)) {
    const keys = Object.keys(value);
    if (keys.some((key) => !/^(?:0|[1-9]\d*)$/u.test(key))) {
      throw new RedactionAbort(
        REDACTION_FAILURE_CODES.unsafeInput,
        'security',
        'Extension arrays must not contain named properties.',
        path,
      );
    }
    const output: unknown[] = [];
    for (let index = 0; index < value.length; index += 1) {
      const property = readDataProperty(
        value as unknown as Record<string, unknown>,
        String(index),
        [...path, index],
      );
      if (!property.present) {
        throw new RedactionAbort(
          REDACTION_FAILURE_CODES.unsafeInput,
          'security',
          'Extension arrays must not contain sparse entries.',
          [...path, index],
        );
      }
      output.push(
        sanitizeExtensionValue(property.value, state, budget, [...path, index], depth + 1),
      );
    }
    return output;
  }
  if (!isPlainRecord(value)) {
    throw new RedactionAbort(
      REDACTION_FAILURE_CODES.unsafeInput,
      'security',
      'Extensions must contain JSON-compatible values only.',
      path,
    );
  }

  const output: Record<string, unknown> = {};
  for (const key of Object.keys(value).sort()) {
    if (PROHIBITED_OBJECT_KEYS.has(key)) {
      throw new RedactionAbort(
        REDACTION_FAILURE_CODES.unsafeInput,
        'security',
        'Input contains a prohibited object key.',
        [...path, key],
      );
    }
    if (Buffer.byteLength(key, 'utf8') > TRACE_LIMITS.extensionKeyBytes) {
      throw new RedactionAbort(
        REDACTION_FAILURE_CODES.unsafeInput,
        'security',
        'An extension key exceeds the supported byte limit.',
        [...path, key],
      );
    }
    const category = classifyRemovedKey(key);
    if (category !== 'noncanonical') {
      incrementRemoval(state, category);
      continue;
    }
    const property = readDataProperty(value, key, [...path, key]);
    if (property.present) {
      output[key] = sanitizeExtensionValue(
        property.value,
        state,
        budget,
        [...path, key],
        depth + 1,
      );
    }
  }
  return output;
}

function sanitizeExtensions(
  value: unknown,
  state: MutableSummary,
  path: ReadonlyArray<PropertyKey>,
): unknown {
  if (!isPlainRecord(value)) {
    if (value !== null && typeof value === 'object') {
      throw new RedactionAbort(
        REDACTION_FAILURE_CODES.unsafeInput,
        'security',
        'Extensions must be a JSON object.',
        path,
      );
    }
    return value;
  }

  const budget = { items: 0 };
  const output: Record<string, unknown> = {};
  for (const key of Object.keys(value).sort()) {
    if (PROHIBITED_OBJECT_KEYS.has(key)) {
      throw new RedactionAbort(
        REDACTION_FAILURE_CODES.unsafeInput,
        'security',
        'Input contains a prohibited object key.',
        [...path, key],
      );
    }
    if (Buffer.byteLength(key, 'utf8') > TRACE_LIMITS.extensionKeyBytes) {
      throw new RedactionAbort(
        REDACTION_FAILURE_CODES.unsafeInput,
        'security',
        'An extension key exceeds the supported byte limit.',
        [...path, key],
      );
    }
    const category = classifyRemovedKey(key);
    if (category !== 'noncanonical') {
      incrementRemoval(state, category);
      continue;
    }
    const property = readDataProperty(value, key, [...path, key]);
    if (property.present) {
      output[key] = sanitizeExtensionValue(property.value, state, budget, [...path, key], 0);
    }
  }
  return output;
}

function structurallyFilter(input: unknown, state: MutableSummary): Record<string, unknown> {
  if (!isPlainRecord(input)) {
    throw new RedactionAbort(
      REDACTION_FAILURE_CODES.invalidInput,
      'input',
      'Redaction input must be a parsed JSON object.',
    );
  }

  const filtered = selectFields(input, ROOT_FIELDS, state, []);
  if (!isPlainRecord(filtered)) {
    throw new RedactionAbort(
      REDACTION_FAILURE_CODES.invalidInput,
      'input',
      'Redaction input must be a parsed JSON object.',
    );
  }

  if ('source' in filtered) {
    filtered.source = selectFields(filtered.source, SOURCE_FIELDS, state, ['source']);
  }

  if ('payload' in filtered) {
    const eventType = typeof filtered.eventType === 'string' ? filtered.eventType : '';
    const payloadFields = PAYLOAD_FIELDS[eventType] ?? [];
    filtered.payload = selectFields(filtered.payload, payloadFields, state, ['payload']);
    if (isPlainRecord(filtered.payload)) {
      for (const arrayField of PAYLOAD_ARRAY_FIELDS[eventType] ?? []) {
        if (arrayField in filtered.payload && Array.isArray(filtered.payload[arrayField])) {
          filtered.payload[arrayField] = sanitizeExtensionValue(
            filtered.payload[arrayField],
            state,
            { items: 0 },
            ['payload', arrayField],
            0,
          );
        }
      }
    }
    if (eventType === 'outcome.recorded' && isPlainRecord(filtered.payload)) {
      if ('grader' in filtered.payload) {
        filtered.payload.grader = selectFields(filtered.payload.grader, GRADER_FIELDS, state, [
          'payload',
          'grader',
        ]);
      }
    }
  }

  if ('extensions' in filtered) {
    filtered.extensions = sanitizeExtensions(filtered.extensions, state, ['extensions']);
  }

  return filtered;
}

function applyIdentifierPolicy(
  event: Record<string, unknown>,
  policy: RedactionIdentifierPolicy,
  state: MutableSummary,
): void {
  switch (policy.mode) {
    case 'preserve-correlation':
      return;
    case 'remove-optional-correlation':
      for (const key of ['taskId', 'executionId', 'parentExecutionId'] as const) {
        if (event[key] !== null && event[key] !== undefined) {
          event[key] = null;
          state.optionalIdentifiers += 1n;
        }
      }
      return;
    case 'keyed-pseudonymization':
      throw new RedactionAbort(
        REDACTION_FAILURE_CODES.pseudonymizationUnavailable,
        'policy',
        'Keyed pseudonymization is defined but not implemented in this release.',
        ['identifiers'],
      );
    default:
      throw new RedactionAbort(
        REDACTION_FAILURE_CODES.unsafeInput,
        'policy',
        'Identifier policy is not supported.',
        ['identifiers'],
      );
  }
}

function containsStrongSecret(value: string): boolean {
  return STRONG_SECRET_PATTERNS.some((pattern) => pattern.test(value));
}

function looksHighEntropy(value: string): boolean {
  if (value.length < 40 || /\s/u.test(value)) {
    return false;
  }
  let classes = 0;
  if (/[a-z]/u.test(value)) classes += 1;
  if (/[A-Z]/u.test(value)) classes += 1;
  if (/[0-9]/u.test(value)) classes += 1;
  if (/[^A-Za-z0-9]/u.test(value)) classes += 1;
  return classes >= 3 && new Set(value).size >= 12;
}

function scanForResidualSecrets(value: unknown, state: MutableSummary): void {
  const stack: Array<{
    readonly value: unknown;
    readonly path: ReadonlyArray<PropertyKey>;
  }> = [{ value, path: [] }];

  while (stack.length > 0) {
    const current = stack.pop();
    if (current === undefined) {
      break;
    }
    if (typeof current.value === 'string') {
      state.stringValuesScanned += 1n;
      if (containsStrongSecret(current.value)) {
        throw new RedactionAbort(
          REDACTION_FAILURE_CODES.residualSecret,
          'security',
          'A strong secret pattern remains after structural redaction.',
          current.path,
        );
      }
      if (current.path[0] === 'extensions' && looksHighEntropy(current.value)) {
        state.entropyOnlyCandidates += 1n;
      }
      continue;
    }
    if (current.value === null || typeof current.value !== 'object') {
      continue;
    }
    if (Array.isArray(current.value)) {
      for (let index = current.value.length - 1; index >= 0; index -= 1) {
        stack.push({ value: current.value[index], path: [...current.path, index] });
      }
      continue;
    }
    if (!isPlainRecord(current.value)) {
      throw new RedactionAbort(
        REDACTION_FAILURE_CODES.unsafeInput,
        'security',
        'Sanitized data contains a non-JSON object.',
        current.path,
      );
    }
    const keys = Object.keys(current.value).sort();
    for (let index = keys.length - 1; index >= 0; index -= 1) {
      const key = keys[index];
      if (key === undefined) continue;
      state.keysScanned += 1n;
      if (classifyRemovedKey(key) === 'credential' || containsStrongSecret(key)) {
        throw new RedactionAbort(
          REDACTION_FAILURE_CODES.residualSecret,
          'security',
          'A credential-bearing field remains after structural redaction.',
          [...current.path, key],
        );
      }
      const property = readDataProperty(current.value, key, [...current.path, key]);
      if (property.present) {
        stack.push({ value: property.value, path: [...current.path, key] });
      }
    }
  }
}

function failureFromAbort(
  error: RedactionAbort,
  state: MutableSummary,
  identifierMode: RedactionIdentifierPolicy['mode'],
): RedactionFailure {
  return Object.freeze({
    success: false,
    code: error.code,
    category: error.category,
    message: error.message,
    ...(error.safePath === undefined || error.safePath.length === 0
      ? {}
      : { path: error.safePath }),
    summary: buildSummary(state, identifierMode),
  });
}

export function redactTraceEventJson(
  input: unknown,
  options: RedactionOptions = {},
): RedactionResult {
  const policy = options.identifiers ?? DEFAULT_REDACTION_IDENTIFIER_POLICY;
  const state = createMutableSummary();

  try {
    const filtered = structurallyFilter(input, state);
    applyIdentifierPolicy(filtered, policy, state);
    scanForResidualSecrets(filtered, state);

    const parsed = safeParseTraceEvent(filtered);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      return Object.freeze({
        success: false,
        code: REDACTION_FAILURE_CODES.invalidEvent,
        category: 'schema',
        message: 'Sanitized event does not satisfy the canonical trace schema.',
        ...(firstIssue === undefined || firstIssue.path.length === 0
          ? {}
          : { path: sanitizePath(firstIssue.path) }),
        summary: buildSummary(state, policy.mode),
      });
    }

    const eventJson = serializeTraceEvent(parsed.data);
    return Object.freeze({
      success: true,
      event: parsed.data,
      eventJson,
      eventJsonText: serializeTraceEventJsonText(parsed.data),
      summary: buildSummary(state, policy.mode),
    });
  } catch (error) {
    if (error instanceof RedactionAbort) {
      return failureFromAbort(error, state, policy.mode);
    }
    throw error;
  }
}

export function redactTraceEvent(
  event: TraceEvent,
  options: RedactionOptions = {},
): RedactionResult {
  return redactTraceEventJson(serializeTraceEvent(event), options);
}
