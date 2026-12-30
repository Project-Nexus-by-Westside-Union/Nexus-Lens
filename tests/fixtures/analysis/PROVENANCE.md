# Batch 10 analysis fixture provenance

All files in this directory are synthetic Nexus Lens CLI fixtures created for Phase 2 Batch 10.
They contain no customer traces, prompts, credentials, private Nexus Platform contracts, or
production measurements.

- `default-configuration.json` is the canonical explicit form of the built-in standard analyzer
  configuration.
- `metric-only-configuration.json` disables all rules while retaining bounded metric reduction.
- `max-one-finding-configuration.json` exercises fail-closed configured resource limits.
- `golden-analysis.canonical.jsonl` is the byte-stable output produced from the fictional
  `rules-standard/all-positive.jsonl` trace with the default configuration (`analyzerVersion: 0.2.0`,
  including additive human-correction duration metrics).
- `legacy-analyzer-v0.1.0.canonical.jsonl` preserves the prior `analyzerVersion: 0.1.0` golden
  artifact as a backward-compatibility fixture for `lens.analysis.v0.1` parsing, reporting, and
  benchmark comparison.

The identifiers, values, findings, timings, costs, and outcomes are fictional. They are regression
evidence only and must not be presented as product-performance or customer evidence.
