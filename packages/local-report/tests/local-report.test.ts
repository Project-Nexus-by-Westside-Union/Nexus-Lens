import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { parseLensAnalysis, type LensAnalysis } from '@nexus-lens/report-model';
import { describe, expect, it } from 'vitest';

import { BoundedHtmlBuilder } from '../src/html-builder.js';
import {
  LOCAL_REPORT_DIAGNOSTIC_CODES,
  LOCAL_REPORT_LIMITS,
  LocalReportError,
  renderLensReport,
  renderLensReportJsonText,
} from '../src/index.js';

const analysisFixturePath = fileURLToPath(
  new URL('../../../tests/fixtures/report-model/valid/analysis.json', import.meta.url),
);
const structureFixturePath = fileURLToPath(
  new URL('../../../tests/fixtures/local-report/report-structure.json', import.meta.url),
);

interface ReportStructureFixture {
  readonly sha256: string;
  readonly bytes: number;
  readonly requiredHeadings: readonly string[];
}

function readAnalysis(): LensAnalysis {
  return parseLensAnalysis(JSON.parse(readFileSync(analysisFixturePath, 'utf8')) as unknown);
}

function readStructureFixture(): ReportStructureFixture {
  return JSON.parse(readFileSync(structureFixturePath, 'utf8')) as ReportStructureFixture;
}

function sha256(value: string): string {
  return createHash('sha256').update(value, 'utf8').digest('hex');
}

describe('local report rendering', () => {
  it('matches the reviewed deterministic structural snapshot', () => {
    const report = renderLensReport(readAnalysis());
    const expected = readStructureFixture();

    expect(Buffer.byteLength(report, 'utf8')).toBe(expected.bytes);
    expect(sha256(report)).toBe(expected.sha256);
    for (const heading of expected.requiredHeadings) {
      expect(report).toContain(`>${heading}<`);
    }
    expect(renderLensReport(readAnalysis())).toBe(report);
  });

  it('renders every required evidence section and exact values without JavaScript or remote resources', () => {
    const report = renderLensReport(readAnalysis());

    expect(report.startsWith('<!doctype html>')).toBe(true);
    expect(report).toContain("default-src 'none'");
    expect(report).toContain("script-src 'none'");
    expect(report).toContain("connect-src 'none'");
    expect(report).toContain('role="img"');
    expect(report).toContain('<title id="completeness-chart-title">');
    expect(report).toContain('<desc id="completeness-chart-description">');
    expect(report).toContain('<caption>Complete canonical metric inventory</caption>');
    expect(report).toContain('9007199254740993123456789 units');
    expect(report).toContain('CAD 0.123456');
    expect(report).toContain('2 / 3 (66.67%)');
    expect(report).toContain('Unavailable — pricing.incomplete');
    expect(report).toContain('Review only · not applied automatically');
    expect(report).toContain('One request lacks pricing provenance');

    expect(report).not.toMatch(/<script(?:\s|>)/iu);
    expect(report).not.toMatch(/<form(?:\s|>)/iu);
    expect(report).not.toMatch(/<a(?:\s|>)/iu);
    expect(report).not.toMatch(/\s(?:src|href|action)=["'](?:https?:|\/\/)/iu);
    expect(report).not.toMatch(/url\s*\(/iu);
    expect(Buffer.byteLength(report, 'utf8')).toBeLessThanOrEqual(LOCAL_REPORT_LIMITS.htmlBytes);
  });

  it('escapes hostile text in every rendered context and never turns URLs into links', () => {
    const source = readAnalysis();
    const hostile = `<script>alert("fixture")</script><img src=x onerror="alert(1)"> https://outside.invalid`;
    const firstFinding = source.findings[0];
    expect(firstFinding).toBeDefined();
    if (firstFinding === undefined) return;

    const report = renderLensReport({
      ...source,
      findings: [
        {
          ...firstFinding,
          title: hostile,
          observation: hostile,
          recommendation: hostile,
          guardrail: hostile,
        },
        ...source.findings.slice(1),
      ],
    });

    expect(report).not.toContain('<script>alert');
    expect(report).not.toContain('<img src=x');
    expect(report).toContain('&lt;script&gt;alert(&quot;fixture&quot;)&lt;/script&gt;');
    expect(report).toContain('&lt;img src=x onerror=&quot;alert(1)&quot;&gt;');
    expect(report).toContain('https://outside.invalid');
    expect(report).not.toMatch(/<a(?:\s|>)/iu);
    expect(report).not.toMatch(/\s(?:src|href|action)=["'](?:https?:|\/\/)/iu);
  });

  it('strictly parses JSON input and fails closed at the output byte limit', () => {
    const sourceText = readFileSync(analysisFixturePath, 'utf8');
    expect(renderLensReportJsonText(sourceText)).toBe(renderLensReport(readAnalysis()));
    expect(() => renderLensReportJsonText('{}')).toThrow();

    const builder = new BoundedHtmlBuilder(8);
    builder.append('12345678');
    expect(builder.byteLength()).toBe(8);
    expect(() => builder.append('9')).toThrowError(LocalReportError);
    try {
      builder.append('9');
    } catch (error) {
      expect(error).toMatchObject({ code: LOCAL_REPORT_DIAGNOSTIC_CODES.resourceLimit });
    }
  });
});
