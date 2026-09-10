import { DEFAULT_ANALYZER_CONFIGURATION } from '@nexus-lens/analyzer-core';
import {
  parseAnalyzerConfiguration,
  serializeAnalyzerConfiguration,
  type AnalyzerConfiguration,
  type RuleParameter,
} from '@nexus-lens/report-model';

import {
  STANDARD_RULE_IDS,
  STANDARD_RULE_PARAMETER_IDS,
  type StandardRuleId,
} from './contracts.js';
import { STANDARD_RULE_ERROR_CODES, StandardRuleError } from './errors.js';

export interface StandardRuleThresholds {
  readonly toolSchemaMinimumShare: {
    readonly numerator: bigint;
    readonly denominator: bigint;
  };
  readonly toolSchemaMinimumUnits: bigint;
  readonly pollingMinimumCalls: bigint;
  readonly retryMinimumCount: bigint;
  readonly fallbackMinimumCount: bigint;
}

export interface StandardAnalyzerConfigurationOptions {
  readonly enabledRuleIds?: readonly StandardRuleId[];
  readonly ruleParameters?: readonly RuleParameter[];
  readonly limits?: Partial<AnalyzerConfiguration['limits']>;
}

const DEFAULT_THRESHOLDS: StandardRuleThresholds = Object.freeze({
  toolSchemaMinimumShare: Object.freeze({ numerator: 1n, denominator: 4n }),
  toolSchemaMinimumUnits: 10_000n,
  pollingMinimumCalls: 3n,
  retryMinimumCount: 3n,
  fallbackMinimumCount: 2n,
});

function configurationError(message: string): StandardRuleError {
  return new StandardRuleError(
    STANDARD_RULE_ERROR_CODES.configurationInvalid,
    'configuration',
    message,
  );
}

function assertCountParameter(parameter: RuleParameter, minimum: bigint, maximum: bigint): bigint {
  if (
    parameter.value.kind !== 'count' ||
    parameter.value.value < minimum ||
    parameter.value.value > maximum
  ) {
    throw configurationError(
      `Parameter ${parameter.parameterId} must be a count from ${minimum} through ${maximum}.`,
    );
  }
  return parameter.value.value;
}

export function createStandardAnalyzerConfiguration(
  options: StandardAnalyzerConfigurationOptions = {},
): AnalyzerConfiguration {
  return parseAnalyzerConfiguration(
    serializeAnalyzerConfiguration({
      ...DEFAULT_ANALYZER_CONFIGURATION,
      enabledRuleIds: [...(options.enabledRuleIds ?? STANDARD_RULE_IDS)],
      ruleParameters: [...(options.ruleParameters ?? [])],
      limits: { ...DEFAULT_ANALYZER_CONFIGURATION.limits, ...options.limits },
    }),
  );
}

export function resolveStandardRuleThresholds(
  configuration: AnalyzerConfiguration,
): StandardRuleThresholds {
  const enabled = new Set(configuration.enabledRuleIds);
  for (const ruleId of enabled) {
    if (!STANDARD_RULE_IDS.includes(ruleId as StandardRuleId)) {
      throw configurationError('Standard rule configuration contains an unknown rule identifier.');
    }
  }

  let toolSchemaMinimumShare = DEFAULT_THRESHOLDS.toolSchemaMinimumShare;
  let toolSchemaMinimumUnits = DEFAULT_THRESHOLDS.toolSchemaMinimumUnits;
  let pollingMinimumCalls = DEFAULT_THRESHOLDS.pollingMinimumCalls;
  let retryMinimumCount = DEFAULT_THRESHOLDS.retryMinimumCount;
  let fallbackMinimumCount = DEFAULT_THRESHOLDS.fallbackMinimumCount;

  for (const parameter of configuration.ruleParameters) {
    switch (`${parameter.ruleId}\u0000${parameter.parameterId}`) {
      case `context.tool_schema_dominance\u0000${STANDARD_RULE_PARAMETER_IDS.toolSchemaMinimumShare}`:
        if (
          parameter.value.kind !== 'ratio' ||
          parameter.value.numerator <= 0n ||
          parameter.value.numerator * 100n < parameter.value.denominator ||
          parameter.value.numerator > parameter.value.denominator ||
          parameter.value.denominator > 1_000_000n
        ) {
          throw configurationError(
            'Parameter minimum_share must be a ratio from 1/100 through 1 with a bounded denominator.',
          );
        }
        toolSchemaMinimumShare = {
          numerator: parameter.value.numerator,
          denominator: parameter.value.denominator,
        };
        break;
      case `context.tool_schema_dominance\u0000${STANDARD_RULE_PARAMETER_IDS.toolSchemaMinimumUnits}`:
        if (
          parameter.value.kind !== 'units' ||
          parameter.value.value < 1n ||
          parameter.value.value > 1_000_000_000n
        ) {
          throw configurationError(
            'Parameter minimum_tool_schema_units must be units from 1 through 1000000000.',
          );
        }
        toolSchemaMinimumUnits = parameter.value.value;
        break;
      case `workflow.model_mediated_polling\u0000${STANDARD_RULE_PARAMETER_IDS.pollingMinimumCalls}`:
        pollingMinimumCalls = assertCountParameter(parameter, 2n, 100n);
        break;
      case `reliability.retry_loop\u0000${STANDARD_RULE_PARAMETER_IDS.retryMinimumCount}`:
        retryMinimumCount = assertCountParameter(parameter, 2n, 100n);
        break;
      case `reliability.fallback_thrashing\u0000${STANDARD_RULE_PARAMETER_IDS.fallbackMinimumCount}`:
        fallbackMinimumCount = assertCountParameter(parameter, 2n, 100n);
        break;
      default:
        throw configurationError('Standard rule configuration contains an unknown parameter.');
    }
  }

  return Object.freeze({
    toolSchemaMinimumShare: Object.freeze(toolSchemaMinimumShare),
    toolSchemaMinimumUnits,
    pollingMinimumCalls,
    retryMinimumCount,
    fallbackMinimumCount,
  });
}
