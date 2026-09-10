export const STANDARD_RULE_ERROR_CODES = Object.freeze({
  configurationInvalid: 'STANDARD_RULE_CONFIGURATION_INVALID',
  finalized: 'STANDARD_RULE_SET_FINALIZED',
  resourceLimit: 'STANDARD_RULE_RESOURCE_LIMIT',
} as const);

export type StandardRuleErrorCode =
  (typeof STANDARD_RULE_ERROR_CODES)[keyof typeof STANDARD_RULE_ERROR_CODES];

export class StandardRuleError extends Error {
  readonly code: StandardRuleErrorCode;
  readonly category: 'configuration' | 'resource' | 'state';

  constructor(
    code: StandardRuleErrorCode,
    category: 'configuration' | 'resource' | 'state',
    message: string,
  ) {
    super(message);
    this.name = 'StandardRuleError';
    this.code = code;
    this.category = category;
  }
}
