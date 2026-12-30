import { CLI_EXIT_CODES, type CliExitCode } from './types.js';

export interface ValidateArguments {
  readonly command: 'validate';
  readonly inputPath: string;
  readonly json: boolean;
  readonly maxErrors?: number;
}

export interface RedactArguments {
  readonly command: 'redact';
  readonly inputPath: string;
  readonly outputPath: string;
  readonly force: boolean;
  readonly json: boolean;
}

export interface AnalyzeArguments {
  readonly command: 'analyze';
  readonly inputPath: string;
  readonly outputPath: string;
  readonly configurationPath?: string;
  readonly force: boolean;
  readonly json: boolean;
}

export interface ReportArguments {
  readonly command: 'report';
  readonly inputPath: string;
  readonly outputPath: string;
  readonly force: boolean;
  readonly json: boolean;
}

export interface BenchmarkValidateArguments {
  readonly command: 'benchmark validate';
  readonly suitePath: string;
  readonly json: boolean;
}

export interface BenchmarkCompareArguments {
  readonly command: 'benchmark compare';
  readonly suitePath: string;
  readonly runSetPath: string;
  readonly outputPath: string;
  readonly force: boolean;
  readonly json: boolean;
}

export interface BenchmarkReportArguments {
  readonly command: 'benchmark report';
  readonly comparisonPath: string;
  readonly outputPath: string;
  readonly force: boolean;
  readonly json: boolean;
}

export type ParsedCommandValue =
  | ValidateArguments
  | RedactArguments
  | AnalyzeArguments
  | ReportArguments
  | BenchmarkValidateArguments
  | BenchmarkCompareArguments
  | BenchmarkReportArguments;

export type ParsedCommand =
  | { readonly kind: 'help' }
  | { readonly kind: 'version' }
  | { readonly kind: 'command'; readonly value: ParsedCommandValue }
  | {
      readonly kind: 'error';
      readonly exitCode: CliExitCode;
      readonly json: boolean;
      readonly message: string;
    };

const USAGE_ERROR = 'Command arguments are invalid. Run nexus-lens --help.';
const VALUE_OPTIONS = new Set(['--out', '--config', '--max-errors', '--runs']);

function errorResult(json: boolean, message = USAGE_ERROR): ParsedCommand {
  return {
    kind: 'error',
    exitCode: CLI_EXIT_CODES.validation,
    json,
    message,
  };
}

function hasFlagBeforeSeparator(
  arguments_: ReadonlyArray<string>,
  flags: ReadonlySet<string>,
): boolean {
  for (let index = 0; index < arguments_.length; index += 1) {
    const argument = arguments_[index];
    if (argument === undefined || argument === '--') {
      break;
    }
    if (VALUE_OPTIONS.has(argument)) {
      const next = arguments_[index + 1];
      if (next !== undefined && !next.startsWith('-')) {
        index += 1;
      }
      continue;
    }
    if (flags.has(argument)) {
      return true;
    }
  }
  return false;
}

function readOptionValue(
  argument: string,
  option: string,
  remaining: ReadonlyArray<string>,
  index: number,
):
  | { readonly matched: false }
  | { readonly matched: true; readonly value: string | undefined; readonly next: number } {
  if (argument === option) {
    const value = remaining[index + 1];
    return {
      matched: true,
      value: value?.startsWith('-') === true ? undefined : value,
      next: index + 1,
    };
  }
  const prefix = option + '=';
  if (argument.startsWith(prefix)) {
    return { matched: true, value: argument.slice(prefix.length), next: index };
  }
  return { matched: false };
}

function parseMaxErrors(value: string | undefined): number | null {
  if (value === undefined || !/^[1-9]\d*$/u.test(value)) {
    return null;
  }
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed > 99) {
    return null;
  }
  return parsed;
}

const HELP_FLAGS = new Set(['--help', '-h']);
const VERSION_FLAGS = new Set(['--version', '-v']);
const JSON_FLAGS = new Set(['--json']);

interface ParsedOutputOptions {
  readonly inputPath: string;
  readonly outputPath: string;
  readonly configurationPath?: string;
  readonly runSetPath?: string;
  readonly force: boolean;
  readonly json: boolean;
}

