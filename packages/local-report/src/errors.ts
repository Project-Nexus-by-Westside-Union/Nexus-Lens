export const LOCAL_REPORT_DIAGNOSTIC_CODES = Object.freeze({
  resourceLimit: 'LOCAL_REPORT_RESOURCE_LIMIT',
} as const);

export class LocalReportError extends Error {
  readonly code: string;
  readonly category: 'resource';

  constructor(code: string, message: string) {
    super(message);
    this.name = 'LocalReportError';
    this.code = code;
    this.category = 'resource';
  }
}

export function reportResourceLimitError(): LocalReportError {
  return new LocalReportError(
    LOCAL_REPORT_DIAGNOSTIC_CODES.resourceLimit,
    'The local report exceeds the maximum supported output size.',
  );
}
