import {
  LOCAL_REPORT_RENDERER_VERSION,
  LocalReportError,
  renderLensReport,
} from '@nexus-lens/local-report';

import { AnalysisInputError, loadAnalysisInput } from '../analysis-input.js';
import type { ReportArguments } from '../arguments.js';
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

function diagnosticForError(error: unknown): CliDiagnostic {
  if (error instanceof SafeOutputError || error instanceof AnalysisInputError) {
    return safeDiagnostic(error.code, error.category, error.message);
  }
  if (error instanceof LocalReportError) {
    return safeDiagnostic(error.code, error.category, error.message);
  }
  return safeDiagnostic(
    CLI_DIAGNOSTIC_CODES.reportFailed,
    'analysis',
    'The local report could not be rendered safely.',
  );
}

export async function runReportCommand(
  arguments_: ReportArguments,
  io: CliIo,
): Promise<CliExitCode> {
  let writer: AtomicOutputWriter | undefined;
  try {
    const paths = await prepareOutputPaths(
      arguments_.inputPath,
      arguments_.outputPath,
      arguments_.force,
    );
    const analysis = await loadAnalysisInput(paths.inputPath);
    const html = renderLensReport(analysis);
    const createdWriter = await AtomicOutputWriter.create(paths.outputPath);
    writer = createdWriter;
    await createdWriter.writeLine(html);
    await createdWriter.commit(arguments_.force);

    emitExecutionReport(
      io,
      {
        command: 'report',
        ok: true,
        exitCode: CLI_EXIT_CODES.success,
        diagnostics: [],
        reportSummary: {
          analysisId: analysis.analysisId,
          rendererVersion: LOCAL_REPORT_RENDERER_VERSION,
          metricsRendered: BigInt(analysis.metrics.items.length),
          findingsRendered: BigInt(analysis.findings.length),
          limitationsRendered: BigInt(analysis.limitations.length),
          bytesWritten: BigInt(Buffer.byteLength(html, 'utf8') + 1),
        },
      },
      arguments_.json,
    );
    return CLI_EXIT_CODES.success;
  } catch (error) {
    await writer?.abort();
    const diagnostic = diagnosticForError(error);
    const exitCode = exitCodeForDiagnostics([diagnostic]);
    emitExecutionReport(
      io,
      {
        command: 'report',
        ok: false,
        exitCode,
        diagnostics: Object.freeze([diagnostic]),
      },
      arguments_.json,
    );
    return exitCode;
  }
}
