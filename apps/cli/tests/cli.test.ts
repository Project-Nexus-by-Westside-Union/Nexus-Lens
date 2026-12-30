import {
  link,
  mkdtemp,
  readFile,
  readdir,
  rm,
  symlink,
  truncate,
  writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { parseLensAnalysisJsonText } from '@nexus-lens/report-model';
import { describe, expect, it } from 'vitest';

import { runCli, type CliIo } from '../src/index.js';
import { MAX_ANALYSIS_INPUT_BYTES } from '../src/analysis-input.js';
import { processTraceFile } from '../src/pipeline.js';
import { AtomicOutputWriter, type SafeOutputError } from '../src/safe-output.js';

const validFixturePath = fileURLToPath(
  new URL('../../../tests/fixtures/trace-schema/valid/session-started.json', import.meta.url),
);
const positiveAnalysisFixturePath = fileURLToPath(
  new URL('../../../tests/fixtures/rules-standard/all-positive.jsonl', import.meta.url),
);
const metricOnlyConfigurationPath = fileURLToPath(
  new URL('../../../tests/fixtures/analysis/metric-only-configuration.json', import.meta.url),
);
const resourceConfigurationPath = fileURLToPath(
  new URL('../../../tests/fixtures/analysis/max-one-finding-configuration.json', import.meta.url),
);
const reportAnalysisFixturePath = fileURLToPath(
  new URL('../../../tests/fixtures/report-model/valid/analysis.json', import.meta.url),
);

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
  const directory = await mkdtemp(join(tmpdir(), 'nexus-lens-cli-'));
  try {
    await run(directory);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

async function validLine(): Promise<string> {
  const contents = await readFile(validFixturePath, 'utf8');
  return JSON.stringify(JSON.parse(contents) as unknown);
}

async function writeValidTrace(path: string): Promise<string> {
  const contents = (await validLine()) + '\n';
  await writeFile(path, contents, { encoding: 'utf8', flag: 'wx' });
  return contents;
}

function parseJsonOutput(writer: CaptureWriter): Record<string, unknown> {
  return JSON.parse(writer.value) as Record<string, unknown>;
}

function temporaryOutputs(files: ReadonlyArray<string>): string[] {
  return files.filter((file) => file.includes('.nexus-lens-') && file.endsWith('.tmp'));
}

describe('nexus-lens validate', () => {
  it('validates a canonical trace and emits exact JSON counters', async () => {
    await withTempDirectory(async (directory) => {
      const input = join(directory, 'input.jsonl');
      await writeValidTrace(input);
      const capture = captureIo();

      const exitCode = await runCli(['validate', input, '--json'], capture.io);

      expect(exitCode).toBe(0);
      expect(capture.stderr.value).toBe('');
      expect(parseJsonOutput(capture.stdout)).toMatchObject({
        command: 'validate',
        ok: true,
        exitCode: 0,
        readerSummary: { eventsAccepted: '1' },
        redactionSummary: { policyVersion: 'lens.redaction.v0.2' },
      });
    });
  });

  it('maps schema, security, resource, and input failures to stable exit codes', async () => {
    await withTempDirectory(async (directory) => {
      const invalid = join(directory, 'invalid.jsonl');
      await writeFile(invalid, '{}\n', { encoding: 'utf8', flag: 'wx' });
      const schemaCapture = captureIo();
      expect(await runCli(['validate', invalid, '--json'], schemaCapture.io)).toBe(1);

      const secretEvent = JSON.parse(await validLine()) as Record<string, unknown>;
      const secret = ['s', 'k-', 'fixture', 'x'.repeat(24)].join('');
      secretEvent.extensions = { 'com.nexus.fixture': { safeLabel: secret } };
      const secretPath = join(directory, 'secret.jsonl');
      await writeFile(secretPath, JSON.stringify(secretEvent) + '\n', {
        encoding: 'utf8',
        flag: 'wx',
      });
      const securityCapture = captureIo();
      expect(await runCli(['validate', secretPath, '--json'], securityCapture.io)).toBe(2);
      expect(securityCapture.stdout.value).not.toContain(secret);
      expect(securityCapture.stderr.value).not.toContain(secret);

      const oversized = join(directory, 'oversized.jsonl');
      await writeFile(oversized, 'x'.repeat(2_097_153), { encoding: 'utf8', flag: 'wx' });
      const resourceCapture = captureIo();
      expect(await runCli(['validate', oversized, '--json'], resourceCapture.io)).toBe(4);

      const missingCapture = captureIo();
      expect(
        await runCli(['validate', join(directory, 'missing.jsonl'), '--json'], missingCapture.io),
      ).toBe(3);
    });
  });

  it('rejects invalid diagnostic caps as a usage failure', async () => {
    const capture = captureIo();
    expect(
      await runCli(['validate', 'input.jsonl', '--max-errors', '100', '--json'], capture.io),
    ).toBe(1);
    expect(parseJsonOutput(capture.stdout)).toMatchObject({
      command: 'cli',
      ok: false,
      exitCode: 1,
    });
  });

  it('treats option-like filenames after -- as positional arguments rather than flags', async () => {
    await withTempDirectory(async (directory) => {
      const helpNamedInput = join(directory, '--help');
      await writeValidTrace(helpNamedInput);
      const capture = captureIo();
      expect(await runCli(['validate', '--json', '--', helpNamedInput], capture.io)).toBe(0);
      expect(parseJsonOutput(capture.stdout)).toMatchObject({
        command: 'validate',
        ok: true,
        exitCode: 0,
      });

      const literalHelpCapture = captureIo();
      expect(await runCli(['validate', '--json', '--', '--help'], literalHelpCapture.io)).toBe(3);
      expect(parseJsonOutput(literalHelpCapture.stdout)).toMatchObject({
        command: 'validate',
        ok: false,
        exitCode: 3,
        diagnostics: [{ code: 'CLI_INPUT_IO' }],
      });

      const literalVersionCapture = captureIo();
      expect(await runCli(['validate', '--json', '--', '-v'], literalVersionCapture.io)).toBe(3);
      expect(parseJsonOutput(literalVersionCapture.stdout)).toMatchObject({
        command: 'validate',
        ok: false,
        exitCode: 3,
        diagnostics: [{ code: 'CLI_INPUT_IO' }],
      });

      const badArgsCapture = captureIo();
      expect(await runCli(['validate', '--', '--json', 'extra'], badArgsCapture.io)).toBe(1);
      expect(badArgsCapture.stdout.value).toBe('');
      expect(badArgsCapture.stderr.value).toContain('CLI_USAGE');
    });
  });
});

describe('nexus-lens redact', () => {
  it('exposes the redacted internal event to downstream reducers without JSON reparsing', async () => {
    await withTempDirectory(async (directory) => {
      const input = join(directory, 'input.jsonl');
      await writeValidTrace(input);
      const seen: Array<{ readonly line: number; readonly sequenceType: string }> = [];

      const result = await processTraceFile(input, {
        onRedactedEvent: ({ line, redaction }) => {
          seen.push({ line, sequenceType: typeof redaction.event.sequence });
        },
      });

      expect(result.diagnostics).toEqual([]);
      expect(seen).toEqual([{ line: 1, sequenceType: 'bigint' }]);
    });
  });

  it('streams canonical JSONL to a new output and leaves the source unchanged', async () => {
    await withTempDirectory(async (directory) => {
      const input = join(directory, 'input.jsonl');
      const output = join(directory, 'redacted.jsonl');
      const original = await writeValidTrace(input);
      const capture = captureIo();

      const exitCode = await runCli(['redact', input, '--out', output, '--json'], capture.io);

      expect(exitCode).toBe(0);
      expect(await readFile(input, 'utf8')).toBe(original);
      expect(JSON.parse((await readFile(output, 'utf8')).trim()) as unknown).toEqual(
        JSON.parse(original) as unknown,
      );
      expect(parseJsonOutput(capture.stdout)).toMatchObject({
        command: 'redact',
        ok: true,
        exitCode: 0,
        eventsWritten: '1',
      });
      expect(temporaryOutputs(await readdir(directory))).toEqual([]);
    });
  });

  it('does not replace an existing destination without --force', async () => {
    await withTempDirectory(async (directory) => {
      const input = join(directory, 'input.jsonl');
      const output = join(directory, 'redacted.jsonl');
      await writeValidTrace(input);
      await writeFile(output, 'keep-existing\n', { encoding: 'utf8', flag: 'wx' });
      const capture = captureIo();

      expect(await runCli(['redact', input, '--out', output, '--json'], capture.io)).toBe(3);
      expect(await readFile(output, 'utf8')).toBe('keep-existing\n');
      expect(parseJsonOutput(capture.stdout)).toMatchObject({
        diagnostics: [{ code: 'CLI_OUTPUT_EXISTS' }],
      });
    });
  });

  it('does not clobber a destination created after the initial existence check', async () => {
    await withTempDirectory(async (directory) => {
      const output = join(directory, 'redacted.jsonl');
      const writer = await AtomicOutputWriter.create(output);
      await writer.writeLine(await validLine());
      await writeFile(output, 'won-race\n', { encoding: 'utf8', flag: 'wx' });

      await expect(writer.commit(false)).rejects.toMatchObject<Partial<SafeOutputError>>({
        code: 'CLI_OUTPUT_EXISTS',
      });
      await writer.abort();

      expect(await readFile(output, 'utf8')).toBe('won-race\n');
      expect(temporaryOutputs(await readdir(directory))).toEqual([]);
    });
  });

  it('atomically replaces an existing regular file with --force', async () => {
    await withTempDirectory(async (directory) => {
      const input = join(directory, 'input.jsonl');
      const output = join(directory, 'redacted.jsonl');
      await writeValidTrace(input);
      await writeFile(output, 'replace-me\n', { encoding: 'utf8', flag: 'wx' });
      const capture = captureIo();

      expect(await runCli(['redact', input, '--out', output, '--force'], capture.io)).toBe(0);
      expect((await readFile(output, 'utf8')).trim()).not.toBe('replace-me');
      expect(temporaryOutputs(await readdir(directory))).toEqual([]);
    });
  });

  it('rejects lexical, symbolic-link, and hard-link identities with the source', async () => {
    await withTempDirectory(async (directory) => {
      const input = join(directory, 'input.jsonl');
      const source = await writeValidTrace(input);

      const lexicalCapture = captureIo();
      expect(
        await runCli(['redact', input, '--out', input, '--force', '--json'], lexicalCapture.io),
      ).toBe(2);

      const symbolicOutput = join(directory, 'symbolic.jsonl');
      await symlink(basename(input), symbolicOutput);
      const symbolicCapture = captureIo();
      expect(
        await runCli(
          ['redact', input, '--out', symbolicOutput, '--force', '--json'],
          symbolicCapture.io,
        ),
      ).toBe(2);

      const hardOutput = join(directory, 'hard.jsonl');
      await link(input, hardOutput);
      const hardCapture = captureIo();
      expect(
        await runCli(['redact', input, '--out', hardOutput, '--force', '--json'], hardCapture.io),
      ).toBe(2);

      expect(await readFile(input, 'utf8')).toBe(source);
      expect(parseJsonOutput(hardCapture.stdout)).toMatchObject({
        diagnostics: [{ code: 'CLI_SOURCE_OUTPUT_IDENTITY' }],
      });
    });
  });

  it('publishes nothing and removes its temp file after a redaction failure', async () => {
    await withTempDirectory(async (directory) => {
      const input = join(directory, 'secret.jsonl');
      const output = join(directory, 'redacted.jsonl');
      const event = JSON.parse(await validLine()) as Record<string, unknown>;
      const secret = ['s', 'k-', 'fixture', 'y'.repeat(24)].join('');
      event.extensions = { 'com.nexus.fixture': { safeLabel: secret } };
      await writeFile(input, JSON.stringify(event) + '\n', { encoding: 'utf8', flag: 'wx' });
      const capture = captureIo();

      expect(await runCli(['redact', input, '--out', output, '--json'], capture.io)).toBe(2);
      expect(await readdir(directory)).toEqual(['secret.jsonl']);
      expect(capture.stdout.value).not.toContain(secret);
      expect(capture.stderr.value).not.toContain(secret);
    });
  });

  it('does not publish valid earlier records when a later record is invalid', async () => {
    await withTempDirectory(async (directory) => {
      const input = join(directory, 'mixed.jsonl');
      const output = join(directory, 'redacted.jsonl');
      await writeFile(input, (await validLine()) + '\n{}\n', { encoding: 'utf8', flag: 'wx' });
      const capture = captureIo();

      expect(await runCli(['redact', input, '--out', output, '--json'], capture.io)).toBe(1);
      expect(await readdir(directory)).toEqual(['mixed.jsonl']);
    });
  });

  it('preserves an existing destination when --force processing later fails', async () => {
    await withTempDirectory(async (directory) => {
      const input = join(directory, 'invalid.jsonl');
      const output = join(directory, 'redacted.jsonl');
      await writeFile(input, '{}\n', { encoding: 'utf8', flag: 'wx' });
      await writeFile(output, 'previous-output\n', { encoding: 'utf8', flag: 'wx' });
      const capture = captureIo();

      expect(
        await runCli(['redact', input, '--out', output, '--force', '--json'], capture.io),
      ).toBe(1);
      expect(await readFile(output, 'utf8')).toBe('previous-output\n');
      expect(temporaryOutputs(await readdir(directory))).toEqual([]);
    });
  });
});

describe('nexus-lens analyze', () => {
  it('publishes a validated deterministic analysis with standard rules by default', async () => {
    await withTempDirectory(async (directory) => {
      const output = join(directory, 'analysis.json');
      const sourceBefore = await readFile(positiveAnalysisFixturePath, 'utf8');
      const capture = captureIo();

      const exitCode = await runCli(
        ['analyze', positiveAnalysisFixturePath, '--out', output, '--json'],
        capture.io,
      );

      expect(exitCode).toBe(0);
      expect(capture.stderr.value).toBe('');
      expect(parseJsonOutput(capture.stdout)).toMatchObject({
        command: 'analyze',
        ok: true,
        exitCode: 0,
        readerSummary: { eventsAccepted: '17' },
        analysisSummary: {
          analyzerVersion: '0.2.0',
          ruleSetVersions: ['lens.rules.standard.v0.1'],
          findingsProduced: '6',
          limitationsProduced: '0',
        },
      });
      const analysis = parseLensAnalysisJsonText((await readFile(output, 'utf8')).trim());
      expect(analysis.findings).toHaveLength(6);
      expect(analysis.completeness.dimensions).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ dimension: 'lifecycle', status: 'partial' }),
          expect.objectContaining({ dimension: 'pricing', status: 'partial' }),
          expect.objectContaining({ dimension: 'outcomes', status: 'unavailable' }),
        ]),
      );
      expect(await readFile(positiveAnalysisFixturePath, 'utf8')).toBe(sourceBefore);
      expect(temporaryOutputs(await readdir(directory))).toEqual([]);
    });
  });

  it('loads only an explicit configuration and supports metric-only analysis', async () => {
    await withTempDirectory(async (directory) => {
      const output = join(directory, 'analysis.json');
      const capture = captureIo();

      expect(
        await runCli(
          [
            'analyze',
            positiveAnalysisFixturePath,
            '--out',
            output,
            '--config',
            metricOnlyConfigurationPath,
            '--json',
          ],
          capture.io,
        ),
      ).toBe(0);

      const analysis = parseLensAnalysisJsonText((await readFile(output, 'utf8')).trim());
      expect(analysis.ruleSetVersions).toEqual([]);
      expect(analysis.findings).toEqual([]);
      expect(parseJsonOutput(capture.stdout)).toMatchObject({
        analysisSummary: { findingsProduced: '0', ruleSetVersions: [] },
      });
    });
  });

  it('maps invalid and oversized explicit configurations without publishing output', async () => {
    await withTempDirectory(async (directory) => {
      const missingConfiguration = join(directory, 'missing-config.json');
      const missingOutput = join(directory, 'missing-analysis.json');
      const missingCapture = captureIo();
      expect(
        await runCli(
          [
            'analyze',
            positiveAnalysisFixturePath,
            '--out',
            missingOutput,
            '--config',
            missingConfiguration,
            '--json',
          ],
          missingCapture.io,
        ),
      ).toBe(3);
      expect(parseJsonOutput(missingCapture.stdout)).toMatchObject({
        diagnostics: [{ code: 'CLI_CONFIGURATION_IO', category: 'io' }],
      });

      const invalidConfiguration = join(directory, 'invalid-config.json');
      const invalidOutput = join(directory, 'invalid-analysis.json');
      await writeFile(invalidConfiguration, '{}\n', { encoding: 'utf8', flag: 'wx' });
      const invalidCapture = captureIo();
      expect(
        await runCli(
          [
            'analyze',
            positiveAnalysisFixturePath,
            '--out',
            invalidOutput,
            '--config',
            invalidConfiguration,
            '--json',
          ],
          invalidCapture.io,
        ),
      ).toBe(1);
      expect(parseJsonOutput(invalidCapture.stdout)).toMatchObject({
        diagnostics: [{ code: 'CLI_CONFIGURATION_INVALID', category: 'schema' }],
      });

      const oversizedConfiguration = join(directory, 'oversized-config.json');
      const oversizedOutput = join(directory, 'oversized-analysis.json');
      await writeFile(oversizedConfiguration, 'x'.repeat(1_048_577), {
        encoding: 'utf8',
        flag: 'wx',
      });
      const oversizedCapture = captureIo();
      expect(
        await runCli(
          [
            'analyze',
            positiveAnalysisFixturePath,
            '--out',
            oversizedOutput,
            '--config',
            oversizedConfiguration,
            '--json',
          ],
          oversizedCapture.io,
        ),
      ).toBe(4);
      expect(parseJsonOutput(oversizedCapture.stdout)).toMatchObject({
        diagnostics: [{ code: 'CLI_CONFIGURATION_LIMIT', category: 'resource' }],
      });

      const deeplyNestedConfiguration = join(directory, 'nested-config.json');
      const nestedOutput = join(directory, 'nested-analysis.json');
      await writeFile(deeplyNestedConfiguration, '['.repeat(40) + ']'.repeat(40), {
        encoding: 'utf8',
        flag: 'wx',
      });
      const nestedCapture = captureIo();
      expect(
        await runCli(
          [
            'analyze',
            positiveAnalysisFixturePath,
            '--out',
            nestedOutput,
            '--config',
            deeplyNestedConfiguration,
            '--json',
          ],
          nestedCapture.io,
        ),
      ).toBe(1);
      expect(parseJsonOutput(nestedCapture.stdout)).toMatchObject({
        diagnostics: [{ code: 'CLI_CONFIGURATION_INVALID', category: 'schema' }],
      });
      expect(await readdir(directory)).toEqual([
        'invalid-config.json',
        'nested-config.json',
        'oversized-config.json',
      ]);
    });
  });

  it('fails closed on security and analysis resource failures', async () => {
    await withTempDirectory(async (directory) => {
      const eventWithSecret = JSON.parse(await validLine()) as Record<string, unknown>;
      const secret = ['s', 'k-', 'fixture', 'z'.repeat(24)].join('');
      eventWithSecret.extensions = { 'com.nexus.fixture': { safeLabel: secret } };
      const unsafeInput = join(directory, 'unsafe.jsonl');
      await writeFile(unsafeInput, JSON.stringify(eventWithSecret) + '\n', {
        encoding: 'utf8',
        flag: 'wx',
      });
      const unsafeOutput = join(directory, 'unsafe-analysis.json');
      const unsafeCapture = captureIo();
      expect(
        await runCli(['analyze', unsafeInput, '--out', unsafeOutput, '--json'], unsafeCapture.io),
      ).toBe(2);
      expect(unsafeCapture.stdout.value).not.toContain(secret);
      expect(unsafeCapture.stderr.value).not.toContain(secret);

      const resourceOutput = join(directory, 'resource-analysis.json');
      const resourceCapture = captureIo();
      expect(
        await runCli(
          [
            'analyze',
            positiveAnalysisFixturePath,
            '--out',
            resourceOutput,
            '--config',
            resourceConfigurationPath,
            '--json',
          ],
          resourceCapture.io,
        ),
      ).toBe(4);
      expect(parseJsonOutput(resourceCapture.stdout)).toMatchObject({
        diagnostics: [{ code: 'STANDARD_RULE_RESOURCE_LIMIT', category: 'resource' }],
      });
      expect(await readdir(directory)).toEqual(['unsafe.jsonl']);
    });
  });

  it('preserves existing output after a later trace failure and rejects configuration identity', async () => {
    await withTempDirectory(async (directory) => {
      const input = join(directory, 'invalid-later.jsonl');
      const output = join(directory, 'analysis.json');
      await writeFile(input, (await validLine()) + '\n{}\n', { encoding: 'utf8', flag: 'wx' });
      await writeFile(output, 'existing-analysis\n', { encoding: 'utf8', flag: 'wx' });
      const capture = captureIo();

      expect(
        await runCli(['analyze', input, '--out', output, '--force', '--json'], capture.io),
      ).toBe(1);
      expect(await readFile(output, 'utf8')).toBe('existing-analysis\n');
      expect(temporaryOutputs(await readdir(directory))).toEqual([]);

      const configuration = join(directory, 'configuration.json');
      await writeFile(configuration, await readFile(metricOnlyConfigurationPath, 'utf8'), {
        encoding: 'utf8',
        flag: 'wx',
      });
      const identityCapture = captureIo();
      expect(
        await runCli(
          [
            'analyze',
            positiveAnalysisFixturePath,
            '--out',
            configuration,
            '--config',
            configuration,
            '--force',
            '--json',
          ],
          identityCapture.io,
        ),
      ).toBe(2);
      expect(parseJsonOutput(identityCapture.stdout)).toMatchObject({
        diagnostics: [{ code: 'CLI_SOURCE_OUTPUT_IDENTITY' }],
      });
    });
  });

  it('rejects missing output and duplicate configuration arguments', async () => {
    const missingOutput = captureIo();
    expect(await runCli(['analyze', positiveAnalysisFixturePath, '--json'], missingOutput.io)).toBe(
      1,
    );
    expect(parseJsonOutput(missingOutput.stdout)).toMatchObject({ command: 'cli', exitCode: 1 });

    const duplicateConfiguration = captureIo();
    expect(
      await runCli(
        [
          'analyze',
          positiveAnalysisFixturePath,
          '--out',
          'analysis.json',
          '--config',
          'one.json',
          '--config',
          'two.json',
          '--json',
        ],
        duplicateConfiguration.io,
      ),
    ).toBe(1);
    expect(parseJsonOutput(duplicateConfiguration.stdout)).toMatchObject({
      command: 'cli',
      diagnostics: [{ code: 'CLI_USAGE' }],
    });
  });
});

