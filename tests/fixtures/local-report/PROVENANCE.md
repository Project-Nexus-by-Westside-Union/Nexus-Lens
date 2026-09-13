# Local-report fixture provenance

The Batch 11 structural snapshot is generated from
`tests/fixtures/report-model/valid/analysis.json`, a synthetic contract fixture containing no
customer traces, prompts, credentials, private Nexus Platform contracts, or production
measurements.

`report-structure.json` records the SHA-256 digest, exact UTF-8 byte length, and required headings
of the deterministic HTML string before the CLI adds its final LF. This gives the complete rendered
artifact a stable regression check without committing a duplicate generated HTML file.

The report values and findings are fictional and must not be presented as product-performance or
customer evidence.
