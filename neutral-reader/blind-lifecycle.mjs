import {sha256} from '../scripts/collection-storage.mjs';
import {NAMES, verifyPhotos} from './blind-package.mjs';
import {verifyCompatiblePackage as verifyPackage} from './compatible-package.mjs';
const FLAGS=Object.freeze({identity:null,valuation_allowed:false,passport_issuance_allowed:false,decision:'BLOCKED'});
const json=v=>Buffer.from(JSON.stringify(v));
const need=(v,code)=>{if(!v)throw Error(code);};
const esc=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
export function journal(store) {
  let sequence=0,previous=null;
  return (stage,data={})=>{
    const bytes=json({schema:'blind-attempt-event/1',sequence,previous_sha256:previous,stage,time:new Date().toISOString(),data,...FLAGS});
    store.write('events/'+String(sequence).padStart(3,'0')+'.json',bytes);
    previous=sha256(bytes);sequence++;return previous;
  };
}
export function inspectJournal(store) {
  const names=store.eventNames().sort();let previous=null,last;
  for(const [i,name]of names.entries()) {
    need(name===String(i).padStart(3,'0')+'.json','journal_sequence');
    const bytes=store.read('events/'+name),v=JSON.parse(bytes);
    need(v.schema==='blind-attempt-event/1'&&v.sequence===i&&v.previous_sha256===previous,'journal_integrity');
    previous=sha256(bytes);last=v;
  }
  if(!store.exists('terminal.json'))return {status:'INCOMPLETE_NO_RETRY',last_stage:last?.stage??'RESERVED',events:names.length,...FLAGS};
  const terminal=JSON.parse(store.read('terminal.json'));
  need(terminal.last_event_sha256===previous && ['COMPLETED_BLOCKED','FAILED_BLOCKED'].includes(terminal.status),'terminal_integrity');
  if(terminal.batch_sha256)need(sha256(store.read('results/batch.json'))===terminal.batch_sha256,'stored_batch_integrity');
  return {...terminal,events:names.length,...FLAGS};
}
// Testable orchestration. Production supplies private NTFS storage, the actual
// reader and bounded decoder; its public facade exposes no injected reader.
export async function runLifecycle({store,readSource,approval,fingerprint,infer}) {
  const event=journal(store);let verified,copyBuffers,post=false;
  event('STARTED');
  const postCheck=async()=>{
    const source=await verifyPackage(readSource(),approval.source_zip,fingerprint,approval.compatibility);
    need(sha256(store.read('source.zip'))===approval.source_zip.sha256,'stored_zip_integrity');
    need(sha256(store.read('manifest.json'))===approval.source_zip.manifest_sha256,'stored_manifest_integrity');
    if(approval.compatibility)need(sha256(store.read('approved-pixel-receipt.json'))===sha256(json(approval.compatibility)),'stored_pixel_receipt_integrity');
    await verifyPhotos(NAMES.map(n=>store.read('input/'+n)),verified.manifest,fingerprint);
    need(JSON.stringify(source.manifest)===JSON.stringify(verified.manifest),'post_manifest_integrity');
    post=true;event('POST_INTEGRITY_OK');
  };
  try {
    verified=await verifyPackage(readSource(),approval.source_zip,fingerprint,approval.compatibility);
    event('SOURCE_ZIP_AND_PIXELS_VERIFIED');
    const sourceBytes=readSource();
    need(sha256(sourceBytes)===approval.source_zip.sha256 && sourceBytes.length===approval.source_zip.bytes,'source_changed_before_copy');
    store.write('source.zip',sourceBytes);store.write('manifest.json',verified.raw_manifest);
    if(approval.compatibility)store.write('approved-pixel-receipt.json',json(approval.compatibility));
    for(let i=0;i<3;i++)store.write('input/'+NAMES[i],verified.photos[i]);
    need(sha256(store.read('source.zip'))===approval.source_zip.sha256 && sha256(store.read('manifest.json'))===approval.source_zip.manifest_sha256,'stored_source_integrity');
    copyBuffers=NAMES.map(n=>store.read('input/'+n));
    await verifyPhotos(copyBuffers,verified.manifest,fingerprint);
    event('THREE_DISK_COPIES_VERIFIED');event('INFERENCE_STARTED',{maximum_jobs:3,retry:false});
    let result;
    try {result=await infer(copyBuffers);} finally {await postCheck();}
    need(result?.results?.length===3 && result.identity===null && result.valuation_allowed===false && result.passport_issuance_allowed===false && result.decision==='BLOCKED','batch_result_integrity');
    for(const [i,item]of result.results.entries()) {
      const r=item.ok?item.result:item;
      need(r&&r.identity===null&&r.valuation_allowed===false&&r.passport_issuance_allowed===false&&r.decision==='BLOCKED'&&(!item.ok||r.original_sha256===verified.manifest.files[i].sha256),'photo_result_integrity');
      store.write('results/photo_'+(i+1)+'.json',json(item));
    }
    const batch=json(result);store.write('results/batch.json',batch);
    const integrity={source_zip:true,manifest:true,source_bytes:true,source_pixels:true,copies_before:true,copies_after:post};
    writeReports(store,result,approval,integrity);
    const head=event('COMPLETED_BLOCKED',{post_integrity:true});
    store.write('terminal.json',json({status:'COMPLETED_BLOCKED',last_event_sha256:head,batch_sha256:sha256(batch),integrity,...FLAGS}));
    return result;
  } catch(e) {
    // Power loss cannot write a terminal event. The existing durable reservation
    // and journal remain INCOMPLETE_NO_RETRY on subsequent inspection.
    const code=/^[a-z_]{1,80}$/.test(e?.message)?e.message:'diagnostic_failed';
    const head=event('FAILED_BLOCKED',{error:code,post_integrity:post});
    store.write('terminal.json',json({status:'FAILED_BLOCKED',last_event_sha256:head,error:code,post_integrity:post,...FLAGS}));
    throw Error(code);
  }
}
export function technicalReport(result,approval,integrity) {
  // Allowlist: no source/case IDs, image fingerprints, paths, OCR literals,
  // boxes, pixels, private errors, EXIF or image data may escape.
  const count=v=>Array.isArray(v)?Math.min(v.length,1024):0;
  return {schema:'blind-safe-technical/1',engine_commit:/^[a-f0-9]{40}$/.test(approval.engine_commit)?approval.engine_commit:null,controller_sha256:/^[a-f0-9]{64}$/.test(approval.controller_sha256)?approval.controller_sha256:null,photos:[0,1,2].map(i=>({number:i+1,processed:result.results[i]?.ok===true,unverified_observations:count(result.results[i]?.result?.observations),...FLAGS})),integrity:Object.fromEntries(['source_zip','manifest','source_bytes','source_pixels','copies_before','copies_after'].map(k=>[k,integrity[k]===true])),automatic_retry:false,real_accuracy:'UNMEASURED',...FLAGS};
}
function writeReports(store,result,approval,integrity) {
  const report=json(technicalReport(result,approval,integrity));store.write('export/technical-report.json',report);
  const text=Buffer.from('NUMIS VIA – technický diagnostický export\nIdentita, oceňovanie a pas: BLOCKED. Strojové návrhy sú neoverené.\nExport neobsahuje fotografie, výrezy, OCR text, súkromné cesty ani obrazové odtlačky.\nNejde o meranie presnosti. Podrobnosti technických kontrol: technical-report.json.\n');
  store.write('export/SPRAVA.txt',text);
  store.write('export/checksums.json',json({files:[{path:'technical-report.json',bytes:report.length,sha256:sha256(report)},{path:'SPRAVA.txt',bytes:text.length,sha256:sha256(text)}]}));
  const css='body{font:20px/1.5 system-ui;max-width:1200px;margin:auto;padding:20px}img{max-width:100%;height:auto}pre{white-space:pre-wrap;overflow-wrap:anywhere}section{border-top:2px solid #bbb;padding:20px}';
  let html=`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src 'self' file:; style-src 'sha256-${Buffer.from(sha256(Buffer.from(css)),'hex').toString('base64')}'; connect-src 'none'"><title>NUMIS VIA – súkromná diagnostika</title><style>${css}</style><h1>Súkromné výsledky – BLOCKED</h1><p>Doslovné strojové návrhy sú NEOVERENÉ. Príslušnosť a oficiálne strany nie sú potvrdené. Toto HTML s obrázkami nezdieľať. Exportovať možno iba priečinok export.</p>`;
  for(let i=0;i<3;i++) {
    const r=result.results[i];
    html+=`<section><h2>Fotografia ${i+1}</h2><img src="input/${NAMES[i]}" alt="Súkromná kontrolná kópia ${i+1}"><pre>${esc(JSON.stringify({ok:r.ok,error:r.ok?null:r.error,observations:r.result?.observations??[],coverage:r.result?.coverage??null},null,2))}</pre></section>`;
  }
  store.write('index.html',Buffer.from(html));
}
