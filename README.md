# RedactBridge

**Review before you share.** An offline, dependency-free text redaction preflight
for developers, support engineers, analysts and people who use AI assistants.

A crash log may contain an API token; a support ticket may contain an email or
IP address. RedactBridge replaces common recognizable patterns before you
share the text, and produces a machine-readable counts-only report. Both the
CLI and browser use the same deterministic JavaScript engine.

> **Advisory, not anonymization.** Redaction is imperfect. Never assume a
> zero-match scan or its output is safe to share, and never paste confidential
> information into an untrusted application. Real-world adoption, regulatory
> compliance and detection accuracy on real data have not been established.

## Try it

Download/clone this repository and open `index.html` directly in a modern
browser (no install, server or account needed). Select **Load example** and
**Run preflight**. You can also paste UTF-8 text or open a local text file.
Enable optional international phone-like detection if useful. Review the output,
then explicitly copy/download redacted text or JSON counts.

For command-line use, install Node.js 20 or later. No npm dependencies.

```sh
node cli.js --help
node cli.js scan examples/support-ticket.txt
node cli.js redact examples/support-ticket.txt
node cli.js redact examples/support-ticket.txt --report > redacted.txt 2> counts.json
npm test
```

The example is entirely fictitious and includes five detectable categories.
Example excerpts:

```text
owner=[REDACTED:email]
password="[REDACTED:credential_assignment]"
Authorization: Bearer [REDACTED:bearer_token]
source_ip=[REDACTED:ipv4]
card-like test value: [REDACTED:payment_card]
Service returned HTTP 503. Queue length: 19.
```

Output of `scan` is JSON counts only, including zero-valued known categories.
The report intentionally excludes raw values, hashes, positions, previews and
input length. Redaction markers are fixed by category, not unique identifiers.
Each non-overlapping replacement counts once; overlapping detections are
merged and labeled with the highest-priority rule.

### Command-line contract

| Command | stdout | stderr | Exit |
| --- | --- | --- | --- |
| `scan [FILE|-]` | JSON counts only | Generic error only | 0 clean; 3 findings; 2 invalid input |
| `redact [FILE|-]` | Redacted text | Generic error only | 0 success; 2 invalid input |
| `redact [FILE|-] --report` | Redacted text | JSON counts or generic error | 0 success; 2 invalid input |

`--phones` is available for both commands. Omitting FILE or passing `-`
reads stdin. Use **different output and input file paths** when redirecting:
shell redirection can overwrite an input file before the CLI opens it. The CLI
never overwrites the input itself. A scan with findings exits 3 so scripts can
treat it as a gate, but a clean scan is not proof of safety. This gate does not
substitute for credential scanners, organizational policy or manual review.

### Reusing the engine

```js
const { inspect } = require("./src/core");
const result = inspect("owner=case-worker@example.test", { detectPhone: false });
console.log(result.redacted); // owner=[REDACTED:email]
console.log(result.report.findings); // 1
```

`inspect(text, { detectPhone })` returns `{redacted, report}`, using schema
version 1. Maximum UTF-8 input size is 2 MiB; NUL-containing and invalid UTF-8
files are rejected. Both frontends operate on text, not binary documents.
CLI/file loading decodes UTF-8 including removal of an initial BOM. The engine
does not parse whole files as JSON, CSV or a specific log format.

## Detection coverage and limitations

| Category | Supported heuristic |
| --- | --- |
| Private key block | PEM-like private key headers, complete or truncated block |
| Credential assignments | Recognized keys such as password, passwd, API key, token, secret and common variants; single-line quoted or unquoted values |
| Bearer / Basic | Recognizable authorization scheme followed by a token of at least eight characters |
| GitHub-style token | Common gh[pousr] and github_pat prefixes with bounded length |
| AWS-style access key ID | AKIA/ASIA followed by 16 uppercase alphanumerics; not a service check |
| JWT-like token | Three base64url-like segments starting with eyJ; unverified |
| URL credentials | Recognizable scheme with user:password@, up to a 32-character scheme |
| Email | Common ASCII addresses |
| IPv4 | Dotted decimal with valid octets, excluding leading zeros |
| Card-like | 13–19 consecutive or space/hyphen-separated digits passing Luhn |
| Phone-like (optional) | + prefix with 8–15 digits and common separators |

Known gaps include encoded/obfuscated/split secrets, many provider formats,
multiline or custom assignment keys, IPv6, non-ASCII email addresses, names,
locations, health/financial records, addresses, national IDs and local phone
formats. Short Basic/Bearer strings may be missed. Repeated numbers,
version-like values, test values and ordinary tokens can be false positives.
Card-like or email matching is **not** verification. Redactions are conservative:
overlapping patterns can remove extra context and format-preserving output is
not guaranteed. Input outside the supported patterns passes through unchanged.

## Privacy model

- No analytics, network requests, AI API, third-party scripts, database,
  remote fonts, cookies, application storage, or upload endpoint.
- Browser UI loads code/styles from the local folder and uses a restrictive
  content security policy. Paste, input file reading, and redaction take place
  in browser memory; the original remains visible until cleared or closed.
- The browser/OS, extensions, clipboard, swap, downloads, terminal and shell
  history are outside this tool's control. Clearing isn't secure erasure.
- CLI output may be logged by your shell or downstream processes. Do not paste
  secrets in command arguments; use a protected file or stdin.
- Use a trusted local copy and scrutinize code changes before handling sensitive
  material. If a real credential was exposed, rotate/revoke it promptly.

## Development and evidence

`npm test` runs the dependency-free Node test suite. CI runs these tests
on Node 20, 22 and 24, with read-only repository permissions.
Optional browser smoke test: install Python Playwright separately (e.g.
`python -m pip install playwright` and `python -m playwright install chromium`),
then run `python test/browser_smoke.py`. A local headless Chromium test exercised the file:// entry point in light/dark
modes at 320, 390, 768 and 1440 pixels. It checked sample results, local file
input, stale output clearing, download initiation, text-safe rendering,
no external requests, console errors and horizontal overflow. These are
synthetic checks, not independent validation, and other browser engines have
not been verified. See [CONTRIBUTING.md](CONTRIBUTING.md) and [SECURITY.md](SECURITY.md). See the [roadmap](ROADMAP.md) for proposed work.

This is a practical, AI-assisted open-source project maintained by Shahid
Mulani (LeORM96). It is MIT-licensed. The examples and test data are synthetic,
not production records.
