import { spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, readdir, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  computeSuiteDigest,
  parseBenchmarkSuite,
  serializeBenchmarkSuiteJsonText,
} from '@nexus-lens/benchmark-model';
import {
  computeAnalysisId,
  serializeLensAnalysisJsonText,
  parseLensAnalysis,
} from '@nexus-lens/report-model';
import { describe, expect, it } from 'vitest';

import { runCli, type CliIo } from '../src/index.js';

const cliPath = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
const networkGuardPath = fileURLToPath(new URL('./helpers/deny-network.mjs', import.meta.url));
const legacyAnalysisPath = fileURLToPath(
  new URL(
    '../../../tests/fixtures/analysis/legacy-analyzer-v0.1.0.canonical.jsonl',
    import.meta.url,
  ),
);
const exampleSuitePath = fileURLToPath(
  new URL('../../../examples/benchmarks/fictional-support-triage/suite.json', import.meta.url),
);
const exampleRunSetPath = fileURLToPath(
  new URL('../../../examples/benchmarks/fictional-support-triage/run-set.json', import.meta.url),
);

const DIGEST_CASE = 'sha256:' + '1'.repeat(64);
const DIGEST_CFG_A = 'sha256:' + 'a'.repeat(64);
const DIGEST_CFG_B = 'sha256:' + 'b'.repeat(64);
const DIGEST_ANALYZER_CFG = 'sha256:' + '9'.repeat(64);

class CaptureWriter {
  value = '';
  write(text: string): void {
    this.value += text;
  }
}

function captureIo(): {
  readonly io: CliIo;
  readonly stdout: CaptureWriter;
  readonly stderr: CaptureWriter;
} {
  const stdout = new CaptureWriter();
  const stderr = new CaptureWriter();
  return { io: { stdout, stderr }, stdout, stderr };
}

