import {
  serializeRedactionSummary,
  type RedactionSummary,
  type RedactionSummaryJson,
} from '@nexus-lens/redaction';
import type { TraceReadSummary } from '@nexus-lens/trace-reader';

import {
  CLI_EXIT_CODES,
  type CliCommandName,
  type CliDiagnostic,
  type CliExitCode,
  type CliIo,
} from './types.js';

export interface TraceReadSummaryJson {
  readonly bytesRead: string;
  readonly linesCompleted: string;
  readonly eventsAccepted: string;
  readonly eventsRejected: string;
  readonly eventsIgnored: string;
  readonly diagnosticsEmitted: string;
  readonly peakBufferedLineBytes: string;
  readonly terminatedEarly: boolean;
  readonly terminationCode?: string;
}

export interface BenchmarkValidateSummary {
  readonly suiteId: string;
  readonly suiteVersion: string;
  readonly suiteDigest: string;
  readonly casesDeclared: bigint;
  readonly configurationsDeclared: bigint;
  readonly repetitionsPerCase: bigint;
}

export interface BenchmarkCompareSummary {
  readonly comparisonId: string;
  readonly suiteDigest: string;
  readonly runSetDigest: string;
  readonly comparatorVersion: string;
  readonly importedRuns: bigint;
  readonly nonDominatedCount: bigint;
  readonly dominatedCount: bigint;
  readonly ineligibleCount: bigint;
}

export interface BenchmarkReportSummary {
  readonly comparisonId: string;
  readonly rendererVersion: string;
  readonly configurationsRendered: bigint;
  readonly dimensionsRendered: bigint;
  readonly bytesWritten: bigint;
}

export interface CliExecutionReport {
  readonly command: CliCommandName;
  readonly ok: boolean;
  readonly exitCode: CliExitCode;
  readonly diagnostics: ReadonlyArray<CliDiagnostic>;
  readonly readerSummary?: TraceReadSummary;
  readonly redactionSummary?: RedactionSummary;
  readonly eventsWritten?: bigint;
  readonly analysisSummary?: AnalysisExecutionSummary;
  readonly reportSummary?: ReportExecutionSummary;
  readonly benchmarkValidateSummary?: BenchmarkValidateSummary;
  readonly benchmarkCompareSummary?: BenchmarkCompareSummary;
  readonly benchmarkReportSummary?: BenchmarkReportSummary;
}

export interface AnalysisExecutionSummary {
  readonly analysisId: string;
  readonly analyzerVersion: string;
  readonly ruleSetVersions: readonly string[];
  readonly metricsProduced: bigint;
  readonly findingsProduced: bigint;
  readonly limitationsProduced: bigint;
}

export interface ReportExecutionSummary {
  readonly analysisId: string;
  readonly rendererVersion: string;
  readonly metricsRendered: bigint;
  readonly findingsRendered: bigint;
  readonly limitationsRendered: bigint;
  readonly bytesWritten: bigint;
}

interface AnalysisExecutionSummaryJson {
  readonly analysisId: string;
  readonly analyzerVersion: string;
  readonly ruleSetVersions: readonly string[];
  readonly metricsProduced: string;
  readonly findingsProduced: string;
  readonly limitationsProduced: string;
}

interface ReportExecutionSummaryJson {
  readonly analysisId: string;
  readonly rendererVersion: string;
  readonly metricsRendered: string;
  readonly findingsRendered: string;
  readonly limitationsRendered: string;
  readonly bytesWritten: string;
}

interface BenchmarkValidateSummaryJson {
  readonly suiteId: string;
  readonly suiteVersion: string;
  readonly suiteDigest: string;
  readonly casesDeclared: string;
  readonly configurationsDeclared: string;
  readonly repetitionsPerCase: string;
}

interface BenchmarkCompareSummaryJson {
  readonly comparisonId: string;
  readonly suiteDigest: string;
  readonly runSetDigest: string;
  readonly comparatorVersion: string;
  readonly importedRuns: string;
  readonly nonDominatedCount: string;
  readonly dominatedCount: string;
  readonly ineligibleCount: string;
}

interface BenchmarkReportSummaryJson {
  readonly comparisonId: string;
  readonly rendererVersion: string;
  readonly configurationsRendered: string;
  readonly dimensionsRendered: string;
  readonly bytesWritten: string;
}

