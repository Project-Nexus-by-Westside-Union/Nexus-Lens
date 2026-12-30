import { realpath } from 'node:fs/promises';
import { dirname } from 'node:path';

import { BenchmarkCoreError, createStreamingBenchmarkComparator } from '@nexus-lens/benchmark-core';
import {
  BENCHMARK_MODEL_LIMITS,
  computeSuiteDigest,
  serializeBenchmarkComparisonJsonText,
} from '@nexus-lens/benchmark-model';
import {
  COMPARISON_REPORT_RENDERER_VERSION,
  LocalReportError,
  renderBenchmarkComparisonReport,
} from '@nexus-lens/local-report';

import type {
  BenchmarkCompareArguments,
  BenchmarkReportArguments,
  BenchmarkValidateArguments,
} from '../arguments.js';
import {
  BenchmarkInputError,
  loadBenchmarkComparisonInput,
  loadBenchmarkRunSetInput,
  loadBenchmarkSuiteInput,
  loadProtectedOutputTarget,
  resolveAndLoadRunAnalysis,
} from '../benchmark-input.js';
import { emitExecutionReport, exitCodeForDiagnostics } from '../output.js';
import { AtomicOutputWriter, SafeOutputError, prepareOutputPaths } from '../safe-output.js';
import {
  CLI_DIAGNOSTIC_CODES,
  CLI_EXIT_CODES,
  type CliDiagnostic,
  type CliDiagnosticCategory,
  type CliExitCode,
  type CliIo,
} from '../types.js';

function safeDiagnostic(
  code: string,
  category: CliDiagnosticCategory,
  message: string,
): CliDiagnostic {
  return Object.freeze({ code, severity: 'error', category, message });
}

function diagnosticForBenchmarkError(error: unknown, fallbackCode: string): CliDiagnostic {
  if (error instanceof SafeOutputError || error instanceof BenchmarkInputError) {
    return safeDiagnostic(error.code, error.category, error.message);
  }
  if (error instanceof BenchmarkCoreError) {
    return safeDiagnostic(error.code, error.category, error.message);
  }
  if (error instanceof LocalReportError) {
    return safeDiagnostic(error.code, error.category, error.message);
  }
  return safeDiagnostic(
    fallbackCode,
    'analysis',
    'The benchmark operation could not be completed safely.',
  );
}

export async function runBenchmarkValidateCommand(
  arguments_: BenchmarkValidateArguments,
  io: CliIo,
): Promise<CliExitCode> {
  try {
    const suite = await loadBenchmarkSuiteInput(arguments_.suitePath);
    const suiteDigest = computeSuiteDigest(suite);
    emitExecutionReport(
      io,
      {
        command: 'benchmark validate',
        ok: true,
        exitCode: CLI_EXIT_CODES.success,
        diagnostics: [],
        benchmarkValidateSummary: {
          suiteId: suite.suiteId,
          suiteVersion: suite.suiteVersion,
          suiteDigest,
          casesDeclared: BigInt(suite.cases.length),
          configurationsDeclared: BigInt(suite.configurations.length),
          repetitionsPerCase: suite.repetitionsPerCase,
        },
      },
      arguments_.json,
    );
    return CLI_EXIT_CODES.success;
  } catch (error) {
    const diagnostic = diagnosticForBenchmarkError(
      error,
      CLI_DIAGNOSTIC_CODES.benchmarkSuiteInvalid,
    );
    const exitCode = exitCodeForDiagnostics([diagnostic]);
    emitExecutionReport(
      io,
      {
        command: 'benchmark validate',
        ok: false,
        exitCode,
        diagnostics: Object.freeze([diagnostic]),
      },
      arguments_.json,
    );
    return exitCode;
  }
}

