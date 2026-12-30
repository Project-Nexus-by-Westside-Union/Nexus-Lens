import { safeParseLensAnalysis, type LensAnalysis } from '@nexus-lens/report-model';

import { readBoundedJsonFile } from './bounded-json.js';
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
  const value = await readBoundedJsonFile(path, {
    maxBytes: MAX_ANALYSIS_INPUT_BYTES,
    createNonRegularFileError: () =>
      analysisInputError(
        CLI_DIAGNOSTIC_CODES.inputIo,
        'io',
        'The analysis input could not be opened as a regular file.',
      ),
    createIoError: () =>
      analysisInputError(
        CLI_DIAGNOSTIC_CODES.inputIo,
        'io',
        'The analysis input could not be read.',
      ),
    createLimitError: () =>
      analysisInputError(
        CLI_DIAGNOSTIC_CODES.analysisInputLimit,
        'resource',
        'The analysis input exceeds the maximum supported size.',
      ),
    createInvalidJsonError: () =>
      analysisInputError(
        CLI_DIAGNOSTIC_CODES.analysisInputInvalid,
        'schema',
        'The analysis input is not valid UTF-8 JSON.',
      ),
    isOwnedError: (error): error is AnalysisInputError => error instanceof AnalysisInputError,
  });

  const parsed = safeParseLensAnalysis(value);
  if (!parsed.success) {
    throw analysisInputError(
      CLI_DIAGNOSTIC_CODES.analysisInputInvalid,
      'schema',
      'The analysis input does not match lens.analysis.v0.1.',
    );
  }
  return parsed.data;
}