interface CliExecutionReportJson {
  readonly command: CliCommandName;
  readonly ok: boolean;
  readonly exitCode: CliExitCode;
  readonly diagnostics: ReadonlyArray<CliDiagnostic>;
  readonly readerSummary?: TraceReadSummaryJson;
  readonly redactionSummary?: RedactionSummaryJson;
  readonly eventsWritten?: string;
  readonly analysisSummary?: AnalysisExecutionSummaryJson;
  readonly reportSummary?: ReportExecutionSummaryJson;
  readonly benchmarkValidateSummary?: BenchmarkValidateSummaryJson;
  readonly benchmarkCompareSummary?: BenchmarkCompareSummaryJson;
  readonly benchmarkReportSummary?: BenchmarkReportSummaryJson;
}

function serializeAnalysisSummary(summary: AnalysisExecutionSummary): AnalysisExecutionSummaryJson {
  return {
    analysisId: summary.analysisId,
    analyzerVersion: summary.analyzerVersion,
    ruleSetVersions: [...summary.ruleSetVersions],
    metricsProduced: summary.metricsProduced.toString(10),
    findingsProduced: summary.findingsProduced.toString(10),
    limitationsProduced: summary.limitationsProduced.toString(10),
  };
}

function serializeReportSummary(summary: ReportExecutionSummary): ReportExecutionSummaryJson {
  return {
    analysisId: summary.analysisId,
    rendererVersion: summary.rendererVersion,
    metricsRendered: summary.metricsRendered.toString(10),
    findingsRendered: summary.findingsRendered.toString(10),
    limitationsRendered: summary.limitationsRendered.toString(10),
    bytesWritten: summary.bytesWritten.toString(10),
  };
}

function serializeBenchmarkValidateSummary(
  summary: BenchmarkValidateSummary,
): BenchmarkValidateSummaryJson {
  return {
    suiteId: summary.suiteId,
    suiteVersion: summary.suiteVersion,
    suiteDigest: summary.suiteDigest,
    casesDeclared: summary.casesDeclared.toString(10),
    configurationsDeclared: summary.configurationsDeclared.toString(10),
    repetitionsPerCase: summary.repetitionsPerCase.toString(10),
  };
}

function serializeBenchmarkCompareSummary(
  summary: BenchmarkCompareSummary,
): BenchmarkCompareSummaryJson {
  return {
    comparisonId: summary.comparisonId,
    suiteDigest: summary.suiteDigest,
    runSetDigest: summary.runSetDigest,
    comparatorVersion: summary.comparatorVersion,
    importedRuns: summary.importedRuns.toString(10),
    nonDominatedCount: summary.nonDominatedCount.toString(10),
    dominatedCount: summary.dominatedCount.toString(10),
    ineligibleCount: summary.ineligibleCount.toString(10),
  };
}

function serializeBenchmarkReportSummary(
  summary: BenchmarkReportSummary,
): BenchmarkReportSummaryJson {
  return {
    comparisonId: summary.comparisonId,
    rendererVersion: summary.rendererVersion,
    configurationsRendered: summary.configurationsRendered.toString(10),
    dimensionsRendered: summary.dimensionsRendered.toString(10),
    bytesWritten: summary.bytesWritten.toString(10),
  };
}

function serializeReadSummary(summary: TraceReadSummary): TraceReadSummaryJson {
  return {
    bytesRead: summary.bytesRead.toString(10),
    linesCompleted: summary.linesCompleted.toString(10),
    eventsAccepted: summary.eventsAccepted.toString(10),
    eventsRejected: summary.eventsRejected.toString(10),
    eventsIgnored: summary.eventsIgnored.toString(10),
    diagnosticsEmitted: summary.diagnosticsEmitted.toString(10),
    peakBufferedLineBytes: summary.peakBufferedLineBytes.toString(10),
    terminatedEarly: summary.terminatedEarly,
    ...(summary.terminationCode === undefined ? {} : { terminationCode: summary.terminationCode }),
  };
}

function serializeReport(report: CliExecutionReport): CliExecutionReportJson {
  return {
    command: report.command,
    ok: report.ok,
    exitCode: report.exitCode,
    diagnostics: report.diagnostics,
    ...(report.readerSummary === undefined
      ? {}
      : { readerSummary: serializeReadSummary(report.readerSummary) }),
    ...(report.redactionSummary === undefined
      ? {}
      : { redactionSummary: serializeRedactionSummary(report.redactionSummary) }),
    ...(report.eventsWritten === undefined
      ? {}
      : { eventsWritten: report.eventsWritten.toString(10) }),
    ...(report.analysisSummary === undefined
      ? {}
      : { analysisSummary: serializeAnalysisSummary(report.analysisSummary) }),
    ...(report.reportSummary === undefined
      ? {}
      : { reportSummary: serializeReportSummary(report.reportSummary) }),
    ...(report.benchmarkValidateSummary === undefined
      ? {}
      : {
          benchmarkValidateSummary: serializeBenchmarkValidateSummary(
            report.benchmarkValidateSummary,
          ),
        }),
    ...(report.benchmarkCompareSummary === undefined
      ? {}
      : {
          benchmarkCompareSummary: serializeBenchmarkCompareSummary(report.benchmarkCompareSummary),
        }),
    ...(report.benchmarkReportSummary === undefined
      ? {}
      : {
          benchmarkReportSummary: serializeBenchmarkReportSummary(report.benchmarkReportSummary),
        }),
  };
}

