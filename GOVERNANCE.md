# Nexus Lens Governance

## Initial model

Nexus Lens begins as a maintainer-led open-source project sponsored by Westside Union. The project should become contribution-friendly without allowing runtime vendors, hosted-service interests, or a single adapter to control the neutral trace contract.

## Roles

- **Maintainers:** Approve releases, contracts, security fixes, ADRs, and contributor access.
- **Committers:** Merge scoped changes after review under maintainer policy.
- **Contributors:** Propose issues, docs, fixtures, adapters, and code through pull requests.

## Decisions

- Routine implementation: pull-request review.
- Public contract or architecture: ADR + maintainer approval.
- Security-sensitive change: private review where needed.
- License, trademark, data-governance, or commercial-boundary change: Westside Union approval plus appropriate legal review.

## Neutrality

- Required fields cannot privilege a vendor-specific concept where a neutral concept works.
- Runtime/provider-specific semantics use adapters or namespaced extensions.
- Comparative reports disclose configurations and evidence scope.
- Sponsorship does not allow hidden data collection or lock-in.

## Releases

At least one maintainer who did not implement the change reviews public schema and security-critical releases. Release artifacts are immutable.

## Future evolution

After meaningful external adoption, maintainers may propose a technical steering model. Do not promise a foundation or independent governance body before contributors and responsibilities exist.

