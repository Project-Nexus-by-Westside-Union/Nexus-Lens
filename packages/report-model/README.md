# `@nexus-lens/report-model`

This private workspace package owns the initial `lens.analysis.v0.1` and
`lens.config.analysis.v0.1` JSON contracts. It provides strict Zod schemas, explicit codecs,
exact numeric primitives, canonical serialization, and deterministic SHA-256 identity helpers.

The package deliberately performs no trace reduction or rule evaluation. Its first two real
consumers are the Batch 8 `analyzer-core`, which will produce analysis artifacts, and the Batch 11
local report renderer, which will consume them. The CLI will use the same boundary for artifact
publication and validation.

Public JSON values never use JavaScript numbers for counts, units, byte counts, durations, money,
ratios, or exact decimals. Missing evidence is represented by an explicit `unavailable` value and
is not interchangeable with zero.