function formatPath(path: ReadonlyArray<string | number>): string {
  return '$' + path.map((segment) => '[' + JSON.stringify(segment) + ']').join('');
}

function formatDiagnostic(diagnostic: CliDiagnostic): string {
  const location = diagnostic.line === undefined ? '' : ' line ' + diagnostic.line.toString(10);
  const path = diagnostic.path === undefined ? '' : ' at ' + formatPath(diagnostic.path);
  return (
    diagnostic.severity.toUpperCase() +
    ' ' +
    diagnostic.code +
    location +
    path +
    ': ' +
    diagnostic.message +
    '\n'
  );
}

export function exitCodeForDiagnostics(diagnostics: ReadonlyArray<CliDiagnostic>): CliExitCode {
  const errors = diagnostics.filter((diagnostic) => diagnostic.severity === 'error');
  if (errors.length === 0) {
    return CLI_EXIT_CODES.success;
  }
  if (
    errors.some(
      (diagnostic) => diagnostic.category === 'security' || diagnostic.category === 'policy',
    )
  ) {
    return CLI_EXIT_CODES.security;
  }
  if (errors.some((diagnostic) => diagnostic.category === 'resource')) {
    return CLI_EXIT_CODES.resource;
  }
  if (errors.some((diagnostic) => diagnostic.category === 'io')) {
    return CLI_EXIT_CODES.io;
  }
  return CLI_EXIT_CODES.validation;
}

export function emitExecutionReport(io: CliIo, report: CliExecutionReport, json: boolean): void {
  if (json) {
    io.stdout.write(JSON.stringify(serializeReport(report)) + '\n');
    return;
  }

  for (const diagnostic of report.diagnostics) {
    const destination = diagnostic.severity === 'error' ? io.stderr : io.stdout;
    destination.write(formatDiagnostic(diagnostic));
  }

  const accepted = report.readerSummary?.eventsAccepted ?? report.eventsWritten ?? 0n;
  let status: string;
  if (report.command === 'redact') {
    status = report.ok
      ? 'Redacted ' + accepted.toString(10) + ' event(s).\n'
      : 'Redaction failed; no new output was published.\n';
  } else if (report.command === 'analyze') {
    status = report.ok
      ? 'Analyzed ' +
        accepted.toString(10) +
        ' event(s); produced ' +
        (report.analysisSummary?.findingsProduced ?? 0n).toString(10) +
        ' finding(s).\n'
      : 'Analysis failed; no new output was published.\n';
  } else if (report.command === 'report') {
    status = report.ok
      ? 'Rendered a self-contained report for analysis ' +
        (report.reportSummary?.analysisId ?? 'unknown') +
        '.\n'
      : 'Report rendering failed; no new output was published.\n';
  } else if (report.command === 'benchmark validate') {
    status = report.ok
      ? 'Validated benchmark suite ' +
        (report.benchmarkValidateSummary?.suiteId ?? 'unknown') +
        ' (' +
        (report.benchmarkValidateSummary?.casesDeclared ?? 0n).toString(10) +
        ' case(s), ' +
        (report.benchmarkValidateSummary?.configurationsDeclared ?? 0n).toString(10) +
        ' configuration(s)).\n'
      : 'Benchmark suite validation failed.\n';
  } else if (report.command === 'benchmark compare') {
    status = report.ok
      ? 'Compared ' +
        (report.benchmarkCompareSummary?.importedRuns ?? 0n).toString(10) +
        ' run(s); non-dominated candidates: ' +
        (report.benchmarkCompareSummary?.nonDominatedCount ?? 0n).toString(10) +
        '.\n'
      : 'Benchmark comparison failed; no new output was published.\n';
  } else if (report.command === 'benchmark report') {
    status = report.ok
      ? 'Rendered a self-contained benchmark comparison report for ' +
        (report.benchmarkReportSummary?.comparisonId ?? 'unknown') +
        '.\n'
      : 'Benchmark report rendering failed; no new output was published.\n';
  } else {
    status = report.ok
      ? 'Validated ' + accepted.toString(10) + ' event(s).\n'
      : 'Validation failed.\n';
  }
  (report.ok ? io.stdout : io.stderr).write(status);
}
