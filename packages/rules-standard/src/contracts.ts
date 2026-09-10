import type { MetricValue } from '@nexus-lens/report-model';

export const STANDARD_RULE_SET_VERSION = 'lens.rules.standard.v0.1';
export const STANDARD_RULE_VERSION = '0.1.0';

export const STANDARD_RULE_IDS = Object.freeze([
  'context.tool_schema_dominance',
  'observability.missing_outcome',
  'observability.unpriced_usage',
  'reliability.fallback_thrashing',
  'reliability.retry_loop',
  'workflow.model_mediated_polling',
] as const);

export type StandardRuleId = (typeof STANDARD_RULE_IDS)[number];

export const STANDARD_RULE_PARAMETER_IDS = Object.freeze({
  toolSchemaMinimumShare: 'minimum_share',
  toolSchemaMinimumUnits: 'minimum_tool_schema_units',
  pollingMinimumCalls: 'minimum_polls',
  retryMinimumCount: 'minimum_retries',
  fallbackMinimumCount: 'minimum_fallbacks',
} as const);

export interface StandardRuleParameterDescriptor {
  readonly parameterId: string;
  readonly defaultValue: MetricValue;
  readonly minimumValue: MetricValue;
  readonly maximumValue: MetricValue;
}

export interface StandardRuleDescriptor {
  readonly ruleId: StandardRuleId;
  readonly ruleVersion: typeof STANDARD_RULE_VERSION;
  readonly severity: 'info' | 'low' | 'medium' | 'high';
  readonly orderDependent: boolean;
  readonly requiredEvidence: readonly string[];
  readonly parameters: readonly StandardRuleParameterDescriptor[];
}

const count = (value: bigint): MetricValue => ({ kind: 'count', value });
const units = (value: bigint): MetricValue => ({ kind: 'units', value });
const ratio = (numerator: bigint, denominator: bigint): MetricValue => ({
  kind: 'ratio',
  numerator,
  denominator,
});

export const STANDARD_RULE_DESCRIPTORS: readonly StandardRuleDescriptor[] = Object.freeze([
  Object.freeze({
    ruleId: 'context.tool_schema_dominance',
    ruleVersion: STANDARD_RULE_VERSION,
    severity: 'low',
    orderDependent: true,
    requiredEvidence: Object.freeze(['context.measured', 'tool.catalog_loaded']),
    parameters: Object.freeze([
      Object.freeze({
        parameterId: STANDARD_RULE_PARAMETER_IDS.toolSchemaMinimumShare,
        defaultValue: ratio(1n, 4n),
        minimumValue: ratio(1n, 100n),
        maximumValue: ratio(1n, 1n),
      }),
      Object.freeze({
        parameterId: STANDARD_RULE_PARAMETER_IDS.toolSchemaMinimumUnits,
        defaultValue: units(10_000n),
        minimumValue: units(1n),
        maximumValue: units(1_000_000_000n),
      }),
    ]),
  }),
  Object.freeze({
    ruleId: 'observability.missing_outcome',
    ruleVersion: STANDARD_RULE_VERSION,
    severity: 'info',
    orderDependent: false,
    requiredEvidence: Object.freeze(['execution.completed', 'task.completed']),
    parameters: Object.freeze([]),
  }),
  Object.freeze({
    ruleId: 'observability.unpriced_usage',
    ruleVersion: STANDARD_RULE_VERSION,
    severity: 'medium',
    orderDependent: false,
    requiredEvidence: Object.freeze(['request.completed', 'request.failed']),
    parameters: Object.freeze([]),
  }),
  Object.freeze({
    ruleId: 'reliability.fallback_thrashing',
    ruleVersion: STANDARD_RULE_VERSION,
    severity: 'high',
    orderDependent: true,
    requiredEvidence: Object.freeze(['fallback.completed', 'fallback.started', 'result.accepted']),
    parameters: Object.freeze([
      Object.freeze({
        parameterId: STANDARD_RULE_PARAMETER_IDS.fallbackMinimumCount,
        defaultValue: count(2n),
        minimumValue: count(2n),
        maximumValue: count(100n),
      }),
    ]),
  }),
  Object.freeze({
    ruleId: 'reliability.retry_loop',
    ruleVersion: STANDARD_RULE_VERSION,
    severity: 'high',
    orderDependent: false,
    requiredEvidence: Object.freeze(['retry.started']),
    parameters: Object.freeze([
      Object.freeze({
        parameterId: STANDARD_RULE_PARAMETER_IDS.retryMinimumCount,
        defaultValue: count(3n),
        minimumValue: count(2n),
        maximumValue: count(100n),
      }),
    ]),
  }),
  Object.freeze({
    ruleId: 'workflow.model_mediated_polling',
    ruleVersion: STANDARD_RULE_VERSION,
    severity: 'medium',
    orderDependent: true,
    requiredEvidence: Object.freeze(['request.completed', 'request.failed', 'tool.call_completed']),
    parameters: Object.freeze([
      Object.freeze({
        parameterId: STANDARD_RULE_PARAMETER_IDS.pollingMinimumCalls,
        defaultValue: count(3n),
        minimumValue: count(2n),
        maximumValue: count(100n),
      }),
    ]),
  }),
]);
