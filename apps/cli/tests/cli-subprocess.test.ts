import { createHash } from 'node:crypto';
import { spawnSync, type SpawnSyncReturns } from 'node:child_process';
import { link, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const cliPath = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
const networkGuardPath = fileURLToPath(new URL('./helpers/deny-network.mjs', import.meta.url));
const fixtureDirectory = fileURLToPath(new URL('../../../tests/fixtures/cli/', import.meta.url));
const inputFixturePath = join(fixtureDirectory, 'end-to-end-input.jsonl');
const goldenFixturePath = join(fixtureDirectory, 'end-to-end-redacted.jsonl');
const v02FixturePath = fileURLToPath(
  new URL('../../../tests/fixtures/trace-schema/v0.2/all-events.jsonl', import.meta.url),
);
const mixedVersionsFixturePath = fileURLToPath(
  new URL('../../../tests/fixtures/trace-reader/mixed-versions.jsonl', import.meta.url),
);
const analysisInputFixturePath = fileURLToPath(
  new URL('../../../tests/fixtures/rules-standard/all-positive.jsonl', import.meta.url),
);
const analysisConfigurationPath = fileURLToPath(
  new URL('../../../tests/fixtures/analysis/default-configuration.json', import.meta.url),
);
const analysisResourceConfigurationPath = fileURLToPath(
  new URL('../../../tests/fixtures/analysis/max-one-finding-configuration.json', import.meta.url),
);
const goldenAnalysisPath = fileURLToPath(
  new URL('../../../tests/fixtures/analysis/golden-analysis.canonical.jsonl', import.meta.url),
);
const reportAnalysisFixturePath = fileURLToPath(
  new URL('../../../tests/fixtures/report-model/valid/analysis.json', import.meta.url),
);
const reportStructureFixturePath = fileURLToPath(
  new URL('../../../tests/fixtures/local-report/report-structure.json', import.meta.url),
);

interface CliProcessResult {
  readonly status: number | null;
  readonly signal: NodeJS.Signals | null;
  readonly stdout: string;
  readonly stderr: string;
  readonly error?: Error;
}

function guardEnvironment(): NodeJS.ProcessEnv {
  return { ...process.env, NODE_OPTIONS: '--import=' + networkGuardPath };
}

function runCli(arguments_: ReadonlyArray<string>): CliProcessResult {
  const result: SpawnSyncReturns<string> = spawnSync(process.execPath, [cliPath, ...arguments_], {
    encoding: 'utf8',
    env: guardEnvironment(),
  });
  return {
    status: result.status,
    signal: result.signal,
    stdout: result.stdout,
    stderr: result.stderr,
    ...(result.error === undefined ? {} : { error: result.error }),
  };
}

function parseJsonOutput(result: CliProcessResult): Record<string, unknown> {
  expect(result.signal).toBeNull();
  expect(result.error).toBeUndefined();
  expect(result.stderr).toBe('');
  return JSON.parse(result.stdout) as Record<string, unknown>;
}

async function withTempDirectory(run: (directory: string) => Promise<void>): Promise<void> {
  const directory = await mkdtemp(join(tmpdir(), 'nexus-lens-cli-e2e-'));
  try {
    await run(directory);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

function temporaryOutputs(files: ReadonlyArray<string>): string[] {
  return files.filter((file) => file.includes('.nexus-lens-') && file.endsWith('.tmp'));
}

describe('compiled nexus-lens CLI', () => {
  it('exposes stable help and version output', () => {
    const help = runCli(['--help']);
    expect(help.status).toBe(0);
    expect(help.stderr).toBe('');
    expect(help.stdout).toContain('nexus-lens validate <file>');
    expect(help.stdout).toContain('nexus-lens redact <file>');
    expect(help.stdout).toContain('nexus-lens analyze <file>');
    expect(help.stdout).toContain('nexus-lens report <analysis.json>');
    expect(help.stdout).toContain('nexus-lens benchmark validate <suite.json>');
    expect(help.stdout).toContain('nexus-lens benchmark compare <suite.json>');
    expect(help.stdout).toContain('nexus-lens benchmark report <comparison.json>');

    const version = runCli(['--version']);
    expect(version).toMatchObject({ status: 0, stderr: '', stdout: '0.0.5\n' });
  });

  it('validates all v0.2 events and rejects a mixed-minor trace', () => {
    const v02 = runCli(['validate', v02FixturePath, '--json']);
    expect(v02.status).toBe(0);
    expect(parseJsonOutput(v02)).toMatchObject({
      readerSummary: { eventsAccepted: '17', eventsRejected: '0' },
    });

    const mixed = runCli(['validate', mixedVersionsFixturePath, '--json']);
    expect(mixed.status).toBe(1);
    expect(parseJsonOutput(mixed)).toMatchObject({
      diagnostics: [
        {
          code: 'SCHEMA_MIXED_TRACE_VERSION',
          line: 2,
          path: ['schemaVersion'],
        },
      ],
    });
  });

  it('redacts a homogeneous v0.2 file and publishes nothing for mixed versions', async () => {
    await withTempDirectory(async (directory) => {
      const v02Output = join(directory, 'v02-redacted.jsonl');
      const v02 = runCli(['redact', v02FixturePath, '--out', v02Output, '--json']);
      expect(v02.status).toBe(0);
      expect(parseJsonOutput(v02)).toMatchObject({ eventsWritten: '17' });
      expect((await readFile(v02Output, 'utf8')).trim().split('\n')).toHaveLength(17);

      const mixedOutput = join(directory, 'mixed-redacted.jsonl');
      const mixed = runCli(['redact', mixedVersionsFixturePath, '--out', mixedOutput, '--json']);
      expect(mixed.status).toBe(1);
      expect(parseJsonOutput(mixed)).toMatchObject({
        eventsWritten: '0',
        diagnostics: [{ code: 'SCHEMA_MIXED_TRACE_VERSION' }],
      });
      expect(await readdir(directory)).toEqual(['v02-redacted.jsonl']);
    });
  });

  it('validates the full fictional fixture with exact machine-readable counters', () => {
    const result = runCli(['validate', inputFixturePath, '--json']);
    expect(result.status).toBe(0);
    expect(parseJsonOutput(result)).toMatchObject({
      command: 'validate',
      ok: true,
      exitCode: 0,
      readerSummary: {
        linesCompleted: '6',
        eventsAccepted: '6',
        eventsRejected: '0',
      },
      redactionSummary: {
        removed: { credentialFields: '1', contentFields: '1' },
      },
    });
  });

  it('maps validation, security, I/O, and resource failures to exact process exits', async () => {
    await withTempDirectory(async (directory) => {
      const invalidPath = join(directory, 'invalid.jsonl');
      await writeFile(invalidPath, '{}\n', { encoding: 'utf8', flag: 'wx' });
      const invalid = runCli(['validate', invalidPath, '--json']);
      expect(invalid.status).toBe(1);
      expect(parseJsonOutput(invalid)).toMatchObject({ exitCode: 1 });

      const firstEvent = JSON.parse(
        (await readFile(inputFixturePath, 'utf8')).split('\n')[0] ?? '{}',
      ) as Record<string, unknown>;
      const secret = ['s', 'k-', 'fixture', 'x'.repeat(24)].join('');
      firstEvent.extensions = { 'com.nexus.fixture': { safeLabel: secret } };
      const secretPath = join(directory, 'secret.jsonl');
      await writeFile(secretPath, JSON.stringify(firstEvent) + '\n', {
        encoding: 'utf8',
        flag: 'wx',
      });
      const security = runCli(['validate', secretPath, '--json']);
      expect(security.status).toBe(2);
      expect(parseJsonOutput(security)).toMatchObject({ exitCode: 2 });
      expect(security.stdout).not.toContain(secret);

      const missingPath = join(directory, 'missing-private-name.jsonl');
      const missing = runCli(['validate', missingPath, '--json']);
      expect(missing.status).toBe(3);
      expect(parseJsonOutput(missing)).toMatchObject({ exitCode: 3 });
      expect(missing.stdout).not.toContain(missingPath);

      const oversizedPath = join(directory, 'oversized.jsonl');
      await writeFile(oversizedPath, 'x'.repeat(2_097_153), {
        encoding: 'utf8',
        flag: 'wx',
      });
      const resource = runCli(['validate', oversizedPath, '--json']);
      expect(resource.status).toBe(4);
      expect(parseJsonOutput(resource)).toMatchObject({ exitCode: 4 });
    });
  });

  it('matches the reviewed golden artifact byte for byte on repeated runs', async () => {
    await withTempDirectory(async (directory) => {
      const firstOutput = join(directory, 'first.jsonl');
      const secondOutput = join(directory, 'second.jsonl');
      const sourceBefore = await readFile(inputFixturePath, 'utf8');
      const expected = await readFile(goldenFixturePath, 'utf8');

      const first = runCli(['redact', inputFixturePath, '--out', firstOutput, '--json']);
      const second = runCli(['redact', inputFixturePath, '--out', secondOutput, '--json']);

      expect(first.status).toBe(0);
      expect(second.status).toBe(0);
      expect(parseJsonOutput(first)).toMatchObject({ eventsWritten: '6' });
      expect(parseJsonOutput(second)).toMatchObject({ eventsWritten: '6' });
      expect(await readFile(firstOutput, 'utf8')).toBe(expected);
      expect(await readFile(secondOutput, 'utf8')).toBe(expected);
      expect(await readFile(inputFixturePath, 'utf8')).toBe(sourceBefore);
    });
  });

  it('produces the reviewed analysis byte for byte with default and explicit configuration', async () => {
    await withTempDirectory(async (directory) => {
      const defaultOutput = join(directory, 'default-analysis.json');
      const configuredOutput = join(directory, 'configured-analysis.json');
      const expected = await readFile(goldenAnalysisPath, 'utf8');

      const defaultRun = runCli([
        'analyze',
        analysisInputFixturePath,
        '--out',
        defaultOutput,
        '--json',
      ]);
      const configuredRun = runCli([
        'analyze',
        analysisInputFixturePath,
        '--out',
        configuredOutput,
        '--config',
        analysisConfigurationPath,
        '--json',
      ]);

      expect(defaultRun.status).toBe(0);
      expect(configuredRun.status).toBe(0);
      expect(parseJsonOutput(defaultRun)).toMatchObject({
        command: 'analyze',
        analysisSummary: {
          analysisId: 'sha256:92c94a464d535da64c3b3070690ca9ac170a832f6c20f82b88ebe09168bff957',
          metricsProduced: '56',
          findingsProduced: '6',
        },
      });
      expect(await readFile(defaultOutput, 'utf8')).toBe(expected);
      expect(await readFile(configuredOutput, 'utf8')).toBe(expected);
      expect(temporaryOutputs(await readdir(directory))).toEqual([]);
    });
  });

  it('preserves output on compiled analysis failure and maps rule resource failure', async () => {
    await withTempDirectory(async (directory) => {
      const invalidInput = join(directory, 'invalid-later.jsonl');
      const existingOutput = join(directory, 'existing-analysis.json');
      const validLine = (await readFile(analysisInputFixturePath, 'utf8')).split('\n')[0] ?? '';
      await writeFile(invalidInput, validLine + '\n{}\n', { encoding: 'utf8', flag: 'wx' });
      await writeFile(existingOutput, 'preserve-this-analysis\n', {
        encoding: 'utf8',
        flag: 'wx',
      });

      const invalid = runCli([
        'analyze',
        invalidInput,
        '--out',
        existingOutput,
        '--force',
        '--json',
      ]);
      expect(invalid.status).toBe(1);
      expect(parseJsonOutput(invalid)).toMatchObject({ command: 'analyze', exitCode: 1 });
      expect(await readFile(existingOutput, 'utf8')).toBe('preserve-this-analysis\n');

      const resourceOutput = join(directory, 'resource-analysis.json');
      const resource = runCli([
        'analyze',
        analysisInputFixturePath,
        '--out',
        resourceOutput,
        '--config',
        analysisResourceConfigurationPath,
        '--json',
      ]);
      expect(resource.status).toBe(4);
      expect(parseJsonOutput(resource)).toMatchObject({
        diagnostics: [{ code: 'STANDARD_RULE_RESOURCE_LIMIT', category: 'resource' }],
      });
      expect(await readdir(directory)).toEqual(['existing-analysis.json', 'invalid-later.jsonl']);
    });
  });

  it('renders a byte-stable report from strict analysis input', async () => {
    await withTempDirectory(async (directory) => {
      const firstOutput = join(directory, 'first-report.html');
      const secondOutput = join(directory, 'second-report.html');
      const structure = JSON.parse(await readFile(reportStructureFixturePath, 'utf8')) as {
        readonly sha256: string;
        readonly bytes: number;
      };

      const first = runCli(['report', reportAnalysisFixturePath, '--out', firstOutput, '--json']);
      const second = runCli(['report', reportAnalysisFixturePath, '--out', secondOutput, '--json']);
      expect(first.status).toBe(0);
      expect(second.status).toBe(0);

      const firstHtml = await readFile(firstOutput, 'utf8');
      const secondHtml = await readFile(secondOutput, 'utf8');
      expect(firstHtml).toBe(secondHtml);
      expect(firstHtml.endsWith('</html>\n')).toBe(true);
      const rendererHtml = firstHtml.slice(0, -1);
      expect(Buffer.byteLength(rendererHtml, 'utf8')).toBe(structure.bytes);
      expect(createHash('sha256').update(rendererHtml, 'utf8').digest('hex')).toBe(
        structure.sha256,
      );
      expect(parseJsonOutput(first)).toMatchObject({
        command: 'report',
        reportSummary: {
          rendererVersion: '0.1.0',
          metricsRendered: '8',
          findingsRendered: '2',
          limitationsRendered: '2',
          bytesWritten: Buffer.byteLength(firstHtml, 'utf8').toString(10),
        },
      });
      expect(temporaryOutputs(await readdir(directory))).toEqual([]);
    });
  });

  it('runs the compiled trace-to-analysis-to-report path and preserves reports on invalid input', async () => {
    await withTempDirectory(async (directory) => {
      const analysisOutput = join(directory, 'analysis.json');
      const reportOutput = join(directory, 'report.html');
      expect(
        runCli(['analyze', analysisInputFixturePath, '--out', analysisOutput, '--json']).status,
      ).toBe(0);
      const rendered = runCli(['report', analysisOutput, '--out', reportOutput, '--json']);
      expect(rendered.status).toBe(0);
      const report = await readFile(reportOutput, 'utf8');
      expect(report).toContain('Fallback chain is not converging');
      expect(report).toContain('Outcomes and acceptance');
      expect(report).not.toMatch(/<script(?:\s|>)/iu);

      const invalidAnalysis = join(directory, 'invalid-analysis.json');
      await writeFile(invalidAnalysis, '{}\n', { encoding: 'utf8', flag: 'wx' });
      const failed = runCli([
        'report',
        invalidAnalysis,
        '--out',
        reportOutput,
        '--force',
        '--json',
      ]);
      expect(failed.status).toBe(1);
      expect(parseJsonOutput(failed)).toMatchObject({
        diagnostics: [{ code: 'CLI_ANALYSIS_INPUT_INVALID' }],
      });
      expect(await readFile(reportOutput, 'utf8')).toBe(report);
      expect(temporaryOutputs(await readdir(directory))).toEqual([]);
    });
  });

  it('preserves the source and previous output when later validation fails', async () => {
    await withTempDirectory(async (directory) => {
      const mixedInput = join(directory, 'mixed.jsonl');
      const output = join(directory, 'existing.jsonl');
      const validLine = (await readFile(inputFixturePath, 'utf8')).split('\n')[0] ?? '';
      const source = validLine + '\n{}\n';
      await writeFile(mixedInput, source, { encoding: 'utf8', flag: 'wx' });
      await writeFile(output, 'existing-safe-output\n', { encoding: 'utf8', flag: 'wx' });

      const result = runCli(['redact', mixedInput, '--out', output, '--force', '--json']);

      expect(result.status).toBe(1);
      expect(parseJsonOutput(result)).toMatchObject({ exitCode: 1, eventsWritten: '0' });
      expect(await readFile(mixedInput, 'utf8')).toBe(source);
      expect(await readFile(output, 'utf8')).toBe('existing-safe-output\n');
      expect(temporaryOutputs(await readdir(directory))).toEqual([]);
    });
  });

  it('rejects a hard-link source identity without changing either name', async () => {
    await withTempDirectory(async (directory) => {
      const source = join(directory, 'source.jsonl');
      const output = join(directory, 'hard-link.jsonl');
      const contents = await readFile(inputFixturePath, 'utf8');
      await writeFile(source, contents, { encoding: 'utf8', flag: 'wx' });
      await link(source, output);

      const result = runCli(['redact', source, '--out', output, '--force', '--json']);

      expect(result.status).toBe(2);
      expect(parseJsonOutput(result)).toMatchObject({
        exitCode: 2,
        diagnostics: [{ code: 'CLI_SOURCE_OUTPUT_IDENTITY' }],
      });
      expect(await readFile(source, 'utf8')).toBe(contents);
      expect(await readFile(output, 'utf8')).toBe(contents);
    });
  });

  it('executes validation, analysis, and report while outbound network entry points are denied', async () => {
    const guardProbe = spawnSync(
      process.execPath,
      ['-e', 'require("node:http").get("http://127.0.0.1/")'],
      { encoding: 'utf8', env: guardEnvironment() },
    );
    expect(guardProbe.status).not.toBe(0);
    expect(guardProbe.stderr).toContain('NEXUS_LENS_NETWORK_BLOCKED:http.get');

    const guardedCli = runCli(['validate', inputFixturePath, '--json']);
    expect(guardedCli.status).toBe(0);
    expect(parseJsonOutput(guardedCli)).toMatchObject({ ok: true, exitCode: 0 });

    await withTempDirectory(async (directory) => {
      const output = join(directory, 'analysis.json');
      const guardedAnalysis = runCli([
        'analyze',
        analysisInputFixturePath,
        '--out',
        output,
        '--json',
      ]);
      expect(guardedAnalysis.status).toBe(0);
      expect(parseJsonOutput(guardedAnalysis)).toMatchObject({
        command: 'analyze',
        ok: true,
        exitCode: 0,
      });
      expect(await readFile(output, 'utf8')).toBe(await readFile(goldenAnalysisPath, 'utf8'));

      const reportOutput = join(directory, 'report.html');
      const guardedReport = runCli(['report', output, '--out', reportOutput, '--json']);
      expect(guardedReport.status).toBe(0);
      expect(parseJsonOutput(guardedReport)).toMatchObject({
        command: 'report',
        ok: true,
        exitCode: 0,
      });
      expect((await readFile(reportOutput, 'utf8')).startsWith('<!doctype html>')).toBe(true);
    });
  });
});
