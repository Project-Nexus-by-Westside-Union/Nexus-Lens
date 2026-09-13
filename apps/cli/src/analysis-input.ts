import { open, type FileHandle } from 'node:fs/promises';

import { safeParseLensAnalysis, type LensAnalysis } from '@nexus-lens/report-model';

import { CLI_DIAGNOSTIC_CODES, type CliDiagnosticCategory } from './types.js';

export const MAX_ANALYSIS_INPUT_BYTES = 67_108_864;

export class AnalysisInputError extends Error {
  readonly code: string;
  readonly category: CliDiagnosticCategory;

  constructor(code: string, category: CliDiagnosticCategory, message: string) {
    super(message);
    this.name = 'AnalysisInputError';
    this.code = code;
    this.category = category;
  }
}

function analysisInputError(
  code: string,
  category: CliDiagnosticCategory,
  message: string,
): AnalysisInputError {
  return new AnalysisInputError(code, category, message);
}

export async function loadAnalysisInput(path: string): Promise<LensAnalysis> {
  let handle: FileHandle | undefined;
  try {
    handle = await open(path, 'r');
    const stats = await handle.stat();
    if (!stats.isFile()) {
      throw analysisInputError(
        CLI_DIAGNOSTIC_CODES.inputIo,
        'io',
        'The analysis input could not be opened as a regular file.',
      );
    }
    if (!Number.isSafeInteger(stats.size) || stats.size > MAX_ANALYSIS_INPUT_BYTES) {
      throw analysisInputError(
        CLI_DIAGNOSTIC_CODES.analysisInputLimit,
        'resource',
        'The analysis input exceeds the maximum supported size.',
      );
    }

    const buffer = Buffer.allocUnsafe(stats.size + 1);
    const { bytesRead } = await handle.read(buffer, 0, buffer.length, 0);
    if (bytesRead > MAX_ANALYSIS_INPUT_BYTES) {
      throw analysisInputError(
        CLI_DIAGNOSTIC_CODES.analysisInputLimit,
        'resource',
        'The analysis input exceeds the maximum supported size.',
      );
    }
    if (bytesRead !== stats.size) {
      throw analysisInputError(
        CLI_DIAGNOSTIC_CODES.inputIo,
        'io',
        'The analysis input changed while it was being read.',
      );
    }

    let value: unknown;
    try {
      const text = new TextDecoder('utf-8', { fatal: true }).decode(buffer.subarray(0, bytesRead));
      value = JSON.parse(text) as unknown;
    } catch {
      throw analysisInputError(
        CLI_DIAGNOSTIC_CODES.analysisInputInvalid,
        'schema',
        'The analysis input is not valid UTF-8 JSON.',
      );
    }

    const parsed = safeParseLensAnalysis(value);
    if (!parsed.success) {
      throw analysisInputError(
        CLI_DIAGNOSTIC_CODES.analysisInputInvalid,
        'schema',
        'The analysis input does not match lens.analysis.v0.1.',
      );
    }
    return parsed.data;
  } catch (error) {
    if (error instanceof AnalysisInputError) {
      throw error;
    }
    throw analysisInputError(
      CLI_DIAGNOSTIC_CODES.inputIo,
      'io',
      'The analysis input could not be read.',
    );
  } finally {
    if (handle !== undefined) {
      try {
        await handle.close();
      } catch {
        // Closing a read-only handle is best effort and cannot expose the input.
      }
    }
  }
}
