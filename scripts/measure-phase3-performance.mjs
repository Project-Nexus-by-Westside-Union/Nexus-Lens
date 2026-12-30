import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';

import {
  computeSuiteDigest,
  parseBenchmarkRunSet,
  parseBenchmarkSuite,
  serializeBenchmarkRunSetJsonText,
  serializeBenchmarkSuiteJsonText,
} from '../packages/benchmark-model/dist/index.js';
import {
  computeAnalysisId,
  parseLensAnalysis,
  serializeLensAnalysisJsonText,
} from '../packages/report-model/dist/index.js';
import { runCli } from '../apps/cli/dist/index.js';

function sha256(text) {
  return 'sha256:' + createHash('sha256').update(text, 'utf8').digest('hex');
}

function normalizeRssBytes(maxRss) {
  // Node.js process.resourceUsage().maxRSS is reported in KiB on POSIX platforms.
  return maxRss * 1024;
}

const ANALYZER_CONFIG_DIGEST = sha256('nexus-lens-phase3-perf-config');

function makeSyntheticAnalysis(configIndex, caseIndex, rep) {
  const traceDigest = sha256(`perf:${configIndex}:${caseIndex}:${rep}`);
  const ruleSetVersions = ['lens.rules.standard.v0.1'];
  const analysisId = computeAnalysisId({
    traceDigest,
    configurationDigest: ANALYZER_CONFIG_DIGEST,
    analyzerVersion: '0.2.0',
    ruleSetVersions,
  });
  const cost = configIndex === 0 ? 1100 + (caseIndex % 50) : 2400 + (caseIndex % 50);
  const duration = configIndex === 0 ? 600 + (caseIndex % 100) : 1100 + (caseIndex % 100);
  const quality = configIndex === 0 ? 86 : 95;
  const correctionMs = configIndex === 0 ? 250 : 0;

  return serializeLensAnalysisJsonText(
    parseLensAnalysis({
      schemaVersion: 'lens.analysis.v0.1',
      analysisId,
      analyzerVersion: '0.2.0',
      ruleSetVersions,
      traceDigest,
      configurationDigest: ANALYZER_CONFIG_DIGEST,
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
          {
            dimension: 'pricing',
            status: 'complete',
            observed: '1',
            eligible: '1',
            reasonCodes: [],
          },
          {
            dimension: 'outcomes',
            status: 'complete',
            observed: '1',
            eligible: '1',
            reasonCodes: [],
          },
          {
            dimension: 'quality',
            status: 'complete',
            observed: '1',
            eligible: '1',
            reasonCodes: [],
          },
          {
            dimension: 'routing',
            status: 'complete',
            observed: '1',
            eligible: '1',
            reasonCodes: [],
          },
        ],
      },
      metrics: {
        items: [
          { metricId: 'activity.tasks', labels: [], value: { kind: 'count', value: '1' } },
          {
            metricId: 'activity.tasks_completed',
            labels: [],
            value: { kind: 'count', value: '1' },
          },
          { metricId: 'activity.tasks_failed', labels: [], value: { kind: 'count', value: '0' } },
          {
            metricId: 'cost.total',
            labels: [{ name: 'currency', value: 'USD' }],
            value: {
              kind: 'money_micros',
              value: String(cost),
              currency: 'USD',
              pricingVersions: ['perf.pricing.v1'],
            },
          },
          {
            metricId: 'duration.correction.total_ms',
            labels: [],
            value: { kind: 'duration_ms', value: String(correctionMs) },
          },
          {
            metricId: 'duration.task.median_ms',
            labels: [],
            value: { kind: 'duration_ms', value: String(duration) },
          },
          {
            metricId: 'outcomes.achieved',
            labels: [
              { name: 'outcome_type', value: 'perf_outcome' },
              { name: 'unit', value: 'items' },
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
            value: { kind: 'ratio', numerator: correctionMs > 0 ? '1' : '0', denominator: '1' },
          },
          {
            metricId: 'quality.outcome_score_average',
            labels: [
              { name: 'outcome_type', value: 'perf_outcome' },
              { name: 'unit', value: 'items' },
            ],
            value: { kind: 'ratio', numerator: String(quality), denominator: '100' },
          },
        ],
      },
      findings: [],
      limitations: [],
    }),
  );
}

