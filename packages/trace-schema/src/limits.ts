export const TRACE_LIMITS = Object.freeze({
  idBytes: 128,
  enumNameBytes: 128,
  versionBytes: 256,
  reasonBytes: 256,
  diagnosticSourceBytes: 1_024,
  numericStringBytes: 128,
  extensionKeyBytes: 128,
  extensionStringBytes: 65_536,
  extensionDepth: 32,
  extensionItems: 4_096,
  evidenceReferences: 256,
  categoricalLabels: 64,
} as const);

export type TraceLimits = typeof TRACE_LIMITS;
