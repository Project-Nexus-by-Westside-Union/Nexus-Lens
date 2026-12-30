import type { AvailableMetricValue, RationalValue } from '@nexus-lens/report-model';

export function gcd(left: bigint, right: bigint): bigint {
  let a = left < 0n ? -left : left;
  let b = right < 0n ? -right : right;
  while (b !== 0n) {
    const remainder = a % b;
    a = b;
    b = remainder;
  }
  return a === 0n ? 1n : a;
}

export function reduceRational(numerator: bigint, denominator: bigint): RationalValue {
  if (denominator <= 0n) {
    throw new RangeError('Rational denominator must be positive.');
  }
  if (numerator < 0n) {
    throw new RangeError('Rational numerator must be non-negative.');
  }
  if (numerator === 0n) {
    return Object.freeze({ numerator: 0n, denominator: 1n });
  }
  const divisor = gcd(numerator, denominator);
  return Object.freeze({ numerator: numerator / divisor, denominator: denominator / divisor });
}

export function addRationals(left: RationalValue, right: RationalValue): RationalValue {
  const divisor = gcd(left.denominator, right.denominator);
  const leftScale = right.denominator / divisor;
  const rightScale = left.denominator / divisor;
  const numerator = left.numerator * leftScale + right.numerator * rightScale;
  const denominator = left.denominator * leftScale;
  return reduceRational(numerator, denominator);
}

export function divideRationalByBigInt(value: RationalValue, divisor: bigint): RationalValue {
  if (divisor <= 0n) {
    throw new RangeError('Divisor must be positive.');
  }
  return reduceRational(value.numerator, value.denominator * divisor);
}

export function compareBigInts(left: bigint, right: bigint): -1 | 0 | 1 {
  return left === right ? 0 : left < right ? -1 : 1;
}

export function compareRationals(left: RationalValue, right: RationalValue): -1 | 0 | 1 {
  return compareBigInts(left.numerator * right.denominator, right.numerator * left.denominator);
}

export function compareAvailableMetricValues(
  left: AvailableMetricValue,
  right: AvailableMetricValue,
): -1 | 0 | 1 | undefined {
  if (left.kind === right.kind) {
    switch (left.kind) {
      case 'count':
      case 'units':
      case 'bytes':
      case 'duration_ms':
        return compareBigInts(left.value, (right as typeof left).value);
      case 'money_micros': {
        const rightMoney = right as typeof left;
        if (left.currency !== rightMoney.currency) {
          return undefined;
        }
        return compareBigInts(left.value, rightMoney.value);
      }
      case 'ratio': {
        const rightRatio = right as typeof left;
        return compareRationals(left, rightRatio);
      }
      case 'exact_decimal': {
        const rightDecimal = right as typeof left;
        if (left.unit !== rightDecimal.unit) {
          return undefined;
        }
        if (left.scale === rightDecimal.scale) {
          return compareBigInts(left.significand, rightDecimal.significand);
        }
        if (left.scale < rightDecimal.scale) {
          const factor = 10n ** (rightDecimal.scale - left.scale);
          return compareBigInts(left.significand * factor, rightDecimal.significand);
        }
        const factor = 10n ** (left.scale - rightDecimal.scale);
        return compareBigInts(left.significand, rightDecimal.significand * factor);
      }
    }
  }

  // Exact cross-kind comparison when a ratio is compared against an exact decimal, scalar, or money threshold.
  if (left.kind === 'ratio' && right.kind === 'exact_decimal') {
    const scaleFactor = 10n ** right.scale;
    return compareBigInts(left.numerator * scaleFactor, right.significand * left.denominator);
  }
  if (left.kind === 'exact_decimal' && right.kind === 'ratio') {
    const reversed = compareAvailableMetricValues(right, left);
    return reversed === undefined ? undefined : reversed === 0 ? 0 : reversed === 1 ? -1 : 1;
  }
  if (
    left.kind === 'ratio' &&
    (right.kind === 'count' ||
      right.kind === 'units' ||
      right.kind === 'bytes' ||
      right.kind === 'duration_ms' ||
      right.kind === 'money_micros')
  ) {
    return compareBigInts(left.numerator, right.value * left.denominator);
  }
  if (
    (left.kind === 'count' ||
      left.kind === 'units' ||
      left.kind === 'bytes' ||
      left.kind === 'duration_ms' ||
      left.kind === 'money_micros') &&
    right.kind === 'ratio'
  ) {
    return compareBigInts(left.value * right.denominator, right.numerator);
  }

  return undefined;
}

export function nearestRankFromSorted<T>(
  sorted: readonly T[],
  percentileNumerator: bigint,
  percentileDenominator: bigint,
): T | undefined {
  if (sorted.length === 0) {
    return undefined;
  }
  if (percentileNumerator <= 0n || percentileNumerator > percentileDenominator) {
    throw new RangeError('Percentile must be within (0, 1].');
  }
  const count = BigInt(sorted.length);
  const rank = (count * percentileNumerator + percentileDenominator - 1n) / percentileDenominator;
  const index = Number(rank - 1n);
  return sorted[index];
}
