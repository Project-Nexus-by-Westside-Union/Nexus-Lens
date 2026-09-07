export const REPORT_MODEL_LIMITS = Object.freeze({
  textBytes: 4_096,
  shortTextBytes: 512,
  numericStringBytes: 128,
  exactDecimalScale: 128n,
  metricLabels: 16,
  metrics: 100_000,
  findings: 4_096,
  limitations: 4_096,
  evidenceReferences: 256,
  findingLimitationReferences: 64,
  impactLimitations: 64,
  ruleSets: 256,
  ruleParameters: 4_096,
} as const);

export type ReportModelLimits = typeof REPORT_MODEL_LIMITS;
