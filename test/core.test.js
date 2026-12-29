"use strict";
const {test}=require("node:test");
const assert=require("node:assert/strict");
const {inspect,MAX_BYTES}=require("../src/core");
const marker=k=>"[REDACTED:"+k+"]";
const cases=[
 ["private_key","-----BEGIN RSA PRIVATE KEY-----\nDEMO-NOT-KEY\n-----END RSA PRIVATE KEY-----","private_key"],
 ["incomplete private key","-----BEGIN PRIVATE KEY-----\nDEMO-NOT-KEY","private_key"],
 ["github","ghp_"+"X".repeat(36),"github_token"],
 ["github fine-grained","github_pat_"+"F".repeat(50),"github_token"],
 ["aws","AKIA"+"X".repeat(16),"aws_access_key"],
 ["jwt","eyJdemo.eyJdemo.signature","jwt"],
 ["email","alex@example.test","email"],
 ["IPv4","192.0.2.10","ipv4"],
 ["card","4111 1111 1111 1111","payment_card"]
];
for(const [name,value,kind] of cases)test("detects "+name,()=>{
  const got=inspect(value);assert.equal(got.redacted,marker(kind));assert.equal(got.report.counts[kind],1);assert.equal(got.report.findings,1);
  assert.ok(!JSON.stringify(got.report).includes(value));
});
test("quoted JSON assignment preserves surrounding syntax",()=>{
  const got=inspect('{"api_key":"fake-value", "client_secret": "secret value"}');assert.deepEqual(JSON.parse(got.redacted),{api_key:marker("credential_assignment"),client_secret:marker("credential_assignment")});
});
test("escaped quote remains within assignment redaction",()=>assert.equal(inspect('password="fictitious\\"qq"').redacted,'password="'+marker("credential_assignment")+'"'));
test("bare assignment and authorization tokens preserve keys",()=>assert.equal(inspect("PASSWORD=fictional-demo\nAuthorization: Bearer fake-token-123\nAuthorization: Basic ZmFrZTpmYWtl").redacted,"PASSWORD="+marker("credential_assignment")+"\nAuthorization: Bearer "+marker("bearer_token")+"\nAuthorization: Basic "+marker("bearer_token")));
test("URL credentials are covered even with overlap email",()=>{
  const got=inspect("https://dev:fakepass@example.test/path");assert.equal(got.report.findings,1);assert.ok(!got.redacted.includes("fakepass"));assert.ok(got.redacted.includes("https://"));assert.ok(got.redacted.endsWith("/path"));
});
test("overlap assignment containing token counts as one",()=>{
  const got=inspect("access_token=ghp_"+"Z".repeat(36));assert.equal(got.redacted,"access_token="+marker("credential_assignment"));assert.equal(got.report.findings,1);
});
test("invalid IPv4 and card-like non-Luhn not matched",()=>assert.equal(inspect("999.1.2.3; 01.12.13.14; 4111 1111 1111 1112; 12345").report.findings,0));
test("ordinary prose is preserved",()=>{const s="HTTP 503, order #4268. I need a password reset. Version 1.2.3.";assert.equal(inspect(s).redacted,s);});
test("phone detection opt in only",()=>{
  const input="Call +44 7700 900123";
  assert.equal(inspect(input).redacted,input);
  assert.equal(inspect(input,{detectPhone:true}).redacted,"Call "+marker("phone"));
});
test("multiple identical findings are replaced independently",()=>assert.equal(inspect("user@example.test user@example.test").report.findings,2));
test("second pass does not re-redact markers",()=>{
  const one=inspect("secret=fiction; person@example.test; Bearer fake-token-abc").redacted;
  const two=inspect(one);assert.equal(two.redacted,one);assert.equal(two.report.findings,0);
});
test("no raw input, positions, lengths or previews in report",()=>{
  const secret="fictional-sample-8675309";const got=inspect("token="+secret);
  assert.deepEqual(Object.keys(got.report),["schemaVersion","findings","counts","options"]);
  assert.ok(!JSON.stringify(got.report).includes(secret));
});
test("size limit uses UTF-8 bytes",()=>{assert.throws(()=>inspect("é".repeat(MAX_BYTES/2+1)),RangeError);assert.throws(()=>inspect("\0"),TypeError);assert.throws(()=>inspect(123),TypeError);});
test("2 MiB ordinary input completes unchanged",()=>{const s="a".repeat(MAX_BYTES);assert.equal(inspect(s).redacted,s);});
test("HTML is text, not processed as markup",()=>assert.equal(inspect("<img src=x onerror=alert(1)>").redacted,"<img src=x onerror=alert(1)>"));
test("long punctuation-mixed plain text remains unchanged",()=>{const s="a-".repeat(200000);assert.equal(inspect(s).redacted,s);});