async function withTempDirectory(run: (directory: string) => Promise<void>): Promise<void> {
  const directory = await mkdtemp(join(tmpdir(), 'nexus-lens-bench-cli-'));
  try {
    await run(directory);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

function buildAnalysisJson(
  traceChar: string,
  costMicros: string,
  durationMs: string,
  qualityNum: string,
  correctionMs: string,
): string {
  const traceDigest = 'sha256:' + traceChar.repeat(64);
  const analysisId = computeAnalysisId({
    traceDigest,
    configurationDigest: DIGEST_ANALYZER_CFG,
    analyzerVersion: '0.2.0',
    ruleSetVersions: ['lens.rules.standard.v0.1'],
  });
  const metrics = [
    { metricId: 'activity.tasks', labels: [], value: { kind: 'count', value: '1' } },
    { metricId: 'activity.tasks_completed', labels: [], value: { kind: 'count', value: '1' } },
    { metricId: 'activity.tasks_failed', labels: [], value: { kind: 'count', value: '0' } },
    {
      metricId: 'cost.total',
      labels: [{ name: 'currency', value: 'USD' }],
      value: {
        kind: 'money_micros',
        value: costMicros,
        currency: 'USD',
        pricingVersions: ['pricing.v1'],
      },
    },
    {
      metricId: 'duration.correction.total_ms',
      labels: [],
      value: { kind: 'duration_ms', value: correctionMs },
    },
    {
      metricId: 'duration.task.median_ms',
      labels: [],
      value: { kind: 'duration_ms', value: durationMs },
    },
    {
      metricId: 'outcomes.achieved',
      labels: [
        { name: 'outcome_type', value: 'ticket_triaged' },
        { name: 'unit', value: 'tickets' },
      ],
      value: { kind: 'count', value: '1' },
    },
    {
      metricId: 'quality.acceptance_rate',
      labels: [],
      value: { kind: 'ratio', numerator: '1', denominator: '1' },
    },
    {
      metricId: 'quality.correction_rate',
      labels: [],
      value: { kind: 'ratio', numerator: correctionMs === '0' ? '0' : '1', denominator: '1' },
    },
    {
      metricId: 'quality.outcome_score_average',
      labels: [
        { name: 'outcome_type', value: 'ticket_triaged' },
        { name: 'unit', value: 'tickets' },
      ],
      value: { kind: 'ratio', numerator: qualityNum, denominator: '100' },
    },
  ];

  const analysis = parseLensAnalysis({
    schemaVersion: 'lens.analysis.v0.1',
    analysisId,
    analyzerVersion: '0.2.0',
    ruleSetVersions: ['lens.rules.standard.v0.1'],
    traceDigest,
    configurationDigest: DIGEST_ANALYZER_CFG,
    sourceObservedThrough: '2026-09-13T00:00:00Z',
    scope: {
      inputKind: 'canonical_jsonl',
      traceSchemaVersion: 'lens.trace.v0.2',
      redactionPolicyVersion: 'lens.redaction.v0.2',
      eventCount: '10',
      sourceObservedFrom: '2026-09-13T00:00:00Z',
    },
    completeness: {
      dimensions: [
        {
          dimension: 'lifecycle',
          status: 'complete',
          observed: '1',
          eligible: '1',
          reasonCodes: [],
        },
        { dimension: 'usage', status: 'complete', observed: '1', eligible: '1', reasonCodes: [] },
        { dimension: 'pricing', status: 'complete', observed: '1', eligible: '1', reasonCodes: [] },
        {
          dimension: 'outcomes',
          status: 'complete',
          observed: '1',
          eligible: '1',
          reasonCodes: [],
        },
        { dimension: 'quality', status: 'complete', observed: '1', eligible: '1', reasonCodes: [] },
        { dimension: 'routing', status: 'complete', observed: '1', eligible: '1', reasonCodes: [] },
      ],
    },
    metrics: { items: metrics },
    findings: [],
    limitations: [],
  });
  return serializeLensAnalysisJsonText(analysis) + '\n';
}

async function createMinimalBenchmarkWorkspace(directory: string) {
  const suite = parseBenchmarkSuite({
    schemaVersion: 'lens.benchmark.suite.v0.1',
    suiteId: 'cli-bench-suite',
    suiteVersion: '1.0.0',
    title: 'CLI benchmark test suite',
    description: 'Fictional CLI test suite.',
    provenance: {
      classification: 'synthetic',
      license: 'Apache-2.0',
      sourceDescription: 'Fictional CLI test.',
    },
    allowedTraceSchemaVersions: ['lens.trace.v0.2'],
    currency: 'USD',
    repetitionsPerCase: '1',
    cases: [
      {
        caseId: 'case-001',
        caseVersion: '1.0.0',
        caseDigest: DIGEST_CASE,
        taskClass: 'support_triage',
        difficulty: 'routine',
        provenanceClassification: 'synthetic',
        expectedOutcomeType: 'ticket_triaged',
        expectedUnit: 'tickets',
        expectedQualityScale: '0_to_1',
        graderVersion: 'grader.v1',
        requireCompletion: true,
        requireAcceptance: true,
        requireQuality: true,
      },
    ],
    configurations: [
      {
        configurationId: 'cfg-alpha',
        configurationVersion: '1.0.0',
        candidateConfigurationDigest: DIGEST_CFG_A,
        runtimeId: 'fixture-runtime',
        runtimeVersion: '1.0.0',
        provider: 'fixture-provider',
        model: 'model-small',
        modelVersion: '1.0.0',
        infrastructureClass: 'hosted',
        workflowVersion: 'wf.v1',
        toolCatalogVersion: 'tc.v1',
        contextPolicyVersion: 'ctx.v1',
        cachePolicyVersion: 'cache.v1',
        retryPolicyVersion: 'retry.v1',
        fallbackPolicyVersion: 'fb.v1',
        timeoutPolicyVersion: 'to.v1',
        safetyPolicyVersion: 'safe.v1',
        pricingCurrency: 'USD',
        pricingVersion: 'pricing.v1',
        pricingEffectiveDate: '2026-09-01',
      },
      {
        configurationId: 'cfg-beta',
        configurationVersion: '1.0.0',
        candidateConfigurationDigest: DIGEST_CFG_B,
        runtimeId: 'fixture-runtime',
        runtimeVersion: '1.0.0',
        provider: 'fixture-provider',
        model: 'model-large',
        modelVersion: '1.0.0',
        infrastructureClass: 'hosted',
        workflowVersion: 'wf.v1',
        toolCatalogVersion: 'tc.v1',
        contextPolicyVersion: 'ctx.v1',
        cachePolicyVersion: 'cache.v1',
        retryPolicyVersion: 'retry.v1',
        fallbackPolicyVersion: 'fb.v1',
        timeoutPolicyVersion: 'to.v1',
        safetyPolicyVersion: 'safe.v1',
        pricingCurrency: 'USD',
        pricingVersion: 'pricing.v1',
        pricingEffectiveDate: '2026-09-01',
      },
    ],
    dimensions: [
      { dimensionId: 'cost_per_accepted_outcome', direction: 'minimize' },
      { dimensionId: 'end_to_end_latency_ms', direction: 'minimize' },
      { dimensionId: 'quality', direction: 'maximize' },
    ],
    guardrails: [],
  });
  const suiteDigest = computeSuiteDigest(suite);

  const suitePath = join(directory, 'suite.json');
  const runSetPath = join(directory, 'run-set.json');
  const analysesDir = join(directory, 'analyses');
  await mkdir(analysesDir, { recursive: true });
  await writeFile(suitePath, serializeBenchmarkSuiteJsonText(suite) + '\n', 'utf8');
  await writeFile(
    join(analysesDir, 'alpha.json'),
    buildAnalysisJson('1', '1000', '500', '85', '0'),
    'utf8',
  );
  await writeFile(
    join(analysesDir, 'beta.json'),
    buildAnalysisJson('2', '2500', '1100', '96', '0'),
    'utf8',
  );

  const runSet = {
    schemaVersion: 'lens.benchmark.run-set.v0.1',
    suiteDigest,
    entries: [
      {
        caseId: 'case-001',
        caseVersion: '1.0.0',
        configurationId: 'cfg-alpha',
        configurationVersion: '1.0.0',
        repetition: '1',
        analysisRef: 'analyses/alpha.json',
        candidateConfigurationDigest: DIGEST_CFG_A,
      },
      {
        caseId: 'case-001',
        caseVersion: '1.0.0',
        configurationId: 'cfg-beta',
        configurationVersion: '1.0.0',
        repetition: '1',
        analysisRef: 'analyses/beta.json',
        candidateConfigurationDigest: DIGEST_CFG_B,
      },
    ],
  };
  await writeFile(runSetPath, JSON.stringify(runSet) + '\n', 'utf8');
  return { suitePath, runSetPath, analysesDir, suiteDigest };
}

describe('nexus-lens benchmark CLI commands', () => {
  it('rejects unsupported benchmark run subcommand', async () => {
    const capture = captureIo();
    const exitCode = await runCli(['benchmark', 'run', 'suite.json', '--json'], capture.io);
    expect(exitCode).toBe(1);
    expect(JSON.parse(capture.stdout.value) as Record<string, unknown>).toMatchObject({
      command: 'cli',
      ok: false,
      exitCode: 1,
    });
  });

  it('validates, compares, and renders deterministically offline under network denial', async () => {
    await withTempDirectory(async (directory) => {
      const { suitePath, runSetPath } = await createMinimalBenchmarkWorkspace(directory);
      const comparisonA = join(directory, 'comparison-a.json');
      const comparisonB = join(directory, 'comparison-b.json');
      const reportA = join(directory, 'report-a.html');
      const reportB = join(directory, 'report-b.html');

      const runSubprocess = (args: string[]) =>
        spawnSync(process.execPath, [cliPath, ...args], {
          encoding: 'utf8',
          env: { ...process.env, NODE_OPTIONS: '--import=' + networkGuardPath },
        });

      const validated = runSubprocess(['benchmark', 'validate', suitePath, '--json']);
      expect(validated.status).toBe(0);
      expect(JSON.parse(validated.stdout) as Record<string, unknown>).toMatchObject({
        command: 'benchmark validate',
        ok: true,
        benchmarkValidateSummary: { casesDeclared: '1', configurationsDeclared: '2' },
      });

      const comparedA = runSubprocess([
        'benchmark',
        'compare',
        suitePath,
        '--runs',
        runSetPath,
        '--out',
        comparisonA,
        '--json',
      ]);
      const comparedB = runSubprocess([
        'benchmark',
        'compare',
        suitePath,
        '--runs',
        runSetPath,
        '--out',
        comparisonB,
        '--json',
      ]);
      expect(comparedA.status).toBe(0);
      expect(comparedB.status).toBe(0);
      expect(await readFile(comparisonA, 'utf8')).toBe(await readFile(comparisonB, 'utf8'));
      expect(await readFile(comparisonA, 'utf8')).not.toContain(directory);

      const reportedA = runSubprocess([
        'benchmark',
        'report',
        comparisonA,
        '--out',
        reportA,
        '--json',
      ]);
      const reportedB = runSubprocess([
        'benchmark',
        'report',
        comparisonB,
        '--out',
        reportB,
        '--json',
      ]);
      expect(reportedA.status).toBe(0);
      expect(reportedB.status).toBe(0);
      expect(await readFile(reportA, 'utf8')).toBe(await readFile(reportB, 'utf8'));
      expect(await readFile(reportA, 'utf8')).toContain("script-src 'none'");
      expect(await readFile(reportA, 'utf8')).not.toContain(directory);
    });
  });

  it('blocks symlink escapes and source/output identity collisions while preserving existing output', async () => {
    await withTempDirectory(async (directory) => {
      const outerDir = await mkdtemp(join(tmpdir(), 'nexus-lens-bench-outer-'));
      try {
        const { suitePath, runSetPath, analysesDir } =
          await createMinimalBenchmarkWorkspace(directory);
        const outsideFile = join(outerDir, 'outside.json');
        await writeFile(outsideFile, buildAnalysisJson('f', '1000', '500', '90', '0'), 'utf8');
        await rm(join(analysesDir, 'alpha.json'));
        await symlink(outsideFile, join(analysesDir, 'alpha.json'));

        const existingOutput = join(directory, 'existing-comparison.json');
        await writeFile(existingOutput, 'preserve-me\n', 'utf8');

        const escapeCapture = captureIo();
        const escapeExit = await runCli(
          [
            'benchmark',
            'compare',
            suitePath,
            '--runs',
            runSetPath,
            '--out',
            existingOutput,
            '--force',
            '--json',
          ],
          escapeCapture.io,
        );
        expect(escapeExit).toBe(2);
        expect(await readFile(existingOutput, 'utf8')).toBe('preserve-me\n');
        expect(JSON.parse(escapeCapture.stdout.value) as Record<string, unknown>).toMatchObject({
          diagnostics: [{ code: 'CLI_BENCHMARK_RUN_REF_UNSAFE' }],
        });

        // Identity collision against referenced analysis file
        await rm(join(analysesDir, 'alpha.json'));
        await writeFile(
          join(analysesDir, 'alpha.json'),
          buildAnalysisJson('1', '1000', '500', '85', '0'),
          'utf8',
        );
        const collisionCapture = captureIo();
        const collisionExit = await runCli(
          [
            'benchmark',
            'compare',
            suitePath,
            '--runs',
            runSetPath,
            '--out',
            join(analysesDir, 'alpha.json'),
            '--force',
            '--json',
          ],
          collisionCapture.io,
        );
        expect(collisionExit).toBe(2);
        expect(JSON.parse(collisionCapture.stdout.value) as Record<string, unknown>).toMatchObject({
          diagnostics: [{ code: 'CLI_SOURCE_OUTPUT_IDENTITY' }],
        });
        expect((await readdir(directory)).filter((name) => name.endsWith('.tmp'))).toEqual([]);
      } finally {
        await rm(outerDir, { recursive: true, force: true });
      }
    });
  });

  it('retains backward compatibility for rendering legacy analyzer v0.1.0 artifacts', async () => {
    await withTempDirectory(async (directory) => {
      const output = join(directory, 'legacy-report.html');
      const capture = captureIo();
      const exitCode = await runCli(
        ['report', legacyAnalysisPath, '--out', output, '--json'],
        capture.io,
      );
      expect(exitCode).toBe(0);
      expect(await readFile(output, 'utf8')).toContain('0.1.0');
    });
  });

  it('compares and renders the shipped fictional 10-case support-triage benchmark suite', async () => {
    await withTempDirectory(async (directory) => {
      const comparisonPath = join(directory, 'fictional-comparison.json');
      const reportPath = join(directory, 'fictional-report.html');

      const validateCapture = captureIo();
      expect(
        await runCli(['benchmark', 'validate', exampleSuitePath, '--json'], validateCapture.io),
      ).toBe(0);
      expect(JSON.parse(validateCapture.stdout.value) as Record<string, unknown>).toMatchObject({
        benchmarkValidateSummary: {
          suiteId: 'fictional-support-triage-v1',
          casesDeclared: '10',
          configurationsDeclared: '3',
          repetitionsPerCase: '3',
        },
      });

      const compareCapture = captureIo();
      expect(
        await runCli(
          [
            'benchmark',
            'compare',
            exampleSuitePath,
            '--runs',
            exampleRunSetPath,
            '--out',
            comparisonPath,
            '--json',
          ],
          compareCapture.io,
        ),
      ).toBe(0);
      expect(JSON.parse(compareCapture.stdout.value) as Record<string, unknown>).toMatchObject({
        benchmarkCompareSummary: {
          importedRuns: '90',
          nonDominatedCount: '2',
          dominatedCount: '1',
          ineligibleCount: '0',
        },
      });
      const comparison = JSON.parse(await readFile(comparisonPath, 'utf8')) as {
        paretoFrontier: {
          nonDominatedConfigurationIds: string[];
          dominatedConfigurationIds: string[];
        };
      };
      expect(comparison.paretoFrontier.nonDominatedConfigurationIds).toEqual([
        'cfg-economical-fast',
        'cfg-quality-focused',
      ]);
      expect(comparison.paretoFrontier.dominatedConfigurationIds).toEqual(['cfg-legacy-baseline']);

      const reportCapture = captureIo();
      expect(
        await runCli(
          ['benchmark', 'report', comparisonPath, '--out', reportPath, '--json'],
          reportCapture.io,
        ),
      ).toBe(0);
      const html = await readFile(reportPath, 'utf8');
      expect(html).toContain('cfg-economical-fast');
      expect(html).toContain('cfg-quality-focused');
      expect(html).toContain('cfg-legacy-baseline');
      expect(html).toContain("script-src 'none'");
    });
  });
});
