import { once } from 'node:events';
import { open, unlink } from 'node:fs/promises';
import { resolve } from 'node:path';

const DEFAULT_TARGET_BYTES = 1_073_700_000n;
const MAX_TARGET_BYTES = 1_073_741_824n;
const MAX_EVENTS = 250_000;

function parseTarget(value) {
  if (value === undefined) return DEFAULT_TARGET_BYTES;
  if (!/^[1-9]\d*$/u.test(value)) {
    throw new Error('Target bytes must be a positive decimal integer.');
  }
  const parsed = BigInt(value);
  if (parsed > MAX_TARGET_BYTES) {
    throw new Error('Target bytes must not exceed the Phase 1 file limit.');
  }
  return parsed;
}

function eventLine(index) {
  const ordinal = (index + 1).toString(10);
  return (
    JSON.stringify({
      schemaVersion: 'lens.trace.v0.1',
      eventId: 'evt_perf_' + ordinal.padStart(9, '0'),
      traceId: 'trc_perf_fixture',
      sessionId: 'ses_perf_fixture',
      taskId: null,
      executionId: null,
      parentExecutionId: null,
      sequence: ordinal,
      occurredAt: '2026-09-05T12:00:00.000Z',
      observedAt: '2026-09-05T12:00:00.001Z',
      source: {
        adapterId: 'neutral-jsonl',
        adapterVersion: '0.1.0',
        runtimeId: 'fictional-runtime',
        runtimeVersion: 'performance-fixture',
      },
      dataClassification: 'internal',
      extensions: {
        'com.nexus.performance': { padding: 'p'.repeat(4_600) },
      },
      eventType: 'session.started',
      payload: { sessionClass: 'batch' },
    }) + '\n'
  );
}

async function main() {
  const outputArgument = process.argv[2];
  if (outputArgument === undefined || process.argv.length > 4) {
    throw new Error('Usage: pnpm perf:generate <output-file> [target-bytes]');
  }
  const outputPath = resolve(outputArgument);
  const targetBytes = parseTarget(process.argv[3]);
  const outputFile = await open(outputPath, 'wx', 0o600);
  const stream = outputFile.createWriteStream();
  let bytesWritten = 0n;
  let eventsWritten = 0;

  try {
    for (let index = 0; index < MAX_EVENTS; index += 1) {
      const line = eventLine(index);
      const lineBytes = BigInt(Buffer.byteLength(line, 'utf8'));
      if (bytesWritten + lineBytes > targetBytes) break;
      if (!stream.write(line, 'utf8')) {
        await once(stream, 'drain');
      }
      bytesWritten += lineBytes;
      eventsWritten += 1;
    }
    if (eventsWritten === MAX_EVENTS && bytesWritten < targetBytes) {
      throw new Error('The event-index ceiling was reached before the target size.');
    }
    stream.end();
    await once(stream, 'close');
  } catch (error) {
    stream.destroy();
    await outputFile.close().catch(() => undefined);
    await unlink(outputPath).catch(() => undefined);
    throw error;
  }

  process.stdout.write(
    JSON.stringify({
      output: outputPath,
      targetBytes: targetBytes.toString(10),
      bytesWritten: bytesWritten.toString(10),
      eventsWritten: eventsWritten.toString(10),
    }) + '\n',
  );
}

await main();
