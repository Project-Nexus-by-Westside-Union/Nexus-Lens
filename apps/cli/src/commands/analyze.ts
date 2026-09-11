import { AnalyzerError, createStreamingAnalyzer } from '@nexus-lens/analyzer-core';
import { serializeLensAnalysisJsonText } from '@nexus-lens/report-model';
import { StandardRuleError, createStandardRuleSet } from '@nexus-lens/rules-standard';

import type { AnalyzeArguments } from '../arguments.js';
import {
  AnalysisConfigurationError,
  loadAnalyzerConfiguration,
} from '../analysis-configuration.js';
import { emitExecutionReport, exitCodeForDiagnostics } from '../output.js';
import { processTraceFile } from '../pipeline.js';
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

function diagnosticForError(error: unknown): CliDiagnostic {
  if (error instanceof SafeOutputError || error instanceof AnalysisConfigurationError) {
    return safeDiagnostic(error.code, error.category, error.message);
  }
  if (error instanceof AnalyzerError) {
    const category: CliDiagnosticCategory =
      error.category === 'input'
        ? 'schema'
        : error.category === 'analysis'
          ? 'analysis'
          : error.category;
    return safeDiagnostic(error.code, category, 'Analysis could not be completed safely.');
  }
  if (error instanceof StandardRuleError) {
    const category: CliDiagnosticCategory =
      error.category === 'configuration'
        ? 'schema'
        : error.category === 'state'
          ? 'analysis'
          : 'resource';
    return safeDiagnostic(error.code, category, 'Standard rule evaluation could not be completed.');
  }
  return safeDiagnostic(
    CLI_DIAGNOSTIC_CODES.analysisFailed,
    'analysis',
    'Analysis could not be completed safely.',
  );
}

function exitCodeForError(error: unknown): CliExitCode {
  return exitCodeForDiagnostics([diagnosticForError(error)]);
}

async function prepareConfigurationPath(
  configurationPath: string,
  outputPath: string,
  force: boolean,
): Promise<string> {
  try {
    const paths = await prepareOutputPaths(configurationPath, outputPath, force);
    return paths.inputPath;
  } catch (error) {
    if (error instanceof SafeOutputError && error.code === CLI_DIAGNOSTIC_CODES.inputIo) {
      throw new AnalysisConfigurationError(
        CLI_DIAGNOSTIC_CODES.configurationIo,
        'io',
        'The analyzer configuration could not be opened as a regular file.',
      );
    }
    throw error;
  }
}

export async function runAnalyzeCommand(
  arguments_: AnalyzeArguments,
  io: CliIo,
): Promise<CliExitCode> {
  let writer: AtomicOutputWriter | undefined;
  try {
    const paths = await prepareOutputPaths(
      arguments_.inputPath,
      arguments_.outputPath,
      arguments_.force,
    );
    let configurationPath: string | undefined;
    if (arguments_.configurationPath !== undefined) {
      configurationPath = await prepareConfigurationPath(
        arguments_.configurationPath,
        arguments_.outputPath,
        arguments_.force,
      );
    }
    const configuration = await loadAnalyzerConfiguration(configurationPath);
    const ruleSets =
      configuration.enabledRuleIds.length === 0 ? [] : [createStandardRuleSet(configuration)];
    const analyzer = createStreamingAnalyzer({ configuration, ruleSets });
    const createdWriter = await AtomicOutputWriter.create(paths.outputPath);
    writer = createdWriter;

    const result = await processTraceFile(paths.inputPath, {
      onRedactedEvent: ({ redaction }) => {
        analyzer.consume(redaction);
      },
    });
    const inputExitCode = exitCodeForDiagnostics(result.diagnostics);
    if (inputExitCode !== CLI_EXIT_CODES.success) {
      await writer.abort();
      emitExecutionReport(
        io,
        {
          command: 'analyze',
          ok: false,
          exitCode: inputExitCode,
          diagnostics: result.diagnostics,
          ...(result.readSummary === undefined ? {} : { readerSummary: result.readSummary }),
          redactionSummary: result.redactionSummary,
        },
        arguments_.json,
      );
      return inputExitCode;
    }

    const analysis = analyzer.finish();
    await createdWriter.writeLine(serializeLensAnalysisJsonText(analysis));
    await createdWriter.commit(arguments_.force);
    emitExecutionReport(
      io,
      {
        command: 'analyze',
        ok: true,
        exitCode: CLI_EXIT_CODES.success,
        diagnostics: result.diagnostics,
        ...(result.readSummary === undefined ? {} : { readerSummary: result.readSummary }),
        redactionSummary: result.redactionSummary,
        analysisSummary: {
          analysisId: analysis.analysisId,
          analyzerVersion: analysis.analyzerVersion,
          ruleSetVersions: analysis.ruleSetVersions,
          metricsProduced: BigInt(analysis.metrics.items.length),
          findingsProduced: BigInt(analysis.findings.length),
          limitationsProduced: BigInt(analysis.limitations.length),
        },
      },
      arguments_.json,
    );
    return CLI_EXIT_CODES.success;
  } catch (error) {
    await writer?.abort();
    const diagnostic = diagnosticForError(error);
    const exitCode = exitCodeForError(error);
    emitExecutionReport(
      io,
      {
        command: 'analyze',
        ok: false,
        exitCode,
        diagnostics: Object.freeze([diagnostic]),
      },
      arguments_.json,
    );
    return exitCode;
  }
}
