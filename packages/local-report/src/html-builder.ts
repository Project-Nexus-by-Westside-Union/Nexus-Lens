import { reportResourceLimitError } from './errors.js';

export class BoundedHtmlBuilder {
  private readonly chunks: string[] = [];
  private bytes = 0;

  constructor(private readonly maximumBytes: number) {
    if (!Number.isSafeInteger(maximumBytes) || maximumBytes <= 0) {
      throw reportResourceLimitError();
    }
  }

  append(fragment: string): void {
    const fragmentBytes = Buffer.byteLength(fragment, 'utf8');
    if (fragmentBytes > this.maximumBytes - this.bytes) {
      throw reportResourceLimitError();
    }
    this.bytes += fragmentBytes;
    this.chunks.push(fragment);
  }

  finish(): string {
    return this.chunks.join('');
  }

  byteLength(): number {
    return this.bytes;
  }
}
