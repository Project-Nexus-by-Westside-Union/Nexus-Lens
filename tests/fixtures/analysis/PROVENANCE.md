# Batch 10 analysis fixture provenance

All files in this directory are synthetic Nexus Lens CLI fixtures created for Phase 2 Batch 10.
They contain no customer traces, prompts, credentials, private Nexus Platform contracts, or
production measurements.

- `default-configuration.json` is the canonical explicit form of the built-in standard analyzer
  configuration.
- `metric-only-configuration.json` disables all rules while retaining bounded metric reduction.
- `max-one-finding-configuration.json` exercises fail-closed configured resource limits.
- `golden-analysis.canonical.jsonl` is the byte-stable output produced from the fictional
  `rules-standard/all-positive.jsonl` trace with the default configuration.

The identifiers, values, findings, timings, costs, and outcomes are fictional. They are regression
evidence only and must not be presented as product-performance or customer evidence.
