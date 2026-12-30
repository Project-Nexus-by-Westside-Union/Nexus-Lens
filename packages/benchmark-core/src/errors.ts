export const BENCHMARK_ERROR_CODES = Object.freeze({
  suiteDigestMismatch: 'BENCHMARK_SUITE_DIGEST_MISMATCH',
  matrixMismatch: 'BENCHMARK_MATRIX_MISMATCH',
  duplicateCell: 'BENCHMARK_DUPLICATE_CELL',
  unexpectedCell: 'BENCHMARK_UNEXPECTED_CELL',
  taskCardinalityMismatch: 'BENCHMARK_TASK_CARDINALITY_MISMATCH',
  analysisIncompatible: 'BENCHMARK_ANALYSIS_INCOMPATIBLE',
  outcomeMismatch: 'BENCHMARK_OUTCOME_MISMATCH',
  alreadyFinalized: 'BENCHMARK_ALREADY_FINALIZED',
  resourceLimit: 'BENCHMARK_RESOURCE_LIMIT',
} as const);

export type BenchmarkErrorCode = (typeof BENCHMARK_ERROR_CODES)[keyof typeof BENCHMARK_ERROR_CODES];
export type BenchmarkErrorCategory = 'schema' | 'analysis' | 'policy' | 'resource';

export class BenchmarkCoreError extends Error {
  readonly code: BenchmarkErrorCode;
  readonly category: BenchmarkErrorCategory;

  constructor(code: BenchmarkErrorCode, category: BenchmarkErrorCategory, message: string) {
    super(message);
    this.name = 'BenchmarkCoreError';
    this.code = code;
    this.category = category;
  }
}
