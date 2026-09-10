import type { RedactionSuccess } from '@nexus-lens/redaction';
import type { Finding, Limitation } from '@nexus-lens/report-model';

export interface RuleEvaluationContext {
  readonly orderingReliable: boolean;
  readonly maxFindings: number;
  readonly maxEvidenceEventIdsPerFinding: number;
}

export interface RuleEvaluationResult {
  readonly findings: readonly Finding[];
  readonly limitations: readonly Limitation[];
}

export interface AnalyzerRuleSet {
  readonly ruleSetVersion: string;
  readonly ruleIds: readonly string[];
  consume(redacted: RedactionSuccess): void;
  finish(context: RuleEvaluationContext): RuleEvaluationResult;
}
