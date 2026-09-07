export interface AnalyzerResourceLimits {
  readonly maxEvents: number;
  readonly maxTraces: number;
  readonly maxSessions: number;
  readonly maxTasks: number;
  readonly maxExecutions: number;
  readonly maxToolCalls: number;
  readonly maxResults: number;
  readonly maxRequestGroups: number;
  readonly maxOutcomeGroups: number;
  readonly maxCostGroups: number;
  readonly maxDurationSamples: number;
}

export const DEFAULT_ANALYZER_RESOURCE_LIMITS: AnalyzerResourceLimits = Object.freeze({
  maxEvents: 250_000,
  maxTraces: 1_024,
  maxSessions: 250_000,
  maxTasks: 250_000,
  maxExecutions: 250_000,
  maxToolCalls: 250_000,
  maxResults: 250_000,
  maxRequestGroups: 4_096,
  maxOutcomeGroups: 4_096,
  maxCostGroups: 16_384,
  maxDurationSamples: 750_000,
});

function requirePositiveSafeInteger(name: keyof AnalyzerResourceLimits, value: number): void {
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new RangeError(`${name} must be a positive safe integer.`);
  }
}

export function resolveAnalyzerResourceLimits(
  overrides: Partial<AnalyzerResourceLimits> = {},
): AnalyzerResourceLimits {
  const resolved = Object.freeze({ ...DEFAULT_ANALYZER_RESOURCE_LIMITS, ...overrides });
  for (const [name, value] of Object.entries(resolved) as Array<
    [keyof AnalyzerResourceLimits, number]
  >) {
    requirePositiveSafeInteger(name, value);
    if (value > DEFAULT_ANALYZER_RESOURCE_LIMITS[name]) {
      throw new RangeError(
        `${name} must not exceed the hard maximum ${DEFAULT_ANALYZER_RESOURCE_LIMITS[name]}.`,
      );
    }
  }
  return resolved;
}
