import { once } from 'node:events';
import { open, unlink } from 'node:fs/promises';
import { resolve } from 'node:path';

const DEFAULT_EVENT_COUNT = 100_000;
const EVENTS_PER_WORKLOAD = 10;
const MAX_EVENT_COUNT = 250_000;

function parseEventCount(value) {
  if (value === undefined) return DEFAULT_EVENT_COUNT;
  if (!/^[1-9]\d*$/u.test(value)) {
    throw new Error('Event count must be a positive decimal integer.');
  }
  const parsed = Number(value);
  if (
    !Number.isSafeInteger(parsed) ||
    parsed > MAX_EVENT_COUNT ||
    parsed % EVENTS_PER_WORKLOAD !== 0
  ) {
    throw new Error(
      `Event count must be a multiple of ${EVENTS_PER_WORKLOAD} and no greater than ${MAX_EVENT_COUNT}.`,
    );
  }
  return parsed;
}

function identifiers(workloadIndex) {
  const suffix = (workloadIndex + 1).toString(10).padStart(5, '0');
  return {
    sessionId: `ses_phase2_${suffix}`,
    taskId: `tsk_phase2_${suffix}`,
    executionId: `exe_phase2_${suffix}`,
    resultId: `res_phase2_${suffix}`,
    callId: `call_phase2_${suffix}`,
  };
}

function envelope(sequence, eventType, ids, payload) {
  const eventOrdinal = sequence.toString(10).padStart(6, '0');
  const sessionOnly = eventType === 'session.started';
  return {
    schemaVersion: 'lens.trace.v0.2',
    eventId: `evt_phase2_${eventOrdinal}`,
    traceId: 'trc_phase2_performance',
    sessionId: ids.sessionId,
    taskId: sessionOnly ? null : ids.taskId,
    executionId: sessionOnly ? null : ids.executionId,
    parentExecutionId: null,
    sequence: sequence.toString(10),
    occurredAt: '2026-09-12T12:00:00.000Z',
    observedAt: '2026-09-12T12:00:00.001Z',
    source: {
      adapterId: 'neutral-jsonl',
      adapterVersion: '0.0.2',
      runtimeId: 'fictional-runtime',
      runtimeVersion: 'phase2-performance-fixture',
    },
    dataClassification: 'internal',
    eventType,
    payload,
  };
}

function workloadEvents(workloadIndex) {
  const ids = identifiers(workloadIndex);
  const firstSequence = workloadIndex * EVENTS_PER_WORKLOAD + 1;
  const requestEventId = `evt_phase2_${(firstSequence + 4).toString(10).padStart(6, '0')}`;
  return [
    envelope(firstSequence, 'session.started', ids, { sessionClass: 'batch' }),
    envelope(firstSequence + 1, 'route.selected', ids, {
      runtimeId: 'fictional-runtime',
      modelId: 'fictional-model',
      infrastructure: 'local',
      reasonCodes: ['cost_fit', 'privacy_fit'],
      policyVersion: 'fictional-policy-v1',
      routerVersion: 'fictional-router-v1',
    }),
    envelope(firstSequence + 2, 'tool.catalog_loaded', ids, {
      toolCount: '12',
      schemaUnits: '200',
      measurementMethod: 'adapter_estimated',
    }),
    envelope(firstSequence + 3, 'context.measured', ids, {
      totalUnits: '1000',
      systemUnits: '100',
      historyUnits: '300',
      toolSchemaUnits: '200',
      toolResultUnits: '100',
      measurementMethod: 'runtime_reported',
    }),
    envelope(firstSequence + 4, 'request.completed', ids, {
      provider: 'fictional-provider',
      model: 'fictional-model',
      requestClass: 'analysis',
      inputUnits: '1000',
      outputUnits: '100',
      cachedInputUnits: '100',
      reasoningUnits: '25',
      durationMs: '120',
      estimatedCostMicros: '17',
      currency: 'CAD',
      pricingVersion: 'fictional-2026-09-01',
      finishReason: 'stop',
    }),
    envelope(firstSequence + 5, 'tool.call_completed', ids, {
      toolId: 'fictional.records.lookup',
      callId: ids.callId,
      operation: 'read',
      durationMs: '30',
      requestBytes: '180',
      responseBytes: '1250',
      resultRows: '4',
      success: true,
      contentStored: false,
    }),
    envelope(firstSequence + 6, 'execution.completed', ids, {
      status: 'completed',
      durationMs: '210',
    }),
    envelope(firstSequence + 7, 'result.accepted', ids, {
      resultId: ids.resultId,
      acceptedBy: 'human',
      correctionRequired: false,
    }),
    envelope(firstSequence + 8, 'outcome.recorded', ids, {
      outcomeType: 'fictional_task_completed',
      status: 'achieved',
      value: '1.00',
      unit: 'task',
      qualityScore: '0.95',
      qualityScale: '0_to_1',
      evidenceRefs: [requestEventId],
      grader: { type: 'human', version: 'fictional-rubric-v1' },
    }),
    envelope(firstSequence + 9, 'task.completed', ids, { durationMs: '300' }),
  ];
}

async function main() {
  const outputArgument = process.argv[2];
  if (outputArgument === undefined || process.argv.length > 4) {
    throw new Error('Usage: pnpm perf:generate:phase2 <output-file> [event-count]');
  }
  const eventCount = parseEventCount(process.argv[3]);
  const outputPath = resolve(outputArgument);
  const outputFile = await open(outputPath, 'wx', 0o600);
  const stream = outputFile.createWriteStream();
  let bytesWritten = 0n;
  let eventsWritten = 0;

  try {
    for (
      let workloadIndex = 0;
      workloadIndex < eventCount / EVENTS_PER_WORKLOAD;
      workloadIndex += 1
    ) {
      for (const event of workloadEvents(workloadIndex)) {
        const line = JSON.stringify(event) + '\n';
        if (!stream.write(line, 'utf8')) {
          await once(stream, 'drain');
        }
        bytesWritten += BigInt(Buffer.byteLength(line, 'utf8'));
        eventsWritten += 1;
      }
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
      schemaVersion: 'lens.performance-fixture.phase2.v0.1',
      traceSchemaVersion: 'lens.trace.v0.2',
      eventCount: eventsWritten.toString(10),
      workloadCount: (eventsWritten / EVENTS_PER_WORKLOAD).toString(10),
      bytesWritten: bytesWritten.toString(10),
      synthetic: true,
    }) + '\n',
  );
}

await main();
