export const CLI_VERSION = '0.0.5' as const;

export const CLI_EXIT_CODES = Object.freeze({
  success: 0,
  validation: 1,
  security: 2,
  io: 3,
  resource: 4,
} as const);

export const CLI_DIAGNOSTIC_CODES = Object.freeze({
  usage: 'CLI_USAGE',
  emptyTrace: 'CLI_EMPTY_TRACE',
  inputIo: 'CLI_INPUT_IO',
  outputIo: 'CLI_OUTPUT_IO',
  outputExists: 'CLI_OUTPUT_EXISTS',
  sourceOutputIdentity: 'CLI_SOURCE_OUTPUT_IDENTITY',
  configurationIo: 'CLI_CONFIGURATION_IO',
  configurationInvalid: 'CLI_CONFIGURATION_INVALID',
  configurationLimit: 'CLI_CONFIGURATION_LIMIT',
  analysisFailed: 'CLI_ANALYSIS_FAILED',
  analysisInputInvalid: 'CLI_ANALYSIS_INPUT_INVALID',
  analysisInputLimit: 'CLI_ANALYSIS_INPUT_LIMIT',
  reportFailed: 'CLI_REPORT_FAILED',
  benchmarkSuiteInvalid: 'CLI_BENCHMARK_SUITE_INVALID',
  benchmarkSuiteLimit: 'CLI_BENCHMARK_SUITE_LIMIT',
  benchmarkRunSetInvalid: 'CLI_BENCHMARK_RUN_SET_INVALID',
  benchmarkRunSetLimit: 'CLI_BENCHMARK_RUN_SET_LIMIT',
  benchmarkRunRefUnsafe: 'CLI_BENCHMARK_RUN_REF_UNSAFE',
  benchmarkTotalBytesLimit: 'CLI_BENCHMARK_TOTAL_BYTES_LIMIT',
  benchmarkCompareFailed: 'CLI_BENCHMARK_COMPARE_FAILED',
  benchmarkComparisonInvalid: 'CLI_BENCHMARK_COMPARISON_INVALID',
  benchmarkComparisonLimit: 'CLI_BENCHMARK_COMPARISON_LIMIT',
} as const);

export type CliExitCode = (typeof CLI_EXIT_CODES)[keyof typeof CLI_EXIT_CODES];
export type CliCommandName =
  | 'validate'
  | 'redact'
  | 'analyze'
  | 'report'
  | 'benchmark validate'
  | 'benchmark compare'
  | 'benchmark report';
export type CliDiagnosticSeverity = 'info' | 'warning' | 'error';
export type CliDiagnosticCategory =
  | 'usage'
  | 'syntax'
  | 'schema'
  | 'security'
  | 'resource'
  | 'duplicate'
  | 'policy'
  | 'io'
  | 'analysis';

export interface CliDiagnostic {
  readonly code: string;
  readonly severity: CliDiagnosticSeverity;
  readonly category: CliDiagnosticCategory;
  readonly message: string;
  readonly line?: number;
  readonly path?: ReadonlyArray<string | number>;
}

export interface CliWritable {
  write(text: string): unknown;
}

export interface CliIo {
  readonly stdout: CliWritable;
  readonly stderr: CliWritable;
}