function parseOutputCommandOptions(
  remaining: ReadonlyArray<string>,
  options: { readonly allowConfig?: boolean; readonly requireRuns?: boolean } = {},
):
  | { readonly ok: true; readonly value: ParsedOutputOptions }
  | { readonly ok: false; readonly error: ParsedCommand } {
  const requestedJson = hasFlagBeforeSeparator(remaining, JSON_FLAGS);
  let json = false;
  let force = false;
  let outputPath: string | undefined;
  let configurationPath: string | undefined;
  let runSetPath: string | undefined;
  let optionsEnabled = true;
  const positionals: string[] = [];

  for (let index = 0; index < remaining.length; index += 1) {
    const argument = remaining[index];
    if (argument === undefined) continue;
    if (optionsEnabled && argument === '--') {
      optionsEnabled = false;
      continue;
    }
    if (optionsEnabled && argument === '--json') {
      if (json) return { ok: false, error: errorResult(requestedJson) };
      json = true;
      continue;
    }
    if (optionsEnabled && argument === '--force') {
      if (force) return { ok: false, error: errorResult(requestedJson) };
      force = true;
      continue;
    }
    if (optionsEnabled) {
      const outputOption = readOptionValue(argument, '--out', remaining, index);
      if (outputOption.matched) {
        if (
          outputPath !== undefined ||
          outputOption.value === undefined ||
          outputOption.value.length === 0
        ) {
          return { ok: false, error: errorResult(requestedJson) };
        }
        outputPath = outputOption.value;
        index = outputOption.next;
        continue;
      }

      if (options.allowConfig === true) {
        const configurationOption = readOptionValue(argument, '--config', remaining, index);
        if (configurationOption.matched) {
          if (
            configurationPath !== undefined ||
            configurationOption.value === undefined ||
            configurationOption.value.length === 0
          ) {
            return { ok: false, error: errorResult(requestedJson) };
          }
          configurationPath = configurationOption.value;
          index = configurationOption.next;
          continue;
        }
      }

      if (options.requireRuns === true) {
        const runsOption = readOptionValue(argument, '--runs', remaining, index);
        if (runsOption.matched) {
          if (
            runSetPath !== undefined ||
            runsOption.value === undefined ||
            runsOption.value.length === 0
          ) {
            return { ok: false, error: errorResult(requestedJson) };
          }
          runSetPath = runsOption.value;
          index = runsOption.next;
          continue;
        }
      }
    }
    if (optionsEnabled && argument.startsWith('-')) {
      return { ok: false, error: errorResult(requestedJson) };
    }
    positionals.push(argument);
  }

  const inputPath = positionals[0];
  if (
    positionals.length !== 1 ||
    inputPath === undefined ||
    outputPath === undefined ||
    (options.requireRuns === true && runSetPath === undefined)
  ) {
    return { ok: false, error: errorResult(requestedJson) };
  }

  return {
    ok: true,
    value: {
      inputPath,
      outputPath,
      ...(configurationPath === undefined ? {} : { configurationPath }),
      ...(runSetPath === undefined ? {} : { runSetPath }),
      force,
      json,
    },
  };
}

function parseValidate(remaining: ReadonlyArray<string>): ParsedCommand {
  const requestedJson = hasFlagBeforeSeparator(remaining, JSON_FLAGS);
  let json = false;
  let maxErrors: number | undefined;
  let optionsEnabled = true;
  const positionals: string[] = [];

  for (let index = 0; index < remaining.length; index += 1) {
    const argument = remaining[index];
    if (argument === undefined) continue;
    if (optionsEnabled && argument === '--') {
      optionsEnabled = false;
      continue;
    }
    if (optionsEnabled && argument === '--json') {
      if (json) return errorResult(requestedJson);
      json = true;
      continue;
    }
    if (optionsEnabled) {
      const option = readOptionValue(argument, '--max-errors', remaining, index);
      if (option.matched) {
        if (maxErrors !== undefined) return errorResult(requestedJson);
        const parsed = parseMaxErrors(option.value);
        if (parsed === null) return errorResult(requestedJson);
        maxErrors = parsed;
        index = option.next;
        continue;
      }
    }
    if (optionsEnabled && argument.startsWith('-')) {
      return errorResult(requestedJson);
    }
    positionals.push(argument);
  }

  const inputPath = positionals[0];
  if (positionals.length !== 1 || inputPath === undefined) {
    return errorResult(requestedJson);
  }
  return {
    kind: 'command',
    value: {
      command: 'validate',
      inputPath,
      json,
      ...(maxErrors === undefined ? {} : { maxErrors }),
    },
  };
}

