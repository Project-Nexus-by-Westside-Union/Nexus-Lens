import { open, type FileHandle } from 'node:fs/promises';

import {
  safeParseAnalyzerConfiguration,
  type AnalyzerConfiguration,
} from '@nexus-lens/report-model';
import { createStandardAnalyzerConfiguration } from '@nexus-lens/rules-standard';

import { CLI_DIAGNOSTIC_CODES, type CliDiagnosticCategory } from './types.js';

export const MAX_ANALYZER_CONFIGURATION_BYTES = 1_048_576;

export class AnalysisConfigurationError extends Error {
  readonly code: string;
  readonly category: CliDiagnosticCategory;

  constructor(code: string, category: CliDiagnosticCategory, message: string) {
    super(message);
    this.name = 'AnalysisConfigurationError';
    this.code = code;
    this.category = category;
  }
}

function configurationError(
  code: string,
  category: CliDiagnosticCategory,
  message: string,
): AnalysisConfigurationError {
  return new AnalysisConfigurationError(code, category, message);
}

export async function loadAnalyzerConfiguration(
  path: string | undefined,
): Promise<AnalyzerConfiguration> {
  if (path === undefined) {
    return createStandardAnalyzerConfiguration();
  }

  let handle: FileHandle | undefined;
  try {
    handle = await open(path, 'r');
    const stats = await handle.stat();
    if (!stats.isFile()) {
      throw configurationError(
        CLI_DIAGNOSTIC_CODES.configurationIo,
        'io',
        'The analyzer configuration could not be opened as a regular file.',
      );
    }
    if (stats.size > MAX_ANALYZER_CONFIGURATION_BYTES) {
      throw configurationError(
        CLI_DIAGNOSTIC_CODES.configurationLimit,
        'resource',
        'The analyzer configuration exceeds the maximum supported size.',
      );
    }

    const buffer = Buffer.allocUnsafe(MAX_ANALYZER_CONFIGURATION_BYTES + 1);
    const { bytesRead } = await handle.read(buffer, 0, buffer.length, 0);
    if (bytesRead > MAX_ANALYZER_CONFIGURATION_BYTES) {
      throw configurationError(
        CLI_DIAGNOSTIC_CODES.configurationLimit,
        'resource',
        'The analyzer configuration exceeds the maximum supported size.',
      );
    }

    let value: unknown;
    try {
      const text = new TextDecoder('utf-8', { fatal: true }).decode(buffer.subarray(0, bytesRead));
      value = JSON.parse(text) as unknown;
    } catch {
      throw configurationError(
        CLI_DIAGNOSTIC_CODES.configurationInvalid,
        'schema',
        'The analyzer configuration is not valid UTF-8 JSON.',
      );
    }

    const parsed = safeParseAnalyzerConfiguration(value);
    if (!parsed.success) {
      throw configurationError(
        CLI_DIAGNOSTIC_CODES.configurationInvalid,
        'schema',
        'The analyzer configuration does not match lens.config.analysis.v0.1.',
      );
    }
    return parsed.data;
  } catch (error) {
    if (error instanceof AnalysisConfigurationError) {
      throw error;
    }
    throw configurationError(
      CLI_DIAGNOSTIC_CODES.configurationIo,
      'io',
      'The analyzer configuration could not be read.',
    );
  } finally {
    await handle?.close();
  }
}
