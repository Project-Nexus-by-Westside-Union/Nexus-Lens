export const TRACE_DIAGNOSTIC_CODES = Object.freeze({
  invalidUtf8: 'SYNTAX_INVALID_UTF8',
  invalidJson: 'SYNTAX_INVALID_JSON',
  invalidEvent: 'SCHEMA_INVALID_EVENT',
  mixedTraceVersion: 'SCHEMA_MIXED_TRACE_VERSION',
  prohibitedKey: 'SECURITY_PROHIBITED_KEY',
  fileLimit: 'RESOURCE_FILE_LIMIT',
  lineLimit: 'RESOURCE_LINE_LIMIT',
  depthLimit: 'RESOURCE_DEPTH_LIMIT',
  objectKeyLimit: 'RESOURCE_OBJECT_KEY_LIMIT',
  eventItemLimit: 'RESOURCE_EVENT_ITEM_LIMIT',
  stringLimit: 'RESOURCE_STRING_LIMIT',
  diagnosticLimit: 'RESOURCE_DIAGNOSTIC_LIMIT',
  eventIndexLimit: 'RESOURCE_EVENT_INDEX_LIMIT',
  identicalDuplicate: 'DUPLICATE_IDENTICAL_EVENT',
  conflictingDuplicate: 'DUPLICATE_CONFLICTING_EVENT',
} as const);

export type TraceDiagnosticCode =
  (typeof TRACE_DIAGNOSTIC_CODES)[keyof typeof TRACE_DIAGNOSTIC_CODES];
export type TraceDiagnosticSeverity = 'info' | 'warning' | 'error';
export type TraceDiagnosticCategory = 'syntax' | 'schema' | 'security' | 'resource' | 'duplicate';
export type TraceDiagnosticPath = ReadonlyArray<string | number>;

export interface TraceDiagnostic {
  readonly code: TraceDiagnosticCode;
  readonly severity: TraceDiagnosticSeverity;
  readonly category: TraceDiagnosticCategory;
  readonly message: string;
  readonly line?: number;
  readonly path?: TraceDiagnosticPath;
}