function parseOutputCommand(
  command: 'redact' | 'analyze' | 'report',
  remaining: ReadonlyArray<string>,
): ParsedCommand {
  const parsed = parseOutputCommandOptions(remaining, { allowConfig: command === 'analyze' });
  if (!parsed.ok) {
    return parsed.error;
  }
  if (command === 'analyze') {
    return {
      kind: 'command',
      value: {
        command,
        inputPath: parsed.value.inputPath,
        outputPath: parsed.value.outputPath,
        ...(parsed.value.configurationPath === undefined
          ? {}
          : { configurationPath: parsed.value.configurationPath }),
        force: parsed.value.force,
        json: parsed.value.json,
      },
    };
  }
  return {
    kind: 'command',
    value: {
      command,
      inputPath: parsed.value.inputPath,
      outputPath: parsed.value.outputPath,
      force: parsed.value.force,
      json: parsed.value.json,
    },
  };
}

function parseBenchmarkValidate(remaining: ReadonlyArray<string>): ParsedCommand {
  const requestedJson = hasFlagBeforeSeparator(remaining, JSON_FLAGS);
  let json = false;
  let optionsEnabled = true;
  const positionals: string[] = [];

  for (const argument of remaining) {
    if (optionsEnabled && argument === '--') {
      optionsEnabled = false;
      continue;
    }
    if (optionsEnabled && argument === '--json') {
      if (json) return errorResult(requestedJson);
      json = true;
      continue;
    }
    if (optionsEnabled && argument.startsWith('-')) {
      return errorResult(requestedJson);
    }
    positionals.push(argument);
  }

  const suitePath = positionals[0];
  if (positionals.length !== 1 || suitePath === undefined) {
    return errorResult(requestedJson);
  }
  return {
    kind: 'command',
    value: {
      command: 'benchmark validate',
      suitePath,
      json,
    },
  };
}

function parseBenchmark(remaining: ReadonlyArray<string>): ParsedCommand {
  const requestedJson = hasFlagBeforeSeparator(remaining, JSON_FLAGS);
  const [subcommand, ...rest] = remaining;
  if (subcommand === 'validate') {
    return parseBenchmarkValidate(rest);
  }
  if (subcommand === 'compare') {
    const parsed = parseOutputCommandOptions(rest, { requireRuns: true });
    if (!parsed.ok) {
      return parsed.error;
    }
    return {
      kind: 'command',
      value: {
        command: 'benchmark compare',
        suitePath: parsed.value.inputPath,
        runSetPath: parsed.value.runSetPath!,
        outputPath: parsed.value.outputPath,
        force: parsed.value.force,
        json: parsed.value.json,
      },
    };
  }
  if (subcommand === 'report') {
    const parsed = parseOutputCommandOptions(rest);
    if (!parsed.ok) {
      return parsed.error;
    }
    return {
      kind: 'command',
      value: {
        command: 'benchmark report',
        comparisonPath: parsed.value.inputPath,
        outputPath: parsed.value.outputPath,
        force: parsed.value.force,
        json: parsed.value.json,
      },
    };
  }
  return errorResult(requestedJson, 'A supported benchmark subcommand is required.');
}

export function parseArguments(arguments_: ReadonlyArray<string>): ParsedCommand {
  if (arguments_.length === 0 || hasFlagBeforeSeparator(arguments_, HELP_FLAGS)) {
    return { kind: 'help' };
  }
  if (hasFlagBeforeSeparator(arguments_, VERSION_FLAGS)) {
    return { kind: 'version' };
  }

  const [command, ...remaining] = arguments_;
  if (command === 'validate') {
    return parseValidate(remaining);
  }
  if (command === 'redact' || command === 'analyze' || command === 'report') {
    return parseOutputCommand(command, remaining);
  }
  if (command === 'benchmark') {
    return parseBenchmark(remaining);
  }
  return errorResult(
    hasFlagBeforeSeparator(arguments_, JSON_FLAGS),
    'A supported command is required.',
  );
}
