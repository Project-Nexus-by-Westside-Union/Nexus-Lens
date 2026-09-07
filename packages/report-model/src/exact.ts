import { REPORT_MODEL_LIMITS } from './limits.js';

const SIGNED_INTEGER_PATTERN = /^(0|-?[1-9]\d*)$/u;

function assertNumericStringSize(value: string): void {
  if (Buffer.byteLength(value, 'utf8') > REPORT_MODEL_LIMITS.numericStringBytes) {
    throw new RangeError(
      `Numeric string exceeds ${REPORT_MODEL_LIMITS.numericStringBytes} UTF-8 bytes.`,
    );
  }
}

export function isCanonicalSignedIntegerString(value: string): boolean {
  return (
    Buffer.byteLength(value, 'utf8') <= REPORT_MODEL_LIMITS.numericStringBytes &&
    SIGNED_INTEGER_PATTERN.test(value)
  );
}

export function parseSignedInteger(value: string): bigint {
  assertNumericStringSize(value);
  if (!SIGNED_INTEGER_PATTERN.test(value)) {
    throw new TypeError('Expected a canonical signed decimal integer string.');
  }
  return BigInt(value);
}

export function serializeSignedInteger(value: bigint): string {
  const serialized = value.toString(10);
  assertNumericStringSize(serialized);
  return serialized;
}

export interface ExactDecimalValue {
  readonly significand: bigint;
  readonly scale: bigint;
  readonly unit: string;
}

export interface RationalValue {
  readonly numerator: bigint;
  readonly denominator: bigint;
}

export function createRational(numerator: bigint, denominator: bigint): RationalValue {
  if (numerator < 0n) {
    throw new RangeError('Rational numerator must be non-negative.');
  }
  if (denominator <= 0n) {
    throw new RangeError('Rational denominator must be positive.');
  }
  return Object.freeze({ numerator, denominator });
}

export function createExactDecimal(
  significand: bigint,
  scale: bigint,
  unit: string,
): ExactDecimalValue {
  if (scale < 0n || scale > REPORT_MODEL_LIMITS.exactDecimalScale) {
    throw new RangeError(
      `Exact-decimal scale must be between 0 and ${REPORT_MODEL_LIMITS.exactDecimalScale}.`,
    );
  }
  return Object.freeze({ significand, scale, unit });
}
