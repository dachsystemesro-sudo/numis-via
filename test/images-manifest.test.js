import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {imagesPackage} from '../neutral-reader/test-support/images-package.mjs';
import {legacyPackage} from '../neutral-reader/test-support/legacy-package.mjs';
import {syntheticPackage} from '../neutral-reader/test-support/blind-package.mjs';
import {parseLegacy} from '../neutral-reader/legacy-manifest.mjs';
import {encodedWebPSize} from '../neutral-reader/webp-encoded-size.mjs';
import {inspectCompatibility,freezeReceipt,verifyCompatiblePackage,validateReceipt} from '../neutral-reader/compatible-package.mjs';
import {fingerprint} from '../neutral-reader/pixel-fingerprint.mjs';
import {checkCompatibility} from '../neutral-reader/compatibility-check.mjs';
import {runLifecycle,inspectJournal} from '../neutral-reader/blind-lifecycle.mjs';
import {sha256,buildNative,createRoot,writeNew} from '../scripts/collection-storage.mjs';
const flags={identity:null,valuation_allowed:false,passport_issuance_allowed:false,decision:'BLOCKED'};
const pinFor=(p,manifest)=>freezeReceipt({source:p.source_zip,source_schema:p.manifest.schema,manifest,engine_commit:'a'.repeat(40),checker_sha256:'b'.repeat(64)});
test('images profile verifies actual VP8L, VP8X/EXIF and VP8 dimensions, preserving all original bytes',async()=>{
  for(const opts of [{},{crlf:true,lossyFirst:true,reverse:true}]){const p=await imagesPackage(opts),before=Buffer.from(p.bytes),v=await inspectCompatibility(p.bytes,p.source_zip,fingerprint);assert.deepEqual(v.manifest,p.expected);assert.ok(v.raw_manifest.equals(p.raw));assert.ok(p.bytes.equals(before));const parsed=parseLegacy(p.raw);assert.deepEqual(parsed.files.map(f=>f.file),p.expected.files.map(f=>f.file));assert.equal(parsed.files[2].encoded_width,112);assert.equal(v.manifest.files[2].width,80);const r=await verifyCompatiblePackage(p.bytes,p.source_zip,fingerprint,pinFor(p,v.manifest));assert.deepEqual(r.manifest,p.expected);assert.ok(r.raw_manifest.equals(p.raw));}
});
test('already supported canonical and legacy files variants remain valid',async()=>{
  const modern=await syntheticPackage();assert.deepEqual((await inspectCompatibility(modern.bytes,modern.source_zip,fingerprint)).manifest,modern.manifest);
  for(const opts of [{},{nameKey:'name',sizeKey:null},{nameKey:'file',sizeKey:'bytes',crlf:true}]){const p=await legacyPackage(opts);assert.deepEqual((await inspectCompatibility(p.bytes,p.source_zip,fingerprint)).manifest,p.expected);}
});
for(const [id,mutate]of Object.entries({both_lists:m=>m.files=[],null_second_list:m=>m.files=null,missing_field:m=>delete m.images[0].width_px,unknown_field:m=>m.images[0].expected_text='NOT_ALLOWED',alias:m=>m.images[0].filename=m.images[0].file,bad_mime:m=>m.images[0].type='image/jpeg',mime_parameters:m=>m.images[0].type='image/webp;other',zero_width:m=>m.images[0].width_px=0,non_integer_height:m=>m.images[0].height_px=1.5,oversized_canvas:m=>m.images[0].width_px=25000001,duplicate_name:m=>m.images[1].file=m.images[0].file,traversal:m=>m.images[0].file='../foto_01.webp',missing_photo:m=>m.images.pop()}))test('strict images rejection before pixel worker: '+id,async()=>{
  const p=await imagesPackage({mutate});let calls=0;await assert.rejects(inspectCompatibility(p.bytes,p.source_zip,()=>{calls++;}));assert.equal(calls,0);
});
test('incorrect encoded dimensions are rejected, never used to resize or locate image regions',async()=>{
  for(const field of ['width_px','height_px']){const p=await imagesPackage({mutate:m=>m.images[2][field]++});let calls=0;const noDecode=()=>{calls++;};await assert.rejects(inspectCompatibility(p.bytes,p.source_zip,noDecode),/legacy_encoded_dimensions_mismatch/);await assert.rejects(verifyCompatiblePackage(p.bytes,p.source_zip,noDecode,pinFor(p,p.expected)),/legacy_encoded_dimensions_mismatch/);assert.equal(calls,0);}
});
test('all bytes and declared sizes are checked before any pixel decoding',async()=>{
  for(const mutate of [m=>m.images[2].sha256='0'.repeat(64),m=>m.images[2].bytes++]){const p=await imagesPackage({mutate});let calls=0;await assert.rejects(inspectCompatibility(p.bytes,p.source_zip,()=>{calls++;}),/legacy_photo_bytes_integrity/);assert.equal(calls,0);}
});
test('original ZIP and manifest pins remain external; changed byte is never silently re-pinned',async()=>{
  const p=await imagesPackage(),changed=Buffer.from(p.bytes);changed[60]^=1;let calls=0;for(const [b,s]of [[changed,p.source_zip],[p.bytes,{...p.source_zip,manifest_sha256:'0'.repeat(64)}]])await assert.rejects(inspectCompatibility(b,s,()=>{calls++;}));assert.equal(calls,0);
});
test('root descriptive text, country/year and coordinates never enter pixel worker or frozen evidence',async()=>{
  const p=await imagesPackage({mutate:m=>{m.description='UNTRUSTED_PRIVATE_DESCRIPTION';m.country='UNTRUSTED_COUNTRY';m.year='UNTRUSTED_YEAR';m.text='UNTRUSTED_TEXT';m.center=[1,999];}}),inputs=[];
  const v=await inspectCompatibility(p.bytes,p.source_zip,async b=>{inputs.push(sha256(b));return fingerprint(b);});assert.deepEqual(inputs,p.expected.files.map(f=>f.sha256));assert.deepEqual(v.manifest,p.expected);assert.doesNotMatch(JSON.stringify(pinFor(p,v.manifest)),/UNTRUSTED|description|center|country|year|text/);
});
test('bounded header reader rejects malformed RIFF, truncated chunks and oversized chunk declarations',async()=>{
  const p=await imagesPackage();for(const kind of ['riff_size','signature','chunk_size','truncated']){let b=Buffer.from(p.photos[0]);if(kind==='riff_size')b.writeUInt32LE(0,4);if(kind==='signature')b[0]=0;if(kind==='chunk_size')b.writeUInt32LE(0xffffffff,16);if(kind==='truncated')b=b.subarray(0,19);assert.throws(()=>encodedWebPSize(b));}
});
test('duplicate images key is rejected even in formatted JSON',async()=>{const p=await imagesPackage(),text=p.raw.toString().replace('"images":','"images": [], "images":');assert.throws(()=>parseLegacy(Buffer.from(text)),/legacy_duplicate_or_reserved_key/);});
test('new profile requires frozen pixels, retains source bytes and stays BLOCKED in orchestrator simulation',async()=>{
  const p=await imagesPackage(),v=await inspectCompatibility(p.bytes,p.source_zip,fingerprint),pin=pinFor(p,v.manifest),data=new Map(),store={write:(n,b)=>{assert.equal(data.has(n),false);data.set(n,Buffer.from(b));},read:n=>Buffer.from(data.get(n)),exists:n=>data.has(n),eventNames:()=>[...data.keys()].filter(n=>n.startsWith('events/')).map(n=>n.slice(7))};
  let decoderCalls=0;await assert.rejects(verifyCompatiblePackage(p.bytes,p.source_zip,()=>{decoderCalls++;}),/compatibility_receipt_integrity/);assert.equal(decoderCalls,0);
  let calls=0;await runLifecycle({store,readSource:()=>p.bytes,approval:{source_zip:p.source_zip,compatibility:pin},fingerprint,infer:photos=>{calls++;return {results:photos.map(b=>({ok:true,result:{original_sha256:sha256(b),observations:[],...flags}})),...flags};}});
  assert.equal(calls,1);assert.equal(inspectJournal(store).status,'COMPLETED_BLOCKED');assert.ok(data.get('source.zip').equals(p.bytes));assert.ok(data.get('manifest.json').equals(p.raw));
});
const windows=process.platform==='win32'&&process.env.NUMIS_CONTROLLER_INTEGRATION==='1';
test('actual compatibility facade handles ONLY a NEW synthetic images ZIP without writes, OCR or reservation',{skip:!windows,timeout:60000},async()=>{
  const p=await imagesPackage({lossyFirst:true,crlf:true}),root=createRoot(path.join(process.env.LOCALAPPDATA,'NUMIS-VIA-ImagesSynthetic-'+randomUUID()));writeNew(root,'input.zip',p.bytes);
  const commit=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),checker=sha256(fs.readFileSync(new URL('../neutral-reader/compatibility-check.mjs',import.meta.url))),exe=buildNative(),nativeChecker={path:exe,...JSON.parse(fs.readFileSync(exe+'.json'))};
  const permission={explicit_user_approval:true,purpose:'read_only_blind_compatibility',allow_ocr:false,allow_reservation:false,allow_pixel_decode:true,engine_commit:commit,checker_sha256:checker,source_zip:p.source_zip};
  const saved={writeFileSync:fs.writeFileSync,mkdirSync:fs.mkdirSync,copyFileSync:fs.copyFileSync,openSync:fs.openSync};let pin;
  try{fs.writeFileSync=fs.mkdirSync=fs.copyFileSync=()=>{throw Error('readonly_write_forbidden');};fs.openSync=(file,flags,...rest)=>{if(flags!=='r'&&flags!==0)throw Error('readonly_open_forbidden');return saved.openSync(file,flags,...rest);};pin=await checkCompatibility(permission,path.join(root,'input.zip'),nativeChecker);}finally{Object.assign(fs,saved);}
  validateReceipt(pin,p.source_zip,{commit,checker_sha256:checker});assert.deepEqual(pin.receipt.files,p.expected.files);assert.equal(pin.receipt.ocr_executed,false);assert.equal(pin.receipt.reservation_created,false);assert.deepEqual(fs.readdirSync(root),['input.zip']);assert.equal(sha256(fs.readFileSync(path.join(root,'input.zip'))),p.source_zip.sha256);
  writeNew(root,'synthetic-receipt.json',Buffer.from(JSON.stringify(pin)));fs.writeFileSync('.local-runtime/images-synthetic-pointer.json',JSON.stringify({synthetic_only:true,root,commit,native_helper:{path:exe,source_sha256:nativeChecker.source_sha256,executable_sha256:nativeChecker.executable_sha256}}));
});
