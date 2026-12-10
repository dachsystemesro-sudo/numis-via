import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import sharp from 'sharp';
import {legacyPackage} from '../neutral-reader/test-support/legacy-package.mjs';
import {syntheticPackage} from '../neutral-reader/test-support/blind-package.mjs';
import {uniqueJSON,parseLegacy,LEGACY} from '../neutral-reader/legacy-manifest.mjs';
import {inspectCompatibility,freezeReceipt,validateReceipt,verifyCompatiblePackage} from '../neutral-reader/compatible-package.mjs';
import {checkCompatibility} from '../neutral-reader/compatibility-check.mjs';
import {fingerprint} from '../neutral-reader/pixel-fingerprint.mjs';
import {runLifecycle,inspectJournal} from '../neutral-reader/blind-lifecycle.mjs';
import {executeApproved,inspectAttempt} from '../neutral-reader/blind-controller.mjs';
import {buildNative,createRoot,writeNew,sha256} from '../scripts/collection-storage.mjs';
const flags={identity:null,valuation_allowed:false,passport_issuance_allowed:false,decision:'BLOCKED'},commit='a'.repeat(40),checker='b'.repeat(64);
const receipt=(p,v)=>freezeReceipt({source:p.source_zip,source_schema:v.source_schema,manifest:v.manifest,engine_commit:commit,checker_sha256:checker});
function store(){const data=new Map();return {data,write:(n,b)=>{if(data.has(n))throw Error('exclusive_write_required');data.set(n,Buffer.from(b));},read:n=>{if(!data.has(n))throw Error('missing');return Buffer.from(data.get(n));},exists:n=>data.has(n),eventNames:()=>[...data.keys()].filter(n=>n.startsWith('events/')).map(n=>n.slice(7))};}
const batch=photos=>({results:photos.map(b=>({ok:true,result:{original_sha256:sha256(b),observations:[],...flags}})),...flags});
test('read-only API rejects absent or OCR/reservation approval before any source access',async()=>{
  for(const p of [null,{explicit_user_approval:true,purpose:'single_blind_diagnostic_batch'},{explicit_user_approval:true,purpose:'read_only_blind_compatibility',allow_ocr:true}])await assert.rejects(checkCompatibility(p,'C:\\DO-NOT-READ.zip'),/read_only_compatibility_approval_required/);
});
test('read-only facade imports no reader, lifecycle or reservation writer',()=>{const s=fs.readFileSync(new URL('../neutral-reader/compatibility-check.mjs',import.meta.url),'utf8');assert.doesNotMatch(s,/readBatch|executeApproved|blind-controller|blind-lifecycle|writeNew\(|createRoot\(|buildNative\(/);});
test('formatted legacy manifests derive real canonical pixel evidence without rewriting original bytes',async()=>{
  for(const opts of [{},{crlf:true,nameKey:'file',sizeKey:'bytes'},{nameKey:'name',sizeKey:null,permissions:true}]){const p=await legacyPackage(opts),before=sha256(p.bytes),v=await inspectCompatibility(p.bytes,p.source_zip,fingerprint);assert.deepEqual(v.manifest,p.expected);assert.equal(v.source_schema,LEGACY);assert.equal(sha256(p.bytes),before);assert.ok(v.raw_manifest.equals(p.raw));const pin=receipt(p,v);assert.deepEqual(validateReceipt(pin,p.source_zip,{commit,checker_sha256:checker}),p.expected);const r=await verifyCompatiblePackage(p.bytes,p.source_zip,fingerprint,pin);assert.ok(r.raw_manifest.equals(p.raw));}
});
test('modern canonical manifest retains the original strict validation path',async()=>{const p=await syntheticPackage(),v=await inspectCompatibility(p.bytes,p.source_zip,fingerprint);assert.deepEqual(v.manifest,p.manifest);assert.equal(v.source_schema,'numis-blind-input/1');});
test('single ZIP byte change or manifest pin mismatch prevents all pixel decoding',async()=>{
  const p=await legacyPackage(),changed=Buffer.from(p.bytes);changed[60]^=1;
  for(const [b,s]of [[changed,p.source_zip],[p.bytes,{...p.source_zip,manifest_sha256:'0'.repeat(64)}],[p.bytes,{...p.source_zip,manifest_bytes:p.raw.length+1}]]){let calls=0;await assert.rejects(inspectCompatibility(b,s,()=>{calls++;}));assert.equal(calls,0);}
});
test('a changed photo byte with recomputed ZIP CRC still fails the original manifest',async()=>{const p=await legacyPackage({changePhotos:a=>{a[2][40]^=1;}});let calls=0;await assert.rejects(inspectCompatibility(p.bytes,p.source_zip,()=>{calls++;}),/legacy_photo_bytes_integrity/);assert.equal(calls,0);});
test('all byte hashes are checked before the first decoder call',async()=>{const p=await legacyPackage({mutate:m=>m.files[2].sha256='0'.repeat(64)});let calls=0;await assert.rejects(inspectCompatibility(p.bytes,p.source_zip,()=>{calls++;}),/legacy_photo_bytes_integrity/);assert.equal(calls,0);});
test('legacy diagnostic cannot generate missing pixel pins or accept a stale/modified receipt',async()=>{
  const p=await legacyPackage(),v=await inspectCompatibility(p.bytes,p.source_zip,fingerprint),pin=receipt(p,v);
  for(const bad of [undefined,{...pin,sha256:'0'.repeat(64)},JSON.parse(JSON.stringify(pin))]){if(bad&&bad.sha256===pin.sha256)delete bad.receipt.files[0].pixel_sha256;let calls=0;await assert.rejects(verifyCompatiblePackage(p.bytes,p.source_zip,()=>{calls++;},bad),/compatibility_receipt/);assert.equal(calls,0);}
  assert.throws(()=>validateReceipt(pin,p.source_zip,{commit:'c'.repeat(40)}),/compatibility_commit_mismatch/);assert.throws(()=>validateReceipt(pin,p.source_zip,{checker_sha256:'d'.repeat(64)}),/compatibility_checker_mismatch/);
});
test('even a self-consistent forged pixel receipt is compared to actual decoded pixels',async()=>{
  const p=await legacyPackage(),v=await inspectCompatibility(p.bytes,p.source_zip,fingerprint),pin=receipt(p,v);pin.receipt.files[0].pixel_sha256='0'.repeat(64);pin.sha256=sha256(Buffer.from(JSON.stringify(pin.receipt)));await assert.rejects(verifyCompatiblePackage(p.bytes,p.source_zip,fingerprint,pin),/photo_pixels_integrity/);
});
test('changed decoded pixels cannot reuse prior source or pixel evidence',async()=>{
  const p=await legacyPackage(),v=await inspectCompatibility(p.bytes,p.source_zip,fingerprint),pin=receipt(p,v),changed=await sharp(p.photos[0]).negate().webp({lossless:true}).toBuffer();assert.notEqual((await fingerprint(changed)).pixel_sha256,p.expected.files[0].pixel_sha256);
  const q=await legacyPackage({changePhotos:a=>a[0]=changed,mutate:m=>{m.files[0].sha256=sha256(changed);m.files[0].size_bytes=changed.length;}});
  await assert.rejects(verifyCompatiblePackage(q.bytes,p.source_zip,fingerprint,pin),/zip_integrity/);await assert.rejects(verifyCompatiblePackage(q.bytes,q.source_zip,fingerprint,pin),/compatibility_receipt_binding/);
});
test('damaged ZIP structure remains blocked even when a new synthetic container hash is supplied',async()=>{
  const p=await legacyPackage();for(const kind of ['end','directory','encryption','symlink']){const b=Buffer.from(p.bytes),directory=b.readUInt32LE(b.length-6);if(kind==='end')b[b.length-22]^=1;if(kind==='directory')b.writeUInt32LE(0xffffffff,b.length-6);if(kind==='encryption')b.writeUInt16LE(1,directory+8);if(kind==='symlink')b.writeUInt32LE((0xa000<<16)>>>0,directory+38);let calls=0;await assert.rejects(inspectCompatibility(b,{...p.source_zip,sha256:sha256(b)},()=>{calls++;}));assert.equal(calls,0);}
});
for(const [id,mutate]of Object.entries({duplicate:m=>m.files[1]=m.files[0],traversal:m=>m.files[0].filename='../foto_01.webp',alias:m=>m.files[0].file=m.files[0].filename,extra:m=>m.files[0].expected_text='not permitted',count:m=>m.files.pop(),nested_metadata:m=>m.details={untrusted:'object'},bad_schema:m=>m.schema='unknown'}))test('strict legacy interpretation rejects '+id,async()=>{const p=await legacyPackage({mutate});await assert.rejects(inspectCompatibility(p.bytes,p.source_zip,fingerprint));});
test('duplicate keys, deep JSON, malformed UTF8 and trailing JSON are refused',async()=>{const p=await legacyPackage();for(const b of [Buffer.from(p.raw.toString().replace('"schema":','"schema":"wrong","schema":')),Buffer.from('['.repeat(10)+'0'+']'.repeat(10)),Buffer.from([0xff]),Buffer.concat([p.raw,Buffer.from('{}')])])assert.throws(()=>uniqueJSON(b));});
test('opaque metadata cannot enter pixel inputs, sidecar or diagnostic evidence',async()=>{const p=await legacyPackage({mutate:m=>m.description='PRIVATE_UNTRUSTED_METADATA'}),seen=[];const v=await inspectCompatibility(p.bytes,p.source_zip,async b=>{seen.push(sha256(b));return fingerprint(b);});assert.deepEqual(seen,p.expected.files.map(f=>f.sha256));assert.doesNotMatch(JSON.stringify(receipt(p,v)),/PRIVATE_UNTRUSTED_METADATA|description/);});
test('legacy lifecycle uses frozen evidence before and after the single batch',async()=>{
  const p=await legacyPackage(),v=await inspectCompatibility(p.bytes,p.source_zip,fingerprint),compatibility=receipt(p,v),s=store();let calls=0;
  await runLifecycle({store:s,readSource:()=>p.bytes,approval:{source_zip:p.source_zip,compatibility},fingerprint,infer:photos=>{calls++;return batch(photos);}});assert.equal(calls,1);assert.equal(inspectJournal(s).status,'COMPLETED_BLOCKED');assert.ok(s.read('source.zip').equals(p.bytes));assert.ok(s.read('manifest.json').equals(p.raw));assert.equal(JSON.parse(s.read('approved-pixel-receipt.json')).sha256,compatibility.sha256);
});
test('post-inference damage to the frozen receipt prevents completion and retry',async()=>{const p=await legacyPackage(),v=await inspectCompatibility(p.bytes,p.source_zip,fingerprint),s=store();let calls=0;await assert.rejects(runLifecycle({store:s,readSource:()=>p.bytes,approval:{source_zip:p.source_zip,compatibility:receipt(p,v)},fingerprint,infer:b=>{calls++;s.data.set('approved-pixel-receipt.json',Buffer.from('{}'));return batch(b);}}),/stored_pixel_receipt_integrity/);assert.equal(calls,1);assert.equal(inspectJournal(s).status,'FAILED_BLOCKED');});
const integration=process.env.NUMIS_CONTROLLER_INTEGRATION==='1'&&process.platform==='win32';
test('actual read-only Windows facade writes nothing and consumes no attempt; later SYNTHETIC-only batch uses its exact receipt',{skip:!integration,timeout:120000},async()=>{
  const p=await legacyPackage({permissions:true}),root=createRoot(path.join(process.env.LOCALAPPDATA,'NUMIS-VIA-LegacySynthetic-'+randomUUID()));writeNew(root,'input.zip',p.bytes);
  const engine=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),checkerHash=sha256(fs.readFileSync(new URL('../neutral-reader/compatibility-check.mjs',import.meta.url))),exe=buildNative(),nativeChecker={path:exe,...JSON.parse(fs.readFileSync(exe+'.json'))};
  const permission={explicit_user_approval:true,purpose:'read_only_blind_compatibility',allow_ocr:false,allow_reservation:false,allow_pixel_decode:true,engine_commit:engine,checker_sha256:checkerHash,source_zip:p.source_zip};
  const saved={writeFileSync:fs.writeFileSync,mkdirSync:fs.mkdirSync,copyFileSync:fs.copyFileSync,openSync:fs.openSync};let pin;
  try {fs.writeFileSync=fs.mkdirSync=fs.copyFileSync=()=>{throw Error('readonly_write_forbidden');};fs.openSync=(file,flags,...rest)=>{if(flags!=='r'&&flags!==0)throw Error('readonly_open_forbidden');return saved.openSync(file,flags,...rest);};pin=await checkCompatibility(permission,path.join(root,'input.zip'),nativeChecker);}finally{Object.assign(fs,saved);}
  assert.equal(pin.receipt.ocr_executed,false);assert.equal(pin.receipt.reservation_created,false);assert.equal(sha256(fs.readFileSync(path.join(root,'input.zip'))),p.source_zip.sha256);assert.deepEqual(fs.readdirSync(root),['input.zip']);
  // Persist only NEW synthetic evidence after the read-only function returned.
  writeNew(root,'compatibility-receipt.json',Buffer.from(JSON.stringify(pin)));
  const approval={explicit_user_approval:true,purpose:'single_blind_diagnostic_batch',id:'APPROVAL-'+randomUUID(),engine_commit:engine,controller_sha256:sha256(fs.readFileSync(new URL('../neutral-reader/blind-controller.mjs',import.meta.url))),source_zip:p.source_zip,compatibility:pin};
  const run=await executeApproved(approval,path.join(root,'input.zip'));assert.equal(inspectAttempt(approval.id).status,'COMPLETED_BLOCKED');assert.equal(run.result.results.length,3);await assert.rejects(executeApproved(approval,path.join(root,'input.zip')),/exclusive_write_required/);
  fs.writeFileSync('.local-runtime/legacy-synthetic-pointer.json',JSON.stringify({synthetic_only:true,commit:engine,fixture_root:root,output:run.output}));
});
