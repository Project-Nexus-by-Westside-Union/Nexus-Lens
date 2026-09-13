import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { resolve } from 'node:path';

import { runCli } from '../apps/cli/dist/index.js';

const SUPPORTED_OPERATIONS = new Set(['analyze', 'report']);

class CaptureWriter {
  value = '';

  write(text) {
    this.value += text;
  }
}

async function sha256(path) {
  const digest = createHash('sha256');
  for await (const chunk of createReadStream(path)) {
    digest.update(chunk);
  }
  return digest.digest('hex');
}

async function main() {
  const operation = process.argv[2];
  const inputArgument = process.argv[3];
  const outputArgument = process.argv[4];
  if (
    operation === undefined ||
    !SUPPORTED_OPERATIONS.has(operation) ||
    inputArgument === undefined ||
    outputArgument === undefined ||
    process.argv.length !== 5
  ) {
    throw new Error('Usage: pnpm perf:measure:phase2 <analyze|report> <input-file> <output-file>');
  }

  const inputPath = resolve(inputArgument);
  const outputPath = resolve(outputArgument);
  const inputStats = await stat(inputPath, { bigint: true });
  if (!inputStats.isFile()) {
    throw new Error('Performance input must be a regular file.');
  }

  const stdout = new CaptureWriter();
  const stderr = new CaptureWriter();
  const startedAt = process.hrtime.bigint();
  const exitCode = await runCli([operation, inputPath, '--out', outputPath, '--json'], {
    stdout,
    stderr,
  });
  const elapsedNanoseconds = process.hrtime.bigint() - startedAt;
  const usage = process.resourceUsage();

  if (exitCode !== 0) {
    throw new Error(`Performance ${operation} failed with exit code ${exitCode.toString(10)}.`);
  }

  const outputStats = await stat(outputPath, { bigint: true });
  const cliReport = JSON.parse(stdout.value);
  process.stdout.write(
    JSON.stringify({
      schemaVersion: 'lens.performance.phase2.v0.1',
      operation,
      nodeVersion: process.version,
      platform: process.platform,
      architecture: process.arch,
      inputBytes: inputStats.size.toString(10),
      inputSha256: await sha256(inputPath),
      outputBytes: outputStats.size.toString(10),
      outputSha256: await sha256(outputPath),
      elapsedMilliseconds: (elapsedNanoseconds / 1_000_000n).toString(10),
      maximumResidentSetBytes: (BigInt(usage.maxRSS) * 1_024n).toString(10),
      cliExitCode: exitCode,
      cliReport,
      stderrEmpty: stderr.value.length === 0,
    }) + '\n',
  );
}

await main();
