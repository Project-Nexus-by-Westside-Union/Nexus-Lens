import type { BigIntStats } from 'node:fs';
import { realpath, stat } from 'node:fs/promises';
import { isAbsolute, relative, resolve } from 'node:path';

import {
  BENCHMARK_MODEL_LIMITS,
  isSafeRelativeAnalysisRef,
  safeParseBenchmarkComparison,
  safeParseBenchmarkRunSet,
  safeParseBenchmarkSuite,
  type BenchmarkComparison,
  type BenchmarkRunSet,
  type BenchmarkSuite,
} from '@nexus-lens/benchmark-model';
import type { LensAnalysis } from '@nexus-lens/report-model';

import {
  AnalysisInputError,
  MAX_ANALYSIS_INPUT_BYTES,
  loadAnalysisInput,
} from './analysis-input.js';
import { readBoundedJsonFile } from './bounded-json.js';
import { CLI_DIAGNOSTIC_CODES, type CliDiagnosticCategory } from './types.js';

export class BenchmarkInputError extends Error {
  readonly code: string;
  readonly category: CliDiagnosticCategory;

  constructor(code: string, category: CliDiagnosticCategory, message: string) {
    super(message);
    this.name = 'BenchmarkInputError';
    this.code = code;
    this.category = category;
  }
}

export interface ProtectedOutputTarget {
  readonly resolvedPath: string;
  readonly realPath?: string;
  readonly stats?: BigIntStats;
}

export interface AnalysisByteBudget {
  remainingBytes: number;
}

function isOwned(error: unknown): error is BenchmarkInputError {
  return error instanceof BenchmarkInputError;
}

export async function loadBenchmarkSuiteInput(suitePath: string): Promise<BenchmarkSuite> {
  const parsedJson = await readBoundedJsonFile(suitePath, {
    maxBytes: BENCHMARK_MODEL_LIMITS.suiteJsonBytes,
    createNonRegularFileError: () =>
      new BenchmarkInputError(
        CLI_DIAGNOSTIC_CODES.inputIo,
        'io',
        'The benchmark suite could not be opened as a regular file.',
      ),
    createIoError: () =>
      new BenchmarkInputError(
        CLI_DIAGNOSTIC_CODES.inputIo,
        'io',
        'The benchmark suite could not be opened as a regular file.',
      ),
    createLimitError: () =>
      new BenchmarkInputError(
        CLI_DIAGNOSTIC_CODES.benchmarkSuiteLimit,
        'resource',
        'The benchmark suite exceeds the maximum supported size.',
      ),
    createInvalidJsonError: () =>
      new BenchmarkInputError(
        CLI_DIAGNOSTIC_CODES.benchmarkSuiteInvalid,
        'schema',
        'The benchmark suite does not match the lens.benchmark.suite.v0.1 contract.',
      ),
    isOwnedError: isOwned,
  });

  const validated = safeParseBenchmarkSuite(parsedJson);
  if (!validated.success) {
    throw new BenchmarkInputError(
      CLI_DIAGNOSTIC_CODES.benchmarkSuiteInvalid,
      'schema',
      'The benchmark suite does not match the lens.benchmark.suite.v0.1 contract.',
    );
  }
  return validated.data;
}

export async function loadBenchmarkRunSetInput(runSetPath: string): Promise<BenchmarkRunSet> {
  const parsedJson = await readBoundedJsonFile(runSetPath, {
    maxBytes: BENCHMARK_MODEL_LIMITS.runSetJsonBytes,
    createNonRegularFileError: () =>
      new BenchmarkInputError(
        CLI_DIAGNOSTIC_CODES.inputIo,
        'io',
        'The benchmark run set could not be opened as a regular file.',
      ),
    createIoError: () =>
      new BenchmarkInputError(
        CLI_DIAGNOSTIC_CODES.inputIo,
        'io',
        'The benchmark run set could not be opened as a regular file.',
      ),
    createLimitError: () =>
      new BenchmarkInputError(
        CLI_DIAGNOSTIC_CODES.benchmarkRunSetLimit,
        'resource',
        'The benchmark run set exceeds the maximum supported size.',
      ),
    createInvalidJsonError: () =>
      new BenchmarkInputError(
        CLI_DIAGNOSTIC_CODES.benchmarkRunSetInvalid,
        'schema',
        'The benchmark run set does not match the lens.benchmark.run-set.v0.1 contract.',
      ),
    isOwnedError: isOwned,
  });

  const validated = safeParseBenchmarkRunSet(parsedJson);
  if (!validated.success) {
    throw new BenchmarkInputError(
      CLI_DIAGNOSTIC_CODES.benchmarkRunSetInvalid,
      'schema',
      'The benchmark run set does not match the lens.benchmark.run-set.v0.1 contract.',
    );
  }
  return validated.data;
}

