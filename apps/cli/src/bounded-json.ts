import { open, type FileHandle } from 'node:fs/promises';

const READ_CHUNK_BYTES = 65_536;
const DEFAULT_MAX_JSON_DEPTH = 32;
const PROHIBITED_KEYS = new Set(['__proto__', 'prototype', 'constructor']);

export interface ReadBoundedJsonOptions<TError extends Error> {
  readonly maxBytes: number;
  readonly maxDepth?: number;
  readonly createNonRegularFileError: () => TError;
  readonly createIoError: () => TError;
  readonly createLimitError: () => TError;
  readonly createInvalidJsonError: () => TError;
  readonly isOwnedError: (error: unknown) => error is TError;
}

function isSafeJsonStructure(value: unknown, maxDepth: number): boolean {
  const stack: Array<{ readonly value: unknown; readonly depth: number }> = [{ value, depth: 0 }];

  while (stack.length > 0) {
    const current = stack.pop();
    if (current === undefined) {
      break;
    }
    if (current.value === null || typeof current.value !== 'object') {
      continue;
    }

    const nextDepth = current.depth + 1;
    if (nextDepth > maxDepth) {
      return false;
    }

    if (Array.isArray(current.value)) {
      for (let index = current.value.length - 1; index >= 0; index -= 1) {
        stack.push({ value: current.value[index], depth: nextDepth });
      }
      continue;
    }

    const record = current.value as Record<string, unknown>;
    for (const key of Object.keys(record)) {
      if (PROHIBITED_KEYS.has(key)) {
        return false;
      }
      stack.push({ value: record[key], depth: nextDepth });
    }
  }

  return true;
}

export async function readBoundedJsonFile<TError extends Error>(
  path: string,
  options: ReadBoundedJsonOptions<TError>,
): Promise<unknown> {
  const maxDepth = options.maxDepth ?? DEFAULT_MAX_JSON_DEPTH;
  let handle: FileHandle | undefined;

  try {
    handle = await open(path, 'r');
    const stats = await handle.stat();
    if (!stats.isFile()) {
      throw options.createNonRegularFileError();
    }
    if (!Number.isSafeInteger(stats.size) || stats.size > options.maxBytes) {
      throw options.createLimitError();
    }

    const chunks: Buffer[] = [];
    let totalBytes = 0;
    const chunk = Buffer.allocUnsafe(Math.min(READ_CHUNK_BYTES, options.maxBytes + 1));

    while (true) {
      const remaining = options.maxBytes - totalBytes;
      const toRead = Math.min(chunk.length, remaining + 1);
      const { bytesRead } = await handle.read(chunk, 0, toRead, null);
      if (bytesRead === 0) {
        break;
      }
      totalBytes += bytesRead;
      if (totalBytes > options.maxBytes) {
        throw options.createLimitError();
      }
      chunks.push(Buffer.from(chunk.subarray(0, bytesRead)));
    }

    const payload = chunks.length === 1 ? (chunks[0] as Buffer) : Buffer.concat(chunks, totalBytes);
    let value: unknown;
    try {
      const text = new TextDecoder('utf-8', { fatal: true }).decode(payload);
      value = JSON.parse(text) as unknown;
    } catch {
      throw options.createInvalidJsonError();
    }

    if (!isSafeJsonStructure(value, maxDepth)) {
      throw options.createInvalidJsonError();
    }

    return value;
  } catch (error) {
    if (options.isOwnedError(error)) {
      throw error;
    }
    throw options.createIoError();
  } finally {
    if (handle !== undefined) {
      try {
        await handle.close();
      } catch {
        // Closing a read-only handle is best effort and cannot expose the input.
      }
    }
  }
}
