export interface BenchmarkModelLimits {
  readonly suiteJsonBytes: number;
  readonly runSetJsonBytes: number;
  readonly comparisonJsonBytes: number;
  readonly totalAnalysisBytes: number;
  readonly cases: number;
  readonly configurations: number;
  readonly repetitionsPerCase: number;
  readonly runEntries: number;
  readonly dimensions: number;
  readonly guardrails: number;
  readonly limitations: number;
  readonly targetIds: number;
  readonly analysisRefBytes: number;
  readonly shortTextBytes: number;
  readonly textBytes: number;
  readonly lowSampleSizeThreshold: number;
}

export const BENCHMARK_MODEL_LIMITS: BenchmarkModelLimits = Object.freeze({
  suiteJsonBytes: 16 * 1024 * 1024,
  runSetJsonBytes: 32 * 1024 * 1024,
  comparisonJsonBytes: 64 * 1024 * 1024,
  totalAnalysisBytes: 1024 * 1024 * 1024,
  cases: 1_000,
  configurations: 64,
  repetitionsPerCase: 100,
  runEntries: 100_000,
  dimensions: 16,
  guardrails: 64,
  limitations: 10_000,
  targetIds: 64,
  analysisRefBytes: 1_024,
  shortTextBytes: 256,
  textBytes: 1_024,
  lowSampleSizeThreshold: 5,
});
