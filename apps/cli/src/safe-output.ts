import { randomBytes } from 'node:crypto';
import type { BigIntStats } from 'node:fs';
import {
  link,
  lstat,
  open,
  realpath,
  rename,
  stat,
  unlink,
  type FileHandle,
} from 'node:fs/promises';
import { basename, dirname, resolve } from 'node:path';

import { CLI_DIAGNOSTIC_CODES, type CliDiagnosticCategory } from './types.js';

const TEMP_CREATE_ATTEMPTS = 8;

export class SafeOutputError extends Error {
  readonly code: string;
  readonly category: CliDiagnosticCategory;

  constructor(code: string, category: CliDiagnosticCategory, message: string) {
    super(message);
    this.name = 'SafeOutputError';
    this.code = code;
    this.category = category;
  }
}

export interface PreparedOutputPaths {
  readonly inputPath: string;
  readonly outputPath: string;
  readonly outputExists: boolean;
}

function nodeErrorCode(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null || !('code' in error)) {
    return undefined;
  }
  return typeof error.code === 'string' ? error.code : undefined;
}

function inputIoError(): SafeOutputError {
  return new SafeOutputError(
    CLI_DIAGNOSTIC_CODES.inputIo,
    'io',
    'The input could not be opened as a regular file.',
  );
}

function outputIoError(): SafeOutputError {
  return new SafeOutputError(
    CLI_DIAGNOSTIC_CODES.outputIo,
    'io',
    'The output artifact could not be written safely.',
  );
}

function outputExistsError(): SafeOutputError {
  return new SafeOutputError(
    CLI_DIAGNOSTIC_CODES.outputExists,
    'io',
    'The output already exists; pass --force to replace it.',
  );
}

function identityError(): SafeOutputError {
  return new SafeOutputError(
    CLI_DIAGNOSTIC_CODES.sourceOutputIdentity,
    'security',
    'The output must not identify a protected input file.',
  );
}

function sameFile(left: BigIntStats, right: BigIntStats): boolean {
  return left.dev === right.dev && left.ino === right.ino;
}

async function optionalLstat(path: string): Promise<BigIntStats | undefined> {
  try {
    return await lstat(path, { bigint: true });
  } catch (error) {
    if (nodeErrorCode(error) === 'ENOENT') {
      return undefined;
    }
    throw outputIoError();
  }
}

export async function prepareOutputPaths(
  inputPath: string,
  outputPath: string,
  force: boolean,
): Promise<PreparedOutputPaths> {
  const resolvedInput = resolve(inputPath);
  const resolvedOutput = resolve(outputPath);
  if (resolvedInput === resolvedOutput) {
    throw identityError();
  }

  let inputStats: BigIntStats;
  let canonicalInput: string;
  try {
    inputStats = await stat(resolvedInput, { bigint: true });
    canonicalInput = await realpath(resolvedInput);
  } catch {
    throw inputIoError();
  }
  if (!inputStats.isFile()) {
    throw inputIoError();
  }

  const outputLinkStats = await optionalLstat(resolvedOutput);
  if (outputLinkStats !== undefined) {
    let outputStats: BigIntStats | undefined;
    let canonicalOutput: string | undefined;
    try {
      outputStats = await stat(resolvedOutput, { bigint: true });
      canonicalOutput = await realpath(resolvedOutput);
    } catch (error) {
      if (nodeErrorCode(error) !== 'ENOENT') {
        throw outputIoError();
      }
    }

    if (
      (outputStats !== undefined && sameFile(inputStats, outputStats)) ||
      canonicalOutput === canonicalInput
    ) {
      throw identityError();
    }
    if (!force) {
      throw outputExistsError();
    }
    if (
      (!outputLinkStats.isFile() && !outputLinkStats.isSymbolicLink()) ||
      (outputStats !== undefined && !outputStats.isFile())
    ) {
      throw outputIoError();
    }
  }

  return Object.freeze({
    inputPath: resolvedInput,
    outputPath: resolvedOutput,
    outputExists: outputLinkStats !== undefined,
  });
}

export class AtomicOutputWriter {
  readonly outputPath: string;
  readonly tempPath: string;
  private handle: FileHandle | undefined;
  private published = false;
  private tempRemoved = false;

  private constructor(outputPath: string, tempPath: string, handle: FileHandle) {
    this.outputPath = outputPath;
    this.tempPath = tempPath;
    this.handle = handle;
  }

  static async create(outputPath: string): Promise<AtomicOutputWriter> {
    const outputDirectory = dirname(outputPath);
    const outputName = basename(outputPath);

    for (let attempt = 0; attempt < TEMP_CREATE_ATTEMPTS; attempt += 1) {
      const suffix = randomBytes(12).toString('hex');
      const tempPath = resolve(
        outputDirectory,
        '.' + outputName + '.nexus-lens-' + process.pid.toString(10) + '-' + suffix + '.tmp',
      );
      try {
        const handle = await open(tempPath, 'wx', 0o600);
        return new AtomicOutputWriter(outputPath, tempPath, handle);
      } catch (error) {
        if (nodeErrorCode(error) !== 'EEXIST') {
          throw outputIoError();
        }
      }
    }

    throw outputIoError();
  }

  async writeLine(canonicalJsonText: string): Promise<void> {
    if (this.handle === undefined || this.published) {
      throw outputIoError();
    }
    try {
      await this.handle.writeFile(canonicalJsonText + '\n', { encoding: 'utf8' });
    } catch {
      throw outputIoError();
    }
  }

  async commit(force: boolean): Promise<void> {
    if (this.handle === undefined || this.published) {
      throw outputIoError();
    }

    try {
      await this.handle.sync();
      await this.handle.close();
      this.handle = undefined;

      if (force) {
        await rename(this.tempPath, this.outputPath);
        this.tempRemoved = true;
        this.published = true;
      } else {
        try {
          await link(this.tempPath, this.outputPath);
        } catch (error) {
          if (nodeErrorCode(error) === 'EEXIST') {
            throw outputExistsError();
          }
          throw error;
        }
        this.published = true;
        await unlink(this.tempPath);
        this.tempRemoved = true;
      }
    } catch (error) {
      if (error instanceof SafeOutputError) {
        throw error;
      }
      throw outputIoError();
    }
  }

  async abort(): Promise<void> {
    if (this.handle !== undefined) {
      try {
        await this.handle.close();
      } catch {
        // Cleanup remains best effort and never changes the primary diagnostic.
      }
      this.handle = undefined;
    }
    if (!this.tempRemoved) {
      try {
        await unlink(this.tempPath);
        this.tempRemoved = true;
      } catch (error) {
        if (nodeErrorCode(error) === 'ENOENT') {
          this.tempRemoved = true;
        }
      }
    }
  }
}
