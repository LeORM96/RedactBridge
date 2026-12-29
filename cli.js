#!/usr/bin/env node
"use strict";
const fs = require("node:fs");
const {inspect, MAX_BYTES} = require("./src/core");
const usage = `Usage: node cli.js <scan|redact> [FILE|-] [--phones] [--report]
  scan       Counts-only JSON on stdout; exit 3 when findings are present.
  redact     Redacted text on stdout; optional counts-only JSON on stderr.
  FILE       Read UTF-8 text file, or '-' / omit to read stdin.
  --phones   Enable additional international phone-like redaction.
  --report   Only for redact; emit JSON counts to stderr.
Exit codes: 0 success, 2 invalid input/usage, 3 findings (scan only).
Always manually review redacted output before sharing.`;
function fail(message) { process.stderr.write(message+"\n"); process.exitCode=2; }
(async function main(){
  const raw=process.argv.slice(2);
  if(raw.length===1 && ["--help","-h"].includes(raw[0])) {console.log(usage);return;}
  const [command,...args]=raw;
  if(!["scan","redact"].includes(command)) {fail(usage);return;}
  let path=null, phones=false, report=false;
  for(const arg of args) {
    if(arg==="--phones"&&!phones) phones=true;
    else if(arg==="--report"&&!report&&command==="redact") report=true;
    else if((arg==="-"||!arg.startsWith("-"))&&path===null) path=arg;
    else {fail("Invalid or duplicate argument. See --help.");return;}
  }
  try {
    if(path && path!=="-" && !fs.statSync(path).isFile()) {fail("Input must be a regular file or stdin.");return;}
    const stream=path&&path!=="-"?fs.createReadStream(path):process.stdin;
    const chunks=[]; let length=0;
    for await(const chunk of stream){
      length+=chunk.length;
      if(length>MAX_BYTES){stream.destroy();fail("Input exceeds the 2 MiB limit.");return;}
      chunks.push(chunk);
    }
    const text=new TextDecoder("utf-8",{fatal:true}).decode(Buffer.concat(chunks));
    const result=inspect(text,{detectPhone:phones});
    if(command==="scan"){
      process.stdout.write(JSON.stringify(result.report,null,2)+"\n");
      process.exitCode=result.report.findings?3:0;
    }else{
      process.stdout.write(result.redacted);
      if(report) process.stderr.write(JSON.stringify(result.report,null,2)+"\n");
    }
  } catch (_) {
    // Error messages from filesystem/decoders can include filenames or text.
    fail("Unable to read valid UTF-8 text input.");
  }
})();
