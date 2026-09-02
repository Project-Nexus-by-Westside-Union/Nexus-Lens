# Nexus Lens: Decisions and Remaining Owner Inputs

**Document version:** 2.0.0  
**Target milestone:** Phase 0 entry gate  
**Status:** Governing decisions recorded; three publication inputs remain  
**Date:** 2026-09-02

This document records the owner decisions applied to Phase 0 and Phase 1 and the few inputs that remain unresolved. It does not reopen technical decisions already established in the specifications.

## Resolved decisions

### 1. Foundation ADRs

Approved:

- [ADR-0001: Local-first, read-only MVP](../adr/ADR-0001-local-first-read-only-mvp.md)
- [ADR-0002: Neutral, versioned trace contract](../adr/ADR-0002-neutral-versioned-trace-contract.md)
- [ADR-0003: Standalone open-source core and commercial Nexus boundary](../adr/ADR-0003-open-core-boundary.md)

These are the governing architectural constraints for v0.1.

### 2. Open-source licence

Apache License 2.0 is the intended project licence.

The root `LICENSE` file must retain the official Apache 2.0 text unchanged. The line `Copyright [yyyy] [name of copyright owner]` is part of the official appendix and is not unfinished repository boilerplate.

Project-specific copyright attribution may later be placed in an optional `NOTICE` file or source-file SPDX header after the exact legal copyright-holder name is confirmed.

### 3. Contributor sign-off

Use the Developer Certificate of Origin (DCO) as the initial contribution sign-off model. External contribution automation is deferred until the repository is ready to accept outside pull requests.

### 4. Security reporting

Use GitHub Private Vulnerability Reporting as the initial private reporting channel. Do not invent or publish an unconfirmed email address.

### 5. Workspace and CLI naming

For Phase 0 and Phase 1:

- `Nexus Lens` remains the provisional product name.
- Internal workspace packages may use `@nexus-lens/*`.
- Every package remains private and unpublished.
- The provisional CLI binary is `nexus-lens`, not the generic `lens`.
- Public npm publication requires a separate name and scope availability review.

### 6. Redaction and pseudonymization

Do not derive a hashing secret from `traceId`, an input digest, or a fixed public prefix. Those values are public and do not protect low-entropy identifiers.

The default redaction mode removes prohibited/unneeded fields deterministically. High-entropy correlation IDs required for analysis may remain. Sensitive-identifier pseudonymization is opt-in and uses HMAC-SHA256 with an operator-provided key file or other approved secure configuration source. A literal secret is not accepted as a CLI argument.

Reproducibility means identical input, configuration, versions, and pseudonymization key produce identical output.

### 7. Phase 0/1 physical structure

Approved units:

- `packages/trace-schema`
- `packages/trace-reader`
- `packages/redaction`
- `apps/cli`

Do not create Phase 2–5 placeholder packages.

## Remaining owner inputs

These items do not block local Phase 0/1 implementation, but they must be resolved before the related public operation.

| Input                                | Needed before                                   | Current treatment                                             |
| ------------------------------------ | ----------------------------------------------- | ------------------------------------------------------------- |
| Exact legal copyright-holder wording | Adding `NOTICE` or copyright source headers     | Keep official `LICENSE` unchanged; do not invent attribution. |
| Monitored security email address     | Publishing an email-based reporting route       | Use GitHub Private Vulnerability Reporting first.             |
| Final product/npm scope availability | Publishing packages or declaring the name final | Keep packages private and names provisional.                  |

## Phase 0/1 approval boundary

Approval of this document authorizes planning around the decisions above. Production implementation begins only after the revised [implementation plan](INITIAL_REPOSITORY_AND_TRACE_VERTICAL_SLICE_PLAN.md) receives explicit approval.
