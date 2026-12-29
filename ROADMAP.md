# Roadmap

## v1.0
- Offline browser and CLI use one deterministic engine.
- Counts-only JSON report, scan exit codes and explicit downloads.
- Pattern coverage documented alongside known gaps.
- Synthetic example + Node tests + optional browser smoke test.

## Candidate improvements (help wanted)
These are proposals, not shipped features or committed dates.

1. IPv6 literal detection: decide how to handle brackets, zone identifiers and
   collisions with colon-delimited identifiers. Add both positive and
   non-match cases with reserved documentation addresses.
2. A configurable local set of credential assignment keys: make it opt-in
   and validate keys to avoid regex injection; keep reports fixed and
   counts-only. Add synthetic tests for escaped and quoted values.
3. Evaluate false positives and missed patterns on a maintained suite of
   synthetic fixtures, with reproducible metrics and clearly stated limits,
   before making any accuracy claims.
4. Additional keyboard/screen-reader and cross-engine browser testing.

Read CONTRIBUTING and SECURITY before contributing. Use only deliberately
fictional examples; do not submit production logs or personal identifiers.
