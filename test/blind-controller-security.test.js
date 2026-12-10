import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {spawn,execFileSync} from 'node:child_process';
import {syntheticPackage} from '../neutral-reader/test-support/blind-package.mjs';
import {crc32,unpack,verifyPackage,parseManifest} from '../neutral-reader/blind-package.mjs';
import {fingerprint} from '../neutral-reader/pixel-fingerprint.mjs';
import {runLifecycle,journal,inspectJournal,technicalReport} from '../neutral-reader/blind-lifecycle.mjs';
import {executeApproved,inspectAttempt} from '../neutral-reader/blind-controller.mjs';
import {createRoot,mkdirNew,writeNew,sha256} from '../scripts/collection-storage.mjs';
const flags={identity:null,valuation_allowed:false,passport_issuance_allowed:false,decision:'BLOCKED'};
function memoryStore({corruptCopy=false,failWrite=false}={}) {
  const data=new Map();return {data,write:(n,b)=>{if(failWrite&&n==='source.zip')throw Error('disk_write_failed');assert.equal(data.has(n),false);data.set(n,Buffer.from(b));},read:n=>{const b=data.get(n);if(!b)throw Error('missing_file');return corruptCopy&&n==='input/foto_02.webp'?Buffer.from('bad'):Buffer.from(b);},exists:n=>data.has(n),eventNames:()=>[...data.keys()].filter(n=>n.startsWith('events/')).map(n=>n.slice(7))};
}
const fakeBatch=photos=>({results:photos.map(b=>({ok:true,result:{original_sha256:sha256(b),observations:[{literal:'PRIVATE </pre><script>leak</script>',box:{x:1,y:2,width:3,height:4}}],...flags}})),...flags});
test('CRC has an independent standard known-answer vector',()=>assert.equal(crc32(Buffer.from('123456789')),0xcbf43926));
test('stored and deflated packages verify source, manifest, oriented pixels and exact photo names',async()=>{
  for(const deflate of [false,true]){const p=await syntheticPackage({deflate}),r=await verifyPackage(p.bytes,p.source_zip,fingerprint);assert.deepEqual(r.manifest,p.manifest);assert.equal(r.photos.length,3);assert.equal(p.manifest.files[2].width,80);}
});
for(const [id,mutate]of Object.entries({byte_hash:m=>m.files[0].sha256='0'.repeat(64),pixel_hash:m=>m.files[0].pixel_sha256='0'.repeat(64),size:m=>m.files[0].bytes++,dimensions:m=>m.files[0].width++,name:m=>m.files[0].file='../private.webp',label:m=>m.identity='forbidden',pixel_contract:m=>m.canonical_pixels='unknown',count:m=>m.files.pop()}))test('pre-inference refusal: '+id,async()=>{
  const p=await syntheticPackage({mutate}),s=memoryStore();let calls=0;
  await assert.rejects(runLifecycle({store:s,readSource:()=>p.bytes,approval:{source_zip:p.source_zip},fingerprint,infer:()=>{calls++;return fakeBatch(p.photos);}}));assert.equal(calls,0);assert.equal(inspectJournal(s).status,'FAILED_BLOCKED');
});
test('ZIP or manifest pin mismatch stops before any decoder or inference call',async()=>{
  const p=await syntheticPackage();for(const key of ['sha256','manifest_sha256','bytes','manifest_bytes']){let calls=0;await assert.rejects(verifyPackage(p.bytes,{...p.source_zip,[key]:key.endsWith('bytes')?p.source_zip[key]+1:'0'.repeat(64)},()=>{calls++;throw Error('forbidden');}));assert.equal(calls,0);}
});
for(const [id,change]of Object.entries({duplicate:e=>e[1][0]=e[0][0],traversal:e=>e[0][0]='../foto_01.webp',extra:e=>e.push(['other',Buffer.from('x')]),missing:e=>e.pop()}))test('strict ZIP refuses '+id,async()=>{const p=await syntheticPackage({entries:change});assert.throws(()=>unpack(p.bytes));});
test('ZIP rejects CRC faults, truncation, encryption, oversized declarations and trailing data',async()=>{
  const p=await syntheticPackage(),bad=[];let b=Buffer.from(p.bytes);b[50]^=1;bad.push(b,p.bytes.subarray(0,-1),Buffer.concat([p.bytes,Buffer.from('x')]));
  b=Buffer.from(p.bytes);b.writeUInt16LE(1,6);bad.push(b);b=Buffer.from(p.bytes);b.writeUInt32LE(0xffffffff,22);bad.push(b);
  for(const bytes of bad)assert.throws(()=>unpack(bytes));
});
test('ambiguous duplicate-key and pretty manifests are rejected rather than reinterpreted',async()=>{const p=await syntheticPackage();assert.throws(()=>parseManifest(Buffer.from(JSON.stringify(p.manifest,null,2))));assert.throws(()=>parseManifest(Buffer.from(JSON.stringify(p.manifest).replace('"schema":','"schema":"wrong","schema":'))));});
test('disk-copy readback fails before inference, without retry',async()=>{const p=await syntheticPackage(),store=memoryStore({corruptCopy:true});let calls=0;await assert.rejects(runLifecycle({store,readSource:()=>p.bytes,approval:{source_zip:p.source_zip},fingerprint,infer:()=>{calls++;}}),/photo_bytes_integrity/);assert.equal(calls,0);assert.equal(inspectJournal(store).status,'FAILED_BLOCKED');});
test('copy write failure is recorded and never reaches inference',async()=>{const p=await syntheticPackage(),store=memoryStore({failWrite:true});let calls=0;await assert.rejects(runLifecycle({store,readSource:()=>p.bytes,approval:{source_zip:p.source_zip},fingerprint,infer:()=>{calls++;}}),/disk_write_failed/);assert.equal(calls,0);assert.equal(inspectJournal(store).status,'FAILED_BLOCKED');});
test('successful lifecycle verifies post-state and exports only allowlisted technical fields',async()=>{
  const p=await syntheticPackage(),store=memoryStore(),approval={source_zip:p.source_zip,engine_commit:'a'.repeat(40),controller_sha256:'b'.repeat(64)};let calls=0;
  await runLifecycle({store,readSource:()=>p.bytes,approval,fingerprint,infer:b=>{calls++;return fakeBatch(b);}});
  assert.equal(calls,1);const state=inspectJournal(store);assert.equal(state.status,'COMPLETED_BLOCKED');assert.ok(Object.values(state.integrity).every(Boolean));
  const exported=store.read('export/technical-report.json').toString();assert.doesNotMatch(exported,/PRIVATE|script|foto_|pixel_sha|image_base64|literal|box|C:|source_zip.*sha256/);assert.equal(JSON.parse(exported).photos.length,3);
  const html=store.read('index.html').toString();assert.match(html,/&lt;script&gt;/);assert.doesNotMatch(html,/<script>/);assert.equal([...html.matchAll(/src="input\/foto_0[123]\.webp"/g)].length,3);assert.match(html,/connect-src 'none'/);
  const sums=JSON.parse(store.read('export/checksums.json'));for(const f of sums.files)assert.equal(sha256(store.read('export/'+f.path)),f.sha256);
});
test('source or copy changes after inference block completion, without a second inference',async()=>{
  for(const kind of ['source','copy']){const p=await syntheticPackage(),store=memoryStore();let changed=false,calls=0;
    await assert.rejects(runLifecycle({store,readSource:()=>changed&&kind==='source'?Buffer.from('changed'):p.bytes,approval:{source_zip:p.source_zip},fingerprint,infer:b=>{calls++;changed=true;if(kind==='copy')store.data.set('input/foto_01.webp',Buffer.from('changed'));return fakeBatch(b);}}));assert.equal(calls,1);assert.equal(inspectJournal(store).status,'FAILED_BLOCKED');assert.equal(store.exists('index.html'),false);
  }
});
test('processing fault still runs post-integrity and records failure',async()=>{const p=await syntheticPackage(),store=memoryStore();await assert.rejects(runLifecycle({store,readSource:()=>p.bytes,approval:{source_zip:p.source_zip},fingerprint,infer:()=>{throw Error('inference_interrupted');}}),/inference_interrupted/);assert.equal(inspectJournal(store).post_integrity,true);});
test('attempted identity unlock and incorrect source binding cannot complete',async()=>{
  for(const kind of ['unlock','binding']){const p=await syntheticPackage(),store=memoryStore();await assert.rejects(runLifecycle({store,readSource:()=>p.bytes,approval:{source_zip:p.source_zip},fingerprint,infer:b=>{const r=fakeBatch(b);if(kind==='unlock')r.identity={fake:true};else r.results[0].result.original_sha256='0'.repeat(64);return r;}}),/result_integrity/);assert.equal(inspectJournal(store).status,'FAILED_BLOCKED');}
});
test('unfinished and tampered journals never imply completion or allow replay',()=>{const s=memoryStore(),event=journal(s);event('STARTED');event('INFERENCE_STARTED');assert.equal(inspectJournal(s).status,'INCOMPLETE_NO_RETRY');const b=JSON.parse(s.data.get('events/001.json'));b.previous_sha256='0'.repeat(64);s.data.set('events/001.json',Buffer.from(JSON.stringify(b)));assert.throws(()=>inspectJournal(s),/journal_integrity/);});
test('technical export ignores hostile extra fields',()=>{const r=fakeBatch([Buffer.from('a'),Buffer.from('b'),Buffer.from('c')]);r.secret='personal@example.test';r.results[0].result.private_path='C:\\private';const safe=JSON.stringify(technicalReport(r,{engine_commit:'C:\\secret',controller_sha256:'personal@example.test'},{}));assert.doesNotMatch(safe,/personal@|private|secret/);});
const integration=process.env.NUMIS_CONTROLLER_INTEGRATION==='1'&&process.platform==='win32';
test('abrupt child termination preserves actual disk journal with no terminal result',{timeout:30000},async()=>{
  const p=await syntheticPackage(),root=path.resolve('.local-runtime','controller-crash-'+randomUUID());fs.mkdirSync(root,{recursive:true});fs.writeFileSync(path.join(root,'synthetic.zip'),p.bytes,{flag:'wx',flush:true});fs.writeFileSync(path.join(root,'test-approval.json'),JSON.stringify({source_zip:p.source_zip}),{flag:'wx',flush:true});
  const child=spawn(process.execPath,[fileURLToPath(new URL('../neutral-reader/test-support/controller-crash-child.mjs',import.meta.url)),root],{windowsHide:true,stdio:['ignore','ignore','pipe','ipc']});
  await new Promise((resolve,reject)=>{let ready=false;const timer=setTimeout(()=>{child.kill();reject(Error('crash_fixture_timeout'));},15000);child.on('message',m=>{if(m==='synthetic_inference_started'){ready=true;child.kill();}});child.on('error',reject);child.on('exit',()=>{clearTimeout(timer);ready?resolve():reject(Error('crash_before_checkpoint'));});});
  const store={read:n=>fs.readFileSync(path.join(root,n)),exists:n=>fs.existsSync(path.join(root,n)),eventNames:()=>fs.readdirSync(path.join(root,'events'))};const state=inspectJournal(store);assert.equal(state.status,'INCOMPLETE_NO_RETRY');assert.equal(state.last_stage,'INFERENCE_STARTED');assert.equal(sha256(fs.readFileSync(path.join(root,'synthetic.zip'))),p.source_zip.sha256);
});
test('production facade: NEW synthetic ZIP, actual reader, readback, viewer, immutable reservation and no repeat',{skip:!integration,timeout:120000},async()=>{
  const p=await syntheticPackage(),root=createRoot(path.join(process.env.LOCALAPPDATA,'NUMIS-VIA-ControllerSynthetic-'+randomUUID()));writeNew(root,'input.zip',p.bytes);
  const approval={id:'APPROVAL-'+randomUUID(),purpose:'single_blind_diagnostic_batch',explicit_user_approval:true,engine_commit:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),controller_sha256:sha256(fs.readFileSync(new URL('../neutral-reader/blind-controller.mjs',import.meta.url))),source_zip:p.source_zip};
  const result=await executeApproved(approval,path.join(root,'input.zip'));assert.equal(result.result.results.length,3);assert.equal(inspectAttempt(approval.id).status,'COMPLETED_BLOCKED');assert.equal(sha256(fs.readFileSync(path.join(root,'input.zip'))),p.source_zip.sha256);assert.ok(fs.existsSync(result.viewer));assert.ok(fs.existsSync(path.join(result.technical_export,'technical-report.json')));await assert.rejects(executeApproved(approval,path.join(root,'input.zip')),/exclusive_write_required/);
  const failedApproval={...approval,id:'APPROVAL-'+randomUUID()};await assert.rejects(executeApproved(failedApproval,path.join(root,'not-a-zip.txt')),/approved_c_source_zip_required/);assert.equal(inspectAttempt(failedApproval.id).status,'FAILED_BLOCKED');await assert.rejects(executeApproved(failedApproval,path.join(root,'input.zip')),/exclusive_write_required/);
  fs.mkdirSync('.local-runtime',{recursive:true});fs.writeFileSync('.local-runtime/controller-synthetic-pointer.json',JSON.stringify({synthetic_only:true,commit:approval.engine_commit,fixture_root:root,output:result.output}));
});
