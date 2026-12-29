# Contributing

Useful contributions include reproducing false positives/negatives using
synthetic data, adding bounded rules, improving accessibility and making the
counts-only report more useful without exposing source text.

1. Fork/clone the repository and create a feature branch.
2. Use Node.js 20+ and run `npm test` before/after your change.
3. For a rule change, add a synthetic detection test and a non-match test;
   consider overlapping matches and repeated redaction.
4. Review browser UI changes in light/dark mode and a narrow viewport.
5. Document the heuristic's limits. Avoid claiming complete anonymization.
6. Open a focused PR explaining behavior and tests, disclosing AI assistance
   where it contributed materially.

Never include real credentials, PII, customer data or proprietary logs in
issues, PRs, screenshots, fixtures or CI output. Use reserved example domains,
documentation IP addresses and deliberately fictional token strings.
Do not add networking, telemetry or persistent input storage.
