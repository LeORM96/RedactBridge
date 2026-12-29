/* RedactBridge — deterministic, offline, advisory redaction. */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.RedactBridge = api;
})(typeof globalThis === "object" ? globalThis : this, function () {
  "use strict";
  const MAX_BYTES = 2 * 1024 * 1024;
  const LABELS = Object.freeze({
    private_key: "Private key blocks",
    credential_assignment: "Credential assignments",
    bearer_token: "Bearer tokens",
    github_token: "GitHub-style tokens",
    aws_access_key: "AWS-style access key IDs",
    jwt: "JWT-like tokens",
    url_credentials: "URL credentials",
    email: "Email addresses",
    ipv4: "IPv4 addresses",
    payment_card: "Luhn-valid card-like numbers",
    phone: "International phone-like numbers",
  });
  const placeholder = /^\[REDACTED:[a-z_]+\]$/;
  const markerPattern = /\[REDACTED:[a-z_]+\]/g;
  const byteLength = (s) => new TextEncoder().encode(s).byteLength;
  const isIPv4 = (v) => v.split(".").every((part) => Number(part) <= 255 && (part === "0" || !part.startsWith("0")));
  function isCard(v) {
    const digits = v.replace(/\D/g, "");
    if (digits.length < 13 || digits.length > 19 || /^([0-9])\1+$/.test(digits)) return false;
    let sum = 0, double = false;
    for (let i = digits.length - 1; i >= 0; i--) {
      let d = Number(digits[i]) * (double ? 2 : 1);
      sum += d > 9 ? d - 9 : d;
      double = !double;
    }
    return sum % 10 === 0;
  }
  const rules = [
    {kind:"private_key", regex:/-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY-----[\s\S]*?(?:-----END (?:[A-Z0-9]+ )*PRIVATE KEY-----|$)/g},
    {kind:"credential_assignment", regex:/(?<![\w-])["']?(?:api[_-]?key|access[_-]?token|refresh[_-]?token|auth[_-]?token|client[_-]?secret|password|passwd|secret|token|aws_secret_access_key)["']?[\t ]*[:=][\t ]*(?:"((?:\\.|[^"\\\r\n])*)"|'((?:\\.|[^'\\\r\n])*)'|(\[REDACTED:[a-z_]+\]|[^\s,;}\]]+))/gdi, groups:[1,2,3]},
    {kind:"bearer_token", regex:/\b(?:Bearer|Basic)[\t ]+([A-Za-z0-9._~+\/-]{8,}={0,2})(?![A-Za-z0-9._~+\/=\-])/gdi, groups:[1]},
    {kind:"github_token", regex:/\b(?:gh[pousr]_[A-Za-z0-9]{30,255}|github_pat_[A-Za-z0-9_]{30,255})(?![A-Za-z0-9_])/g},
    {kind:"aws_access_key", regex:/\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/g},
    {kind:"jwt", regex:/(?<![A-Za-z0-9_-])eyJ[A-Za-z0-9_-]{3,}\.[A-Za-z0-9_-]{3,}\.[A-Za-z0-9_-]{3,}(?![A-Za-z0-9_-])/g},
    {kind:"url_credentials", regex:/\b[a-z][a-z0-9+.-]{0,31}:\/\/([^\s\/@:]+:[^\s\/@]+)@/gdi, groups:[1]},
    {kind:"email", regex:/(?<![A-Z0-9._%+-])[A-Z0-9._%+-]{1,64}@[A-Z0-9](?:[A-Z0-9-]{0,61}[A-Z0-9])?(?:\.[A-Z0-9](?:[A-Z0-9-]{0,61}[A-Z0-9])?)*\.[A-Z]{2,63}(?![A-Z0-9-])/gi},
    {kind:"ipv4", regex:/(?<![\d.])(?:\d{1,3}\.){3}\d{1,3}(?![\d]|\.\d)/g, validate:isIPv4},
    {kind:"payment_card", regex:/(?<!\d)(?:\d[ -]?){12,18}\d(?![ -]?\d)/g, validate:isCard},
    {kind:"phone", regex:/(?<![\w+])\+[1-9](?:[ .()-]?\d){7,14}(?![ .()-]?\d)/g, optional:true},
  ];
  function inspect(input, options = {}) {
    if (typeof input !== "string") throw new TypeError("Input must be text.");
    if (input.includes("\0")) throw new TypeError("Binary/NUL input is not supported.");
    if (byteLength(input) > MAX_BYTES) throw new RangeError("Text exceeds the 2 MiB limit.");
    const candidates = [];
    // Each pattern scans original text. Merge overlaps instead of redacting in
    // multiple passes, which can leave a partially overlapping secret intact.
    const priorMarks = Array.from(input.matchAll(markerPattern), m => [m.index, m.index + m[0].length]);
    for (let priority = 0; priority < rules.length; priority++) {
      const rule = rules[priority];
      if (rule.optional && !options.detectPhone) continue;
      for (const m of input.matchAll(rule.regex)) {
        let start = m.index, end = start + m[0].length;
        if (rule.groups) {
          const group = rule.groups.find(i => m.indices[i]);
          if (group === undefined) continue;
          [start, end] = m.indices[group];
        }
        const value = input.slice(start,end);
        if (!value || placeholder.test(value) || (rule.validate && !rule.validate(value))) continue;
        // Already-redacted marker is considered only when fully covered;
        // never skip a new raw secret merely because it contains a marker.
        candidates.push({start,end,kind:rule.kind,priority});
      }
    }
    candidates.sort((a,b) => a.start-b.start || a.priority-b.priority || b.end-a.end);
    const merged = [];
    for (const candidate of candidates) {
      const last = merged[merged.length-1];
      if (!last || candidate.start >= last.end) merged.push({...candidate});
      else {
        last.end = Math.max(last.end,candidate.end);
        if(candidate.priority < last.priority) {
          last.priority = candidate.priority; last.kind = candidate.kind;
        }
      }
    }
    // A candidate that partially overlaps an existing marker expands through
    // the whole marker, retaining a valid marker rather than its fragment.
    let markIndex = 0;
    for (const hit of merged) {
      while(markIndex < priorMarks.length && priorMarks[markIndex][1] <= hit.start) markIndex++;
      for(let j=markIndex;j<priorMarks.length && priorMarks[j][0] < hit.end;j++) {
        hit.start = Math.min(hit.start,priorMarks[j][0]);
        hit.end = Math.max(hit.end,priorMarks[j][1]);
      }
    }
    // Defensive coalescence in case marker expansion created another overlap.
    const finalHits = [];
    for (const hit of merged) {
      const last = finalHits[finalHits.length-1];
      if(last && hit.start < last.end) {
        last.end = Math.max(last.end,hit.end);
        if(hit.priority < last.priority) { last.kind=hit.kind;last.priority=hit.priority; }
      } else finalHits.push({...hit});
    }
    const counts = Object.fromEntries(Object.keys(LABELS).map(k => [k,0]));
    const chunks = [];
    let cursor = 0;
    for(const hit of finalHits) {
      chunks.push(input.slice(cursor,hit.start), "[REDACTED:" + hit.kind + "]");
      counts[hit.kind]++; cursor = hit.end;
    }
    chunks.push(input.slice(cursor));
    return {
      redacted: chunks.join(""),
      // No input length, positions, hashes, previews or raw values in reports.
      report: {schemaVersion:1, findings:finalHits.length, counts, options:{detectPhone:!!options.detectPhone}}
    };
  }
  return Object.freeze({inspect, LABELS, MAX_BYTES});
});
