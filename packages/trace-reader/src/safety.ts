import { TRACE_DIAGNOSTIC_CODES, type TraceDiagnosticCode } from './diagnostics.js';
import type { TraceReaderLimits } from './limits.js';

const PROHIBITED_KEYS = new Set(['__proto__', 'prototype', 'constructor']);

export interface JsonSafetyViolation {
  readonly code: TraceDiagnosticCode;
  readonly path: ReadonlyArray<string | number>;
}

interface PendingValue {
  readonly value: unknown;
  readonly path: ReadonlyArray<string | number>;
  readonly containerDepth: number;
}

function exceedsUtf8Limit(value: string, maximumBytes: number): boolean {
  return Buffer.byteLength(value, 'utf8') > maximumBytes;
}

export function inspectJsonSafety(
  value: unknown,
  limits: TraceReaderLimits,
): JsonSafetyViolation | null {
  const stack: PendingValue[] = [{ value, path: [], containerDepth: 0 }];
  let traversedItems = 0;

  while (stack.length > 0) {
    const current = stack.pop();
    if (current === undefined) {
      break;
    }

    if (typeof current.value === 'string') {
      if (exceedsUtf8Limit(current.value, limits.maxStringBytes)) {
        return { code: TRACE_DIAGNOSTIC_CODES.stringLimit, path: current.path };
      }
      continue;
    }

    if (current.value === null || typeof current.value !== 'object') {
      continue;
    }

    const nextDepth = current.containerDepth + 1;
    if (nextDepth > limits.maxDepth) {
      return { code: TRACE_DIAGNOSTIC_CODES.depthLimit, path: current.path };
    }

    if (Array.isArray(current.value)) {
      traversedItems += current.value.length;
      if (traversedItems > limits.maxItemsPerEvent) {
        return { code: TRACE_DIAGNOSTIC_CODES.eventItemLimit, path: current.path };
      }

      for (let index = current.value.length - 1; index >= 0; index -= 1) {
        stack.push({
          value: current.value[index],
          path: [...current.path, index],
          containerDepth: nextDepth,
        });
      }
      continue;
    }

    const keys = Object.keys(current.value);
    if (keys.length > limits.maxKeysPerObject) {
      return { code: TRACE_DIAGNOSTIC_CODES.objectKeyLimit, path: current.path };
    }

    traversedItems += keys.length;
    if (traversedItems > limits.maxItemsPerEvent) {
      return { code: TRACE_DIAGNOSTIC_CODES.eventItemLimit, path: current.path };
    }

    const record = current.value as Record<string, unknown>;
    for (let index = keys.length - 1; index >= 0; index -= 1) {
      const key = keys[index];
      if (key === undefined) {
        continue;
      }
      const path = [...current.path, key];
      if (PROHIBITED_KEYS.has(key)) {
        return { code: TRACE_DIAGNOSTIC_CODES.prohibitedKey, path };
      }
      if (exceedsUtf8Limit(key, limits.maxStringBytes)) {
        return { code: TRACE_DIAGNOSTIC_CODES.stringLimit, path };
      }
      stack.push({ value: record[key], path, containerDepth: nextDepth });
    }
  }

  return null;
}