export async function loadBenchmarkComparisonInput(
  comparisonPath: string,
): Promise<BenchmarkComparison> {
  const parsedJson = await readBoundedJsonFile(comparisonPath, {
    maxBytes: BENCHMARK_MODEL_LIMITS.comparisonJsonBytes,
    createNonRegularFileError: () =>
      new BenchmarkInputError(
        CLI_DIAGNOSTIC_CODES.inputIo,
        'io',
        'The comparison artifact could not be opened as a regular file.',
      ),
    createIoError: () =>
      new BenchmarkInputError(
        CLI_DIAGNOSTIC_CODES.inputIo,
        'io',
        'The comparison artifact could not be opened as a regular file.',
      ),
    createLimitError: () =>
      new BenchmarkInputError(
        CLI_DIAGNOSTIC_CODES.benchmarkComparisonLimit,
        'resource',
        'The comparison artifact exceeds the maximum supported size.',
      ),
    createInvalidJsonError: () =>
      new BenchmarkInputError(
        CLI_DIAGNOSTIC_CODES.benchmarkComparisonInvalid,
        'schema',
        'The comparison artifact does not match the lens.benchmark.comparison.v0.1 contract.',
      ),
    isOwnedError: isOwned,
  });

  const validated = safeParseBenchmarkComparison(parsedJson);
  if (!validated.success) {
    throw new BenchmarkInputError(
      CLI_DIAGNOSTIC_CODES.benchmarkComparisonInvalid,
      'schema',
      'The comparison artifact does not match the lens.benchmark.comparison.v0.1 contract.',
    );
  }
  return validated.data;
}

function isContainedWithin(baseRealPath: string, candidateRealPath: string): boolean {
  const rel = relative(baseRealPath, candidateRealPath);
  return rel.length > 0 && !rel.startsWith('..') && !isAbsolute(rel);
}

export async function loadProtectedOutputTarget(
  outputPath: string,
): Promise<ProtectedOutputTarget> {
  const resolvedPath = resolve(outputPath);
  try {
    const [realPath, stats] = await Promise.all([
      realpath(resolvedPath),
      stat(resolvedPath, { bigint: true }),
    ]);
    return { resolvedPath, realPath, stats };
  } catch {
    return { resolvedPath };
  }
}

export async function resolveAndLoadRunAnalysis(
  runSetDirectoryRealPath: string,
  analysisRef: string,
  outputTarget: ProtectedOutputTarget,
  budget: AnalysisByteBudget,
): Promise<LensAnalysis> {
  if (!isSafeRelativeAnalysisRef(analysisRef)) {
    throw new BenchmarkInputError(
      CLI_DIAGNOSTIC_CODES.benchmarkRunRefUnsafe,
      'security',
      'A run-set analysis reference violates relative path safety rules.',
    );
  }

  const candidatePath = resolve(runSetDirectoryRealPath, analysisRef);
  if (!isContainedWithin(runSetDirectoryRealPath, candidatePath)) {
    throw new BenchmarkInputError(
      CLI_DIAGNOSTIC_CODES.benchmarkRunRefUnsafe,
      'security',
      'A run-set analysis reference escapes the run-set directory.',
    );
  }

  let realCandidate: string;
  let candidateStats: BigIntStats;
  try {
    realCandidate = await realpath(candidatePath);
    candidateStats = await stat(realCandidate, { bigint: true });
  } catch {
    throw new BenchmarkInputError(
      CLI_DIAGNOSTIC_CODES.inputIo,
      'io',
      'A referenced benchmark analysis artifact could not be opened as a regular file.',
    );
  }

  if (!isContainedWithin(runSetDirectoryRealPath, realCandidate)) {
    throw new BenchmarkInputError(
      CLI_DIAGNOSTIC_CODES.benchmarkRunRefUnsafe,
      'security',
      'A run-set analysis reference escapes the run-set directory through a symbolic link.',
    );
  }
  if (!candidateStats.isFile()) {
    throw new BenchmarkInputError(
      CLI_DIAGNOSTIC_CODES.inputIo,
      'io',
      'A referenced benchmark analysis artifact must be a regular file.',
    );
  }
  if (
    candidatePath === outputTarget.resolvedPath ||
    (outputTarget.realPath !== undefined && realCandidate === outputTarget.realPath) ||
    (outputTarget.stats !== undefined &&
      candidateStats.dev === outputTarget.stats.dev &&
      candidateStats.ino === outputTarget.stats.ino)
  ) {
    throw new BenchmarkInputError(
      CLI_DIAGNOSTIC_CODES.sourceOutputIdentity,
      'security',
      'The output must not identify a referenced analysis input file.',
    );
  }

  const fileSize = Number(candidateStats.size);
  if (!Number.isSafeInteger(fileSize) || fileSize > MAX_ANALYSIS_INPUT_BYTES) {
    throw new BenchmarkInputError(
      CLI_DIAGNOSTIC_CODES.analysisInputLimit,
      'resource',
      'A referenced benchmark analysis artifact exceeds the maximum supported size.',
    );
  }
  if (fileSize > budget.remainingBytes) {
    throw new BenchmarkInputError(
      CLI_DIAGNOSTIC_CODES.benchmarkTotalBytesLimit,
      'resource',
      'Total referenced benchmark analysis bytes exceed the 1 GiB invocation limit.',
    );
  }
  budget.remainingBytes -= fileSize;

  try {
    return await loadAnalysisInput(realCandidate);
  } catch (error) {
    if (error instanceof AnalysisInputError) {
      throw new BenchmarkInputError(error.code, error.category, error.message);
    }
    throw new BenchmarkInputError(
      CLI_DIAGNOSTIC_CODES.analysisInputInvalid,
      'schema',
      'A referenced benchmark analysis artifact does not match the lens.analysis.v0.1 contract.',
    );
  }
}
