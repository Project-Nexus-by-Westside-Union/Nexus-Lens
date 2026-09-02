import { TRACE_LIMITS } from './limits.js';

const NON_NEGATIVE_INTEGER_PATTERN = /^(0|[1-9]\d*)$/u;
const EXACT_DECIMAL_PATTERN = /^(-?)(0|[1-9]\d*)(?:\.(\d+))?$/u;

export interface ExactDecimal {
  readonly significand: bigint;
  readonly scale: number;
}

function assertNumericStringSize(value: string): void {
  if (Buffer.byteLength(value, 'utf8') > TRACE_LIMITS.numericStringBytes) {
    throw new RangeError(`Numeric string exceeds ${TRACE_LIMITS.numericStringBytes} UTF-8 bytes.`);
  }
}

export function isCanonicalNonNegativeIntegerString(value: string): boolean {
  return (
    Buffer.byteLength(value, 'utf8') <= TRACE_LIMITS.numericStringBytes &&
    NON_NEGATIVE_INTEGER_PATTERN.test(value)
  );
}

export function parseNonNegativeInteger(value: string): bigint {
  assertNumericStringSize(value);
  if (!NON_NEGATIVE_INTEGER_PATTERN.test(value)) {
    throw new TypeError('Expected a canonical non-negative decimal integer string.');
  }

  return BigInt(value);
}

export function serializeNonNegativeInteger(value: bigint): string {
  if (value < 0n) {
    throw new RangeError('Expected a non-negative bigint.');
  }

  const serialized = value.toString(10);
  assertNumericStringSize(serialized);
  return serialized;
}

export function isCanonicalExactDecimalString(value: string): boolean {
  if (Buffer.byteLength(value, 'utf8') > TRACE_LIMITS.numericStringBytes) {
    return false;
  }

  const match = EXACT_DECIMAL_PATTERN.exec(value);
  if (match === null) {
    return false;
  }

  return !(match[1] === '-' && /^0(?:\.0+)?$/u.test(value.slice(1)));
}

export function parseExactDecimal(value: string): ExactDecimal {
  assertNumericStringSize(value);
  const match = EXACT_DECIMAL_PATTERN.exec(value);
  if (match === null || (match[1] === '-' && /^0(?:\.0+)?$/u.test(value.slice(1)))) {
    throw new TypeError('Expected a canonical exact decimal string.');
  }

  const sign = match[1] === '-' ? -1n : 1n;
  const integerPart = match[2];
  const fractionalPart = match[3] ?? '';
  const digits = `${integerPart}${fractionalPart}`;

  return Object.freeze({
    significand: sign * BigInt(digits),
    scale: fractionalPart.length,
  });
}

export function serializeExactDecimal(value: ExactDecimal): string {
  if (!Number.isSafeInteger(value.scale) || value.scale < 0) {
    throw new RangeError('Exact decimal scale must be a non-negative safe integer.');
  }

  const negative = value.significand < 0n;
  const absoluteDigits = (negative ? -value.significand : value.significand).toString(10);
  let serialized: string;

  if (value.scale === 0) {
    serialized = `${negative ? '-' : ''}${absoluteDigits}`;
  } else {
    const padded = absoluteDigits.padStart(value.scale + 1, '0');
    const splitAt = padded.length - value.scale;
    serialized = `${negative ? '-' : ''}${padded.slice(0, splitAt)}.${padded.slice(splitAt)}`;
  }

  if (value.significand === 0n && negative) {
    throw new RangeError('Negative zero is not canonical.');
  }

  assertNumericStringSize(serialized);
  return serialized;
}

export function isExactDecimalBetweenZeroAndOne(value: string): boolean {
  if (!isCanonicalExactDecimalString(value)) {
    return false;
  }

  const parsed = parseExactDecimal(value);
  if (parsed.significand < 0n) {
    return false;
  }

  return parsed.significand <= 10n ** BigInt(parsed.scale);
}
