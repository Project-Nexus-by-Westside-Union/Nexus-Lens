import { stat } from 'node:fs/promises';
import { resolve } from 'node:path';

import { runCli } from '../apps/cli/dist/index.js';

class CaptureWriter {
  value = '';

  write(text) {
    this.value += text;
  }
}

async function main() {
  const inputArgument = process.argv[2];
  if (inputArgument === undefined || process.argv.length !== 3) {
    throw new Error('Usage: pnpm perf:measure <input-file>');
  }

  const inputPath = resolve(inputArgument);
  const inputStats = await stat(inputPath, { bigint: true });
  if (!inputStats.isFile()) {
    throw new Error('Performance input must be a regular file.');
  }

  const stdout = new CaptureWriter();
  const stderr = new CaptureWriter();
  const startedAt = process.hrtime.bigint();
  const exitCode = await runCli(['validate', inputPath, '--json'], { stdout, stderr });
  const elapsedNanoseconds = process.hrtime.bigint() - startedAt;
  const usage = process.resourceUsage();

  if (exitCode !== 0) {
    throw new Error('Performance validation failed with exit code ' + exitCode.toString(10) + '.');
  }
  const cliReport = JSON.parse(stdout.value);
  process.stdout.write(
    JSON.stringify({
      schemaVersion: 'lens.performance.phase1.v0.1',
      operation: 'validate',
      nodeVersion: process.version,
      platform: process.platform,
      architecture: process.arch,
      inputBytes: inputStats.size.toString(10),
      elapsedMilliseconds: (elapsedNanoseconds / 1_000_000n).toString(10),
      maximumResidentSetBytes: (BigInt(usage.maxRSS) * 1_024n).toString(10),
      cliExitCode: exitCode,
      cliReport,
      stderrEmpty: stderr.value.length === 0,
    }) + '\n',
  );
}

await main();
