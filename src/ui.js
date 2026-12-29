"use strict";
(() => {
  const api = window.RedactBridge;
  const $ = id => document.getElementById(id);
  const sample = [
    "Fictional support ticket #42",
    "owner=case-worker@example.test",
    "password=\"NOT-A-REAL-PASSWORD-123\"",
    "Authorization: Bearer demo-only-bearer-token",
    "source_ip=192.0.2.12",
    "card-like test value: 4111 1111 1111 1111",
    "Service returned HTTP 503. Queue length: 19."
  ].join("\n");
  let report = null, generation = 0;
  const updateStatus=(s,success=false)=>{$("status").textContent=s;$("status").classList.toggle("success",success)};
  const renderCounts=()=>{
    $("categories").replaceChildren();
    for(const [key,label] of Object.entries(api.LABELS)){
      const row=document.createElement("div"), name=document.createElement("span"), count=document.createElement("strong");
      row.className="category"; name.textContent=label; count.textContent=report?report.counts[key]:"—";
      row.append(name,count); $("categories").append(row);
    }
    $("total").textContent=report?String(report.findings)+" replacements":"—";
  };
  const invalidate=(message="Input changed. Run preflight before sharing.")=>{
    generation++;
    report=null; $("result").value="";
    for(const id of ["copy","download","report"]) $(id).disabled=true;
    $("size").textContent=new TextEncoder().encode($("source").value).byteLength.toLocaleString()+" bytes / 2 MiB";
    updateStatus(message);renderCounts();
  };
  const run=()=>{
    invalidate();
    try {
      if(!$("source").value){updateStatus("Enter text or open a local file first.");return;}
      const checked=api.inspect($("source").value,{detectPhone:$("phones").checked});
      $("result").value=checked.redacted; report=checked.report;
      for(const id of ["copy","download","report"]) $(id).disabled=false;
      updateStatus(report.findings?report.findings+" replacement(s). Review remaining text before sharing.":"No patterns matched. This does not mean the text is safe.",true);
      renderCounts();
    } catch (_) {updateStatus("Input must be UTF-8 text without NUL and no larger than 2 MiB.");}
  };
  $("source").addEventListener("input",()=>invalidate());
  $("phones").addEventListener("change",()=>invalidate());
  $("example").addEventListener("click",()=>{$("source").value=sample;invalidate("Fictional example loaded.");});
  $("clear").addEventListener("click",()=>{$("source").value="";$("file").value="";invalidate("Cleared.");$("source").focus();});
  $("redact").addEventListener("click",run);
  $("file").addEventListener("change",async()=>{
    const file=$("file").files[0];
    $("file").value="";
    if(!file)return;
    invalidate("Reading local file...");
    const pending=generation;
    try{
      if(file.size>api.MAX_BYTES)throw new Error();
      const text=new TextDecoder("utf-8",{fatal:true}).decode(await file.arrayBuffer());
      if(text.includes("\0"))throw new Error();
      if(generation!==pending)return;
      $("source").value=text;invalidate("Local file loaded. Run preflight.");
    }catch(_){if(generation===pending)updateStatus("Could not read UTF-8 text within the 2 MiB limit.");}
  });
  $("copy").addEventListener("click",async()=>{
    if(!report)return;
    try{await navigator.clipboard.writeText($("result").value);updateStatus("Redacted text copied. Clipboard is managed by your system.",true);}
    catch(_){$("result").focus();$("result").select();updateStatus("Clipboard unavailable. Select Copy manually from the result.");}
  });
  function download(data,type,filename){
    if(!report)return;
    const url=URL.createObjectURL(new Blob([data],{type}));
    const a=document.createElement("a");a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  $("download").addEventListener("click",()=>download($("result").value,"text/plain;charset=utf-8","redacted.txt"));
  $("report").addEventListener("click",()=>download(JSON.stringify(report,null,2)+"\n","application/json","redaction-counts.json"));
  renderCounts();
})();
