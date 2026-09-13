export const LOCAL_REPORT_LIMITS = Object.freeze({
  htmlBytes: 134_217_728,
} as const);

export type LocalReportLimits = typeof LOCAL_REPORT_LIMITS;