async function main() {
  const casesCount = 500;
  const configsCount = 2;
  const repsCount = 10;
  const totalRuns = casesCount * configsCount * repsCount;
  const workDir = await mkdtemp(join(tmpdir(), 'nexus-lens-phase3-perf-'));

  try {
    const cases = Array.from({ length: casesCount }, (_, index) => {
      const id = `case-${String(index + 1).padStart(4, '0')}`;
      return {
        caseId: id,
        caseVersion: '1.0.0',
        caseDigest: sha256(`perf-case:${id}`),
        taskClass: 'perf_synthetic',
        difficulty: 'routine',
        provenanceClassification: 'synthetic',
        expectedOutcomeType: 'perf_outcome',
        expectedUnit: 'items',
        expectedQualityScale: '0_to_1',
        graderVersion: 'perf.grader.v1',
        requireCompletion: true,
        requireAcceptance: true,
        requireQuality: true,
      };
    });

    const configs = ['cfg-perf-fast', 'cfg-perf-quality'].map((id, index) => ({
      configurationId: id,
      configurationVersion: '1.0.0',
      candidateConfigurationDigest: sha256(`perf-cfg:${id}`),
      runtimeId: 'perf-runtime',
      runtimeVersion: '1.0.0',
      provider: 'perf-provider',
      model: index === 0 ? 'perf-model-mini' : 'perf-model-pro',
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
      pricingVersion: 'perf.pricing.v1',
      pricingEffectiveDate: '2026-09-01',
    }));

    const suite = parseBenchmarkSuite({
      schemaVersion: 'lens.benchmark.suite.v0.1',
      suiteId: 'phase3-perf-10k',
      suiteVersion: '1.0.0',
      title: 'Phase 3 10,000-run performance measurement suite',
      description: 'Synthetic performance harness for Phase 3 comparison.',
      provenance: {
        classification: 'synthetic',
        license: 'Apache-2.0',
        sourceDescription: 'Ephemeral performance measurement fixture.',
      },
      allowedTraceSchemaVersions: ['lens.trace.v0.2'],
      currency: 'USD',
      repetitionsPerCase: String(repsCount),
      cases,
      configurations: configs,
      dimensions: [
        { dimensionId: 'cost_per_accepted_outcome', direction: 'minimize' },
        { dimensionId: 'end_to_end_latency_ms', direction: 'minimize' },
        { dimensionId: 'human_correction_time_ms', direction: 'minimize' },
        { dimensionId: 'quality', direction: 'maximize' },
      ],
      guardrails: [],
    });

    const suiteDigest = computeSuiteDigest(suite);
    const analysesDir = join(workDir, 'analyses');
    await mkdir(analysesDir, { recursive: true });

    const entries = [];
    for (let cfgIndex = 0; cfgIndex < configs.length; cfgIndex += 1) {
      const cfg = configs[cfgIndex];
      const cfgDir = join(analysesDir, cfg.configurationId);
      await mkdir(cfgDir, { recursive: true });
      for (let caseIndex = 0; caseIndex < cases.length; caseIndex += 1) {
        const caseSpec = cases[caseIndex];
        for (let rep = 1; rep <= repsCount; rep += 1) {
          const ref = `analyses/${cfg.configurationId}/${caseSpec.caseId}-r${rep}.json`;
          await writeFile(
            join(workDir, ref),
            makeSyntheticAnalysis(cfgIndex, caseIndex, rep) + '\n',
            'utf8',
          );
          entries.push({
            caseId: caseSpec.caseId,
            caseVersion: '1.0.0',
            configurationId: cfg.configurationId,
            configurationVersion: '1.0.0',
            repetition: String(rep),
            analysisRef: ref,
            candidateConfigurationDigest: cfg.candidateConfigurationDigest,
          });
        }
      }
    }

    const suitePath = join(workDir, 'suite.json');
    const runSetPath = join(workDir, 'run-set.json');
    await writeFile(suitePath, serializeBenchmarkSuiteJsonText(suite) + '\n', 'utf8');
    await writeFile(
      runSetPath,
      serializeBenchmarkRunSetJsonText(
        parseBenchmarkRunSet({
          schemaVersion: 'lens.benchmark.run-set.v0.1',
          suiteDigest,
          entries,
        }),
      ) + '\n',
      'utf8',
    );

    const comparison1 = join(workDir, 'comparison-1.json');
    const comparison2 = join(workDir, 'comparison-2.json');
    const report1 = join(workDir, 'report-1.html');
    const report2 = join(workDir, 'report-2.html');

    const nullIo = { stdout: { write: () => {} }, stderr: { write: () => {} } };

    const compareStart1 = performance.now();
    const compareExit1 = await runCli(
      ['benchmark', 'compare', suitePath, '--runs', runSetPath, '--out', comparison1, '--json'],
      nullIo,
    );
    const compareElapsed1 = performance.now() - compareStart1;
    if (compareExit1 !== 0) throw new Error(`Compare run 1 failed with exit ${compareExit1}`);

    const compareStart2 = performance.now();
    const compareExit2 = await runCli(
      ['benchmark', 'compare', suitePath, '--runs', runSetPath, '--out', comparison2, '--json'],
      nullIo,
    );
    const compareElapsed2 = performance.now() - compareStart2;
    if (compareExit2 !== 0) throw new Error(`Compare run 2 failed with exit ${compareExit2}`);

    const reportStart1 = performance.now();
    const reportExit1 = await runCli(
      ['benchmark', 'report', comparison1, '--out', report1, '--json'],
      nullIo,
    );
    const reportElapsed1 = performance.now() - reportStart1;
    if (reportExit1 !== 0) throw new Error(`Report run 1 failed with exit ${reportExit1}`);

    const reportStart2 = performance.now();
    const reportExit2 = await runCli(
      ['benchmark', 'report', comparison2, '--out', report2, '--json'],
      nullIo,
    );
    const reportElapsed2 = performance.now() - reportStart2;
    if (reportExit2 !== 0) throw new Error(`Report run 2 failed with exit ${reportExit2}`);

    const [cmp1Bytes, cmp2Bytes, rep1Bytes, rep2Bytes] = await Promise.all([
      readFile(comparison1),
      readFile(comparison2),
      readFile(report1),
      readFile(report2),
    ]);
    const peakRssMiB = normalizeRssBytes(process.resourceUsage().maxRSS) / (1024 * 1024);

    process.stdout.write(
      JSON.stringify(
        {
          totalRuns,
          compareElapsedMs: [Math.round(compareElapsed1), Math.round(compareElapsed2)],
          reportElapsedMs: [Math.round(reportElapsed1), Math.round(reportElapsed2)],
          comparisonBytes: cmp1Bytes.length,
          comparisonIdentical: cmp1Bytes.equals(cmp2Bytes),
          comparisonSha256: createHash('sha256').update(cmp1Bytes).digest('hex'),
          reportBytes: rep1Bytes.length,
          reportIdentical: rep1Bytes.equals(rep2Bytes),
          reportSha256: createHash('sha256').update(rep1Bytes).digest('hex'),
          peakRssMiB: Number(peakRssMiB.toFixed(2)),
        },
        null,
        2,
      ) + '\n',
    );
  } finally {
    await rm(workDir, { recursive: true, force: true });
  }
}

await main();
