# Security Policy

## Supported versions

No production release exists yet. Supported-version details will be published with the first release.

## Reporting a vulnerability

Use GitHub Private Vulnerability Reporting for this repository. Do not report vulnerabilities that expose trace data, credentials, or private customer information in a public issue. A monitored security email may be added after Westside Union confirms the address.

Include:

- Affected version/commit.
- Reproduction steps using synthetic data.
- Expected impact.
- Suggested mitigation, if known.

Do not include real credentials or customer traces.

## Sensitive-data incident

If a secret or private trace is committed:

1. Stop distribution and notify maintainers privately.
2. Rotate affected credentials immediately.
3. Remove the data from current and historical artifacts using the approved incident process.
4. Review logs, releases, caches, and forks.
5. Document remediation without republishing the secret.

## Security design

See `docs/PRIVACY_AND_SECURITY.md` for required local-first, redaction, report-safety, and supply-chain controls.
