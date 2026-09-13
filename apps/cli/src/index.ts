import { parseArguments } from './arguments.js';
import { runAnalyzeCommand } from './commands/analyze.js';
import { runRedactCommand } from './commands/redact.js';
import { runReportCommand } from './commands/report.js';
import { runValidateCommand } from './commands/validate.js';
import { CLI_DIAGNOSTIC_CODES, CLI_VERSION, type CliExitCode, type CliIo } from './types.js';

const HELP_TEXT = [
  'Nexus Lens ' + CLI_VERSION,
  '',
  'Usage:',
  '  nexus-lens validate <file> [--json] [--max-errors <1-99>]',
  '  nexus-lens redact <file> --out <path> [--force] [--json]',
  '  nexus-lens analyze <file> --out <analysis.json> [--config <config.json>] [--force] [--json]',
  '  nexus-lens report <analysis.json> --out <report.html> [--force] [--json]',
  '  nexus-lens --help',
  '  nexus-lens --version',
  '',
  'Exit codes:',
  '  0 success',
  '  1 syntax, schema, duplicate, or usage failure',
  '  2 security, policy, or redaction failure',
  '  3 input/output failure',
  '  4 resource-limit failure',
  '',
].join('\n');

export async function runCli(arguments_: ReadonlyArray<string>, io: CliIo): Promise<CliExitCode> {
  const parsed = parseArguments(arguments_);
  if (parsed.kind === 'help') {
    io.stdout.write(HELP_TEXT);
    return 0;
  }
  if (parsed.kind === 'version') {
    io.stdout.write(CLI_VERSION + '\n');
    return 0;
  }
  if (parsed.kind === 'error') {
    const diagnostic = {
      code: CLI_DIAGNOSTIC_CODES.usage,
      severity: 'error',
      category: 'usage',
      message: parsed.message,
    } as const;
    if (parsed.json) {
      io.stdout.write(
        JSON.stringify({
          command: 'cli',
          ok: false,
          exitCode: parsed.exitCode,
          diagnostics: [diagnostic],
        }) + '\n',
      );
    } else {
      io.stderr.write('ERROR ' + diagnostic.code + ': ' + diagnostic.message + '\n');
    }
    return parsed.exitCode;
  }

  if (parsed.value.command === 'validate') {
    return runValidateCommand(parsed.value, io);
  }
  if (parsed.value.command === 'redact') {
    return runRedactCommand(parsed.value, io);
  }
  if (parsed.value.command === 'analyze') {
    return runAnalyzeCommand(parsed.value, io);
  }
  return runReportCommand(parsed.value, io);
}

export {
  CLI_DIAGNOSTIC_CODES,
  CLI_EXIT_CODES,
  CLI_VERSION,
  type CliExitCode,
  type CliIo,
} from './types.js';