export async function runBenchmarkCompareCommand(
  arguments_: BenchmarkCompareArguments,
  io: CliIo,
): Promise<CliExitCode> {
  let writer: AtomicOutputWriter | undefined;
  try {
    const suitePaths = await prepareOutputPaths(
      arguments_.suitePath,
      arguments_.outputPath,
      arguments_.force,
    );
    const runSetPaths = await prepareOutputPaths(
      arguments_.runSetPath,
      arguments_.outputPath,
      arguments_.force,
    );
    const outputTarget = await loadProtectedOutputTarget(suitePaths.outputPath);

    const suite = await loadBenchmarkSuiteInput(suitePaths.inputPath);
    const runSet = await loadBenchmarkRunSetInput(runSetPaths.inputPath);
    const comparator = createStreamingBenchmarkComparator(suite, runSet);
    const runSetDirectoryRealPath = await realpath(dirname(runSetPaths.inputPath));
    const byteBudget = { remainingBytes: BENCHMARK_MODEL_LIMITS.totalAnalysisBytes };

    for (const entry of runSet.entries) {
      const analysis = await resolveAndLoadRunAnalysis(
        runSetDirectoryRealPath,
        entry.analysisRef,
        outputTarget,
        byteBudget,
      );
      comparator.consume(entry, analysis);
    }

    const comparison = comparator.finish();
    const serialized = serializeBenchmarkComparisonJsonText(comparison);
    const createdWriter = await AtomicOutputWriter.create(suitePaths.outputPath);
    writer = createdWriter;
    await createdWriter.writeLine(serialized);
    await createdWriter.commit(arguments_.force);

    emitExecutionReport(
      io,
      {
        command: 'benchmark compare',
        ok: true,
        exitCode: CLI_EXIT_CODES.success,
        diagnostics: [],
        benchmarkCompareSummary: {
          comparisonId: comparison.comparisonId,
          suiteDigest: comparison.suiteDigest,
          runSetDigest: comparison.runSetDigest,
          comparatorVersion: comparison.comparatorVersion,
          importedRuns: comparison.scope.importedRuns,
          nonDominatedCount: BigInt(comparison.paretoFrontier.nonDominatedConfigurationIds.length),
          dominatedCount: BigInt(comparison.paretoFrontier.dominatedConfigurationIds.length),
          ineligibleCount: BigInt(comparison.paretoFrontier.ineligibleConfigurationIds.length),
        },
      },
      arguments_.json,
    );
    return CLI_EXIT_CODES.success;
  } catch (error) {
    await writer?.abort();
    const diagnostic = diagnosticForBenchmarkError(
      error,
      CLI_DIAGNOSTIC_CODES.benchmarkCompareFailed,
    );
    const exitCode = exitCodeForDiagnostics([diagnostic]);
    emitExecutionReport(
      io,
      {
        command: 'benchmark compare',
        ok: false,
        exitCode,
        diagnostics: Object.freeze([diagnostic]),
      },
      arguments_.json,
    );
    return exitCode;
  }
}

export async function runBenchmarkReportCommand(
  arguments_: BenchmarkReportArguments,
  io: CliIo,
): Promise<CliExitCode> {
  let writer: AtomicOutputWriter | undefined;
  try {
    const paths = await prepareOutputPaths(
      arguments_.comparisonPath,
      arguments_.outputPath,
      arguments_.force,
    );
    const comparison = await loadBenchmarkComparisonInput(paths.inputPath);
    const html = renderBenchmarkComparisonReport(comparison);
    const createdWriter = await AtomicOutputWriter.create(paths.outputPath);
    writer = createdWriter;
    await createdWriter.writeLine(html);
    await createdWriter.commit(arguments_.force);

    emitExecutionReport(
      io,
      {
        command: 'benchmark report',
        ok: true,
        exitCode: CLI_EXIT_CODES.success,
        diagnostics: [],
        benchmarkReportSummary: {
          comparisonId: comparison.comparisonId,
          rendererVersion: COMPARISON_REPORT_RENDERER_VERSION,
          configurationsRendered: BigInt(comparison.configurations.length),
          dimensionsRendered: BigInt(comparison.dimensions.length),
          bytesWritten: BigInt(Buffer.byteLength(html, 'utf8') + 1),
        },
      },
      arguments_.json,
    );
    return CLI_EXIT_CODES.success;
  } catch (error) {
    await writer?.abort();
    const diagnostic = diagnosticForBenchmarkError(error, CLI_DIAGNOSTIC_CODES.reportFailed);
    const exitCode = exitCodeForDiagnostics([diagnostic]);
    emitExecutionReport(
      io,
      {
        command: 'benchmark report',
        ok: false,
        exitCode,
        diagnostics: Object.freeze([diagnostic]),
      },
      arguments_.json,
    );
    return exitCode;
  }
}
