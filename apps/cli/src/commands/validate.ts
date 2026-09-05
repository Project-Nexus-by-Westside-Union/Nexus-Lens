import type { ValidateArguments } from '../arguments.js';
import { emitExecutionReport, exitCodeForDiagnostics } from '../output.js';
import { processTraceFile } from '../pipeline.js';
import {
  CLI_DIAGNOSTIC_CODES,
  CLI_EXIT_CODES,
  type CliDiagnostic,
  type CliIo,
  type CliExitCode,
} from '../types.js';

function inputDiagnostic(): CliDiagnostic {
  return Object.freeze({
    code: CLI_DIAGNOSTIC_CODES.inputIo,
    severity: 'error',
    category: 'io',
    message: 'The input trace could not be read.',
  });
}

export async function runValidateCommand(
  arguments_: ValidateArguments,
  io: CliIo,
): Promise<CliExitCode> {
  try {
    const result = await processTraceFile(arguments_.inputPath, {
      ...(arguments_.maxErrors === undefined ? {} : { maxErrors: arguments_.maxErrors }),
    });
    const exitCode = exitCodeForDiagnostics(result.diagnostics);
    emitExecutionReport(
      io,
      {
        command: 'validate',
        ok: exitCode === CLI_EXIT_CODES.success,
        exitCode,
        diagnostics: result.diagnostics,
        ...(result.readSummary === undefined ? {} : { readerSummary: result.readSummary }),
        redactionSummary: result.redactionSummary,
      },
      arguments_.json,
    );
    return exitCode;
  } catch {
    const diagnostics = Object.freeze([inputDiagnostic()]);
    emitExecutionReport(
      io,
      {
        command: 'validate',
        ok: false,
        exitCode: CLI_EXIT_CODES.io,
        diagnostics,
      },
      arguments_.json,
    );
    return CLI_EXIT_CODES.io;
  }
}
