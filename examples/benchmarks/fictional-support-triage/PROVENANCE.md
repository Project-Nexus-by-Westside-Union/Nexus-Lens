# Fictional Support Triage Benchmark Suite — Provenance

All files in `examples/benchmarks/fictional-support-triage/` are wholly synthetic, fictional
fixtures generated deterministically by `scripts/generate-fictional-benchmark-suite.mjs`.

- **Classification:** `synthetic`
- **License:** Apache-2.0
- **Matrix:** 10 fictional support-triage cases × 3 candidate configurations × 3 repetitions = 90
  `lens.analysis.v0.1` artifacts.
- **Configurations:**
  - `cfg-economical-fast`: non-dominated (lowest cost per accepted outcome and lowest latency).
  - `cfg-quality-focused`: non-dominated (highest outcome quality and zero human correction time).
  - `cfg-legacy-baseline`: dominated by both `cfg-economical-fast` and `cfg-quality-focused`.
- **Privacy & commercial boundary:** Contains no customer traces, prompts, completions, tool
  payloads, credentials, private Nexus Platform contracts, or production measurements. Values are
  for demonstration and deterministic regression testing only.
