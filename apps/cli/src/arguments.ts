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

export type ParsedCommand =
  | { readonly kind: 'help' }
  | { readonly kind: 'version' }
  | {
      readonly kind: 'command';
      readonly value: ValidateArguments | RedactArguments | AnalyzeArguments | ReportArguments;
    }
  | {
      readonly kind: 'error';
      readonly exitCode: CliExitCode;
      readonly json: boolean;
      readonly message: string;
    };

const USAGE_ERROR = 'Command arguments are invalid. Run nexus-lens --help.';

function errorResult(json: boolean, message = USAGE_ERROR): ParsedCommand {
  return {
    kind: 'error',
    exitCode: CLI_EXIT_CODES.validation,
    json,
    message,
  };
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

function parseValidate(remaining: ReadonlyArray<string>): ParsedCommand {
  const requestedJson = remaining.includes('--json');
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

  if (positionals.length !== 1) {
    return errorResult(requestedJson);
  }
  const inputPath = positionals[0];
  if (inputPath === undefined) {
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

function parseRedact(remaining: ReadonlyArray<string>): ParsedCommand {
  const requestedJson = remaining.includes('--json');
  let json = false;
  let force = false;
  let outputPath: string | undefined;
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
    if (optionsEnabled && argument === '--force') {
      if (force) return errorResult(requestedJson);
      force = true;
      continue;
    }
    if (optionsEnabled) {
      const option = readOptionValue(argument, '--out', remaining, index);
      if (option.matched) {
        if (outputPath !== undefined || option.value === undefined || option.value.length === 0) {
          return errorResult(requestedJson);
        }
        outputPath = option.value;
        index = option.next;
        continue;
      }
    }
    if (optionsEnabled && argument.startsWith('-')) {
      return errorResult(requestedJson);
    }
    positionals.push(argument);
  }

  if (positionals.length !== 1 || outputPath === undefined) {
    return errorResult(requestedJson);
  }
  const inputPath = positionals[0];
  if (inputPath === undefined) {
    return errorResult(requestedJson);
  }
  return {
    kind: 'command',
    value: {
      command: 'redact',
      inputPath,
      outputPath,
      force,
      json,
    },
  };
}

function parseAnalyze(remaining: ReadonlyArray<string>): ParsedCommand {
  const requestedJson = remaining.includes('--json');
  let json = false;
  let force = false;
  let outputPath: string | undefined;
  let configurationPath: string | undefined;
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
    if (optionsEnabled && argument === '--force') {
      if (force) return errorResult(requestedJson);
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
          return errorResult(requestedJson);
        }
        outputPath = outputOption.value;
        index = outputOption.next;
        continue;
      }

      const configurationOption = readOptionValue(argument, '--config', remaining, index);
      if (configurationOption.matched) {
        if (
          configurationPath !== undefined ||
          configurationOption.value === undefined ||
          configurationOption.value.length === 0
        ) {
          return errorResult(requestedJson);
        }
        configurationPath = configurationOption.value;
        index = configurationOption.next;
        continue;
      }
    }
    if (optionsEnabled && argument.startsWith('-')) {
      return errorResult(requestedJson);
    }
    positionals.push(argument);
  }

  if (positionals.length !== 1 || outputPath === undefined) {
    return errorResult(requestedJson);
  }
  const inputPath = positionals[0];
  if (inputPath === undefined) {
    return errorResult(requestedJson);
  }
  return {
    kind: 'command',
    value: {
      command: 'analyze',
      inputPath,
      outputPath,
      ...(configurationPath === undefined ? {} : { configurationPath }),
      force,
      json,
    },
  };
}

function parseReport(remaining: ReadonlyArray<string>): ParsedCommand {
  const requestedJson = remaining.includes('--json');
  let json = false;
  let force = false;
  let outputPath: string | undefined;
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
    if (optionsEnabled && argument === '--force') {
      if (force) return errorResult(requestedJson);
      force = true;
      continue;
    }
    if (optionsEnabled) {
      const option = readOptionValue(argument, '--out', remaining, index);
      if (option.matched) {
        if (outputPath !== undefined || option.value === undefined || option.value.length === 0) {
          return errorResult(requestedJson);
        }
        outputPath = option.value;
        index = option.next;
        continue;
      }
    }
    if (optionsEnabled && argument.startsWith('-')) {
      return errorResult(requestedJson);
    }
    positionals.push(argument);
  }

  if (positionals.length !== 1 || outputPath === undefined) {
    return errorResult(requestedJson);
  }
  const inputPath = positionals[0];
  if (inputPath === undefined) {
    return errorResult(requestedJson);
  }
  return {
    kind: 'command',
    value: {
      command: 'report',
      inputPath,
      outputPath,
      force,
      json,
    },
  };
}

export function parseArguments(arguments_: ReadonlyArray<string>): ParsedCommand {
  if (arguments_.length === 0 || arguments_.includes('--help') || arguments_.includes('-h')) {
    return { kind: 'help' };
  }
  if (arguments_.includes('--version') || arguments_.includes('-v')) {
    return { kind: 'version' };
  }

  const [command, ...remaining] = arguments_;
  if (command === 'validate') {
    return parseValidate(remaining);
  }
  if (command === 'redact') {
    return parseRedact(remaining);
  }
  if (command === 'analyze') {
    return parseAnalyze(remaining);
  }
  if (command === 'report') {
    return parseReport(remaining);
  }
  return errorResult(arguments_.includes('--json'), 'A supported command is required.');
}