describe('nexus-lens report', () => {
  it('publishes a self-contained report and an exact machine-readable summary', async () => {
    await withTempDirectory(async (directory) => {
      const output = join(directory, 'report.html');
      const sourceBefore = await readFile(reportAnalysisFixturePath, 'utf8');
      const capture = captureIo();

      expect(
        await runCli(['report', reportAnalysisFixturePath, '--out', output, '--json'], capture.io),
      ).toBe(0);

      const html = await readFile(output, 'utf8');
      expect(html.startsWith('<!doctype html>')).toBe(true);
      expect(html.endsWith('</html>\n')).toBe(true);
      expect(html).toContain('Findings and review guardrails');
      expect(html).toContain("script-src 'none'");
      expect(html).not.toMatch(/<script(?:\s|>)/iu);
      expect(parseJsonOutput(capture.stdout)).toMatchObject({
        command: 'report',
        ok: true,
        exitCode: 0,
        reportSummary: {
          analysisId: 'sha256:5529d197812cac5c36971eb23ee59826913dc8af70fa7da9c7a74fae70406a95',
          rendererVersion: '0.1.0',
          metricsRendered: '8',
          findingsRendered: '2',
          limitationsRendered: '2',
          bytesWritten: Buffer.byteLength(html, 'utf8').toString(10),
        },
      });
      expect(await readFile(reportAnalysisFixturePath, 'utf8')).toBe(sourceBefore);
      expect(temporaryOutputs(await readdir(directory))).toEqual([]);
    });
  });

  it('rejects invalid and oversized analysis without publishing output', async () => {
    await withTempDirectory(async (directory) => {
      const invalidInput = join(directory, 'invalid-analysis.json');
      const invalidOutput = join(directory, 'invalid-report.html');
      await writeFile(invalidInput, '{}\n', { encoding: 'utf8', flag: 'wx' });
      const invalidCapture = captureIo();
      expect(
        await runCli(['report', invalidInput, '--out', invalidOutput, '--json'], invalidCapture.io),
      ).toBe(1);
      expect(parseJsonOutput(invalidCapture.stdout)).toMatchObject({
        diagnostics: [{ code: 'CLI_ANALYSIS_INPUT_INVALID', category: 'schema' }],
      });

      const oversizedInput = join(directory, 'oversized-analysis.json');
      const oversizedOutput = join(directory, 'oversized-report.html');
      await writeFile(oversizedInput, '', { encoding: 'utf8', flag: 'wx' });
      await truncate(oversizedInput, MAX_ANALYSIS_INPUT_BYTES + 1);
      const oversizedCapture = captureIo();
      expect(
        await runCli(
          ['report', oversizedInput, '--out', oversizedOutput, '--json'],
          oversizedCapture.io,
        ),
      ).toBe(4);
      expect(parseJsonOutput(oversizedCapture.stdout)).toMatchObject({
        diagnostics: [{ code: 'CLI_ANALYSIS_INPUT_LIMIT', category: 'resource' }],
      });

      const pollutedInput = join(directory, 'polluted-analysis.json');
      const pollutedOutput = join(directory, 'polluted-report.html');
      await writeFile(pollutedInput, '{"__proto__":{"polluted":true}}\n', {
        encoding: 'utf8',
        flag: 'wx',
      });
      const pollutedCapture = captureIo();
      expect(
        await runCli(
          ['report', pollutedInput, '--out', pollutedOutput, '--json'],
          pollutedCapture.io,
        ),
      ).toBe(1);
      expect(parseJsonOutput(pollutedCapture.stdout)).toMatchObject({
        diagnostics: [{ code: 'CLI_ANALYSIS_INPUT_INVALID', category: 'schema' }],
      });
      expect(await readdir(directory)).toEqual([
        'invalid-analysis.json',
        'oversized-analysis.json',
        'polluted-analysis.json',
      ]);
    });
  });

  it('preserves an existing report after failure and rejects input/output identity', async () => {
    await withTempDirectory(async (directory) => {
      const invalidInput = join(directory, 'invalid-analysis.json');
      const output = join(directory, 'report.html');
      await writeFile(invalidInput, '{}\n', { encoding: 'utf8', flag: 'wx' });
      await writeFile(output, 'preserve-report\n', { encoding: 'utf8', flag: 'wx' });
      const invalidCapture = captureIo();
      expect(
        await runCli(
          ['report', invalidInput, '--out', output, '--force', '--json'],
          invalidCapture.io,
        ),
      ).toBe(1);
      expect(await readFile(output, 'utf8')).toBe('preserve-report\n');
      expect(temporaryOutputs(await readdir(directory))).toEqual([]);

      const identityCapture = captureIo();
      expect(
        await runCli(
          [
            'report',
            reportAnalysisFixturePath,
            '--out',
            reportAnalysisFixturePath,
            '--force',
            '--json',
          ],
          identityCapture.io,
        ),
      ).toBe(2);
      expect(parseJsonOutput(identityCapture.stdout)).toMatchObject({
        diagnostics: [{ code: 'CLI_SOURCE_OUTPUT_IDENTITY', category: 'security' }],
      });
    });
  });

  it('rejects missing output and duplicate flags as usage failures', async () => {
    const missingOutput = captureIo();
    expect(await runCli(['report', reportAnalysisFixturePath, '--json'], missingOutput.io)).toBe(1);
    expect(parseJsonOutput(missingOutput.stdout)).toMatchObject({ command: 'cli', exitCode: 1 });

    const duplicateForce = captureIo();
    expect(
      await runCli(
        [
          'report',
          reportAnalysisFixturePath,
          '--out',
          'report.html',
          '--force',
          '--force',
          '--json',
        ],
        duplicateForce.io,
      ),
    ).toBe(1);
    expect(parseJsonOutput(duplicateForce.stdout)).toMatchObject({
      diagnostics: [{ code: 'CLI_USAGE' }],
    });
  });
});
