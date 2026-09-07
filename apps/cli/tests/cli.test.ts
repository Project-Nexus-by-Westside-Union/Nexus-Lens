import { link, mkdtemp, readFile, readdir, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { runCli, type CliIo } from '../src/index.js';
import { processTraceFile } from '../src/pipeline.js';
import { AtomicOutputWriter, type SafeOutputError } from '../src/safe-output.js';

const validFixturePath = fileURLToPath(
  new URL('../../../tests/fixtures/trace-schema/valid/session-started.json', import.meta.url),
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
