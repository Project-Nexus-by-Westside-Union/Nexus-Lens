import type { ExactDecimal } from '@nexus-lens/trace-schema';

export interface DecimalAccumulator {
  significand: bigint;
  scale: number;
}

export function addExactDecimal(accumulator: DecimalAccumulator, value: ExactDecimal): void {
  if (value.scale > accumulator.scale) {
    accumulator.significand *= 10n ** BigInt(value.scale - accumulator.scale);
    accumulator.scale = value.scale;
  }
  const aligned = value.significand * 10n ** BigInt(accumulator.scale - value.scale);
  accumulator.significand += aligned;
}

export function nearestRankFromSorted(
  ordered: readonly bigint[],
  percentileNumerator: bigint,
  percentileDenominator: bigint,
): bigint | undefined {
  if (ordered.length === 0) {
    return undefined;
  }
  if (
    percentileNumerator <= 0n ||
    percentileDenominator <= 0n ||
    percentileNumerator > percentileDenominator
  ) {
    throw new RangeError('Percentile must be within the interval (0, 1].');
  }

  const count = BigInt(ordered.length);
  const rank = (percentileNumerator * count + percentileDenominator - 1n) / percentileDenominator;
  return ordered[Number(rank - 1n)];
}

export function nearestRank(
  samples: readonly bigint[],
  percentileNumerator: bigint,
  percentileDenominator: bigint,
): bigint | undefined {
  if (samples.length === 0) {
    return undefined;
  }
  const ordered = [...samples].sort((left, right) => (left < right ? -1 : left > right ? 1 : 0));
  return nearestRankFromSorted(ordered, percentileNumerator, percentileDenominator);
}
