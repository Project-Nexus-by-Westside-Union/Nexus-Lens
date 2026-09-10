export interface StandardRuleResourceLimits {
  readonly maxStateGroups: number;
  readonly maxEvidenceReferences: number;
}

export const DEFAULT_STANDARD_RULE_RESOURCE_LIMITS: StandardRuleResourceLimits = Object.freeze({
  maxStateGroups: 100_000,
  maxEvidenceReferences: 250_000,
});

function requirePositiveSafeInteger(name: keyof StandardRuleResourceLimits, value: number): void {
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new RangeError(`${name} must be a positive safe integer.`);
  }
  if (value > DEFAULT_STANDARD_RULE_RESOURCE_LIMITS[name]) {
    throw new RangeError(
      `${name} must not exceed the hard maximum ${DEFAULT_STANDARD_RULE_RESOURCE_LIMITS[name]}.`,
    );
  }
}

export function resolveStandardRuleResourceLimits(
  overrides: Partial<StandardRuleResourceLimits> = {},
): StandardRuleResourceLimits {
  const resolved = Object.freeze({ ...DEFAULT_STANDARD_RULE_RESOURCE_LIMITS, ...overrides });
  for (const [name, value] of Object.entries(resolved) as Array<
    [keyof StandardRuleResourceLimits, number]
  >) {
    requirePositiveSafeInteger(name, value);
  }
  return resolved;
}
