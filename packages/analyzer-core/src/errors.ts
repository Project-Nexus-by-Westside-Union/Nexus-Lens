export const ANALYZER_ERROR_CODES = Object.freeze({
  alreadyFinalized: 'ANALYZER_ALREADY_FINALIZED',
  emptyInput: 'ANALYZER_EMPTY_INPUT',
  metricLimit: 'ANALYZER_METRIC_LIMIT',
  mixedTraceSchema: 'ANALYZER_MIXED_TRACE_SCHEMA',
  numericLimit: 'ANALYZER_NUMERIC_LIMIT',
  redactionPolicyMismatch: 'ANALYZER_REDACTION_POLICY_MISMATCH',
  resourceLimit: 'ANALYZER_RESOURCE_LIMIT',
  ruleConfigurationMismatch: 'ANALYZER_RULE_CONFIGURATION_MISMATCH',
  ruleOutputInvalid: 'ANALYZER_RULE_OUTPUT_INVALID',
} as const);

export type AnalyzerErrorCode = (typeof ANALYZER_ERROR_CODES)[keyof typeof ANALYZER_ERROR_CODES];

export type AnalyzerErrorCategory = 'analysis' | 'input' | 'policy' | 'resource';

export class AnalyzerError extends Error {
  readonly code: AnalyzerErrorCode;
  readonly category: AnalyzerErrorCategory;

  constructor(code: AnalyzerErrorCode, category: AnalyzerErrorCategory, message: string) {
    super(message);
    this.name = 'AnalyzerError';
    this.code = code;
    this.category = category;
  }
}
