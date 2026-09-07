import type { RedactArguments } from '../arguments.js';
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

function inputDiagnostic(): CliDiagnostic {
  return safeDiagnostic(CLI_DIAGNOSTIC_CODES.inputIo, 'io', 'The input trace could not be read.');
}

function diagnosticForError(error: unknown): CliDiagnostic {
  if (error instanceof SafeOutputError) {
    return safeDiagnostic(error.code, error.category, error.message);
  }
  return inputDiagnostic();
}

function exitCodeForError(error: unknown): CliExitCode {
  if (error instanceof SafeOutputError && error.category === 'security') {
    return CLI_EXIT_CODES.security;
  }
  return CLI_EXIT_CODES.io;
}

export async function runRedactCommand(
  arguments_: RedactArguments,
  io: CliIo,
): Promise<CliExitCode> {
  let writer: AtomicOutputWriter | undefined;
  try {
    const paths = await prepareOutputPaths(
      arguments_.inputPath,
      arguments_.outputPath,
      arguments_.force,
    );
    const createdWriter = await AtomicOutputWriter.create(paths.outputPath);
    writer = createdWriter;
    const result = await processTraceFile(paths.inputPath, {
      onRedactedEvent: async ({ redaction }) => {
        await createdWriter.writeLine(redaction.eventJsonText);
      },
    });
    const exitCode = exitCodeForDiagnostics(result.diagnostics);
    if (exitCode !== CLI_EXIT_CODES.success) {
      await writer.abort();
      emitExecutionReport(
        io,
        {
          command: 'redact',
          ok: false,
          exitCode,
          diagnostics: result.diagnostics,
          ...(result.readSummary === undefined ? {} : { readerSummary: result.readSummary }),
          redactionSummary: result.redactionSummary,
          eventsWritten: 0n,
        },
        arguments_.json,
      );
      return exitCode;
    }

    await writer.commit(arguments_.force);
    emitExecutionReport(
      io,
      {
        command: 'redact',
        ok: true,
        exitCode: CLI_EXIT_CODES.success,
        diagnostics: result.diagnostics,
        ...(result.readSummary === undefined ? {} : { readerSummary: result.readSummary }),
        redactionSummary: result.redactionSummary,
        eventsWritten: result.eventsRedacted,
      },
      arguments_.json,
    );
    return CLI_EXIT_CODES.success;
  } catch (error) {
    await writer?.abort();
    const exitCode = exitCodeForError(error);
    emitExecutionReport(
      io,
      {
        command: 'redact',
        ok: false,
        exitCode,
        diagnostics: Object.freeze([diagnosticForError(error)]),
        eventsWritten: 0n,
      },
      arguments_.json,
    );
    return exitCode;
  }
}
