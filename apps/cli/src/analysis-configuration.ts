import {
  safeParseAnalyzerConfiguration,
  type AnalyzerConfiguration,
} from '@nexus-lens/report-model';
import { createStandardAnalyzerConfiguration } from '@nexus-lens/rules-standard';

import { readBoundedJsonFile } from './bounded-json.js';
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

  const value = await readBoundedJsonFile(path, {
    maxBytes: MAX_ANALYZER_CONFIGURATION_BYTES,
    createNonRegularFileError: () =>
      configurationError(
        CLI_DIAGNOSTIC_CODES.configurationIo,
        'io',
        'The analyzer configuration could not be opened as a regular file.',
      ),
    createIoError: () =>
      configurationError(
        CLI_DIAGNOSTIC_CODES.configurationIo,
        'io',
        'The analyzer configuration could not be read.',
      ),
    createLimitError: () =>
      configurationError(
        CLI_DIAGNOSTIC_CODES.configurationLimit,
        'resource',
        'The analyzer configuration exceeds the maximum supported size.',
      ),
    createInvalidJsonError: () =>
      configurationError(
        CLI_DIAGNOSTIC_CODES.configurationInvalid,
        'schema',
        'The analyzer configuration is not valid UTF-8 JSON.',
      ),
    isOwnedError: (error): error is AnalysisConfigurationError =>
      error instanceof AnalysisConfigurationError,
  });

  const parsed = safeParseAnalyzerConfiguration(value);
  if (!parsed.success) {
    throw configurationError(
      CLI_DIAGNOSTIC_CODES.configurationInvalid,
      'schema',
      'The analyzer configuration does not match lens.config.analysis.v0.1.',
    );
  }
  return parsed.data;
}
