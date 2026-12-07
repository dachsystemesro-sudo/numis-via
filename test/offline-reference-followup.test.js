import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {digest,validateReview,referenceState,validateHistory} from '../scripts/reference-source-audit.mjs';
import {verifyFileSet,sha256} from '../offline-recognition/asset-integrity.mjs';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url));
const current=JSON.parse(read('data/pilot/evidence-audit/source-review-2026-12-07.json'));
test('December continuation binds the unchanged November dossier, with no promotions',()=>{
 assert.equal(current.follow_up.previous_review_sha256,digest(read(current.follow_up.previous_review_path)));assert.equal(validateReview(current,current.baseline).valid,true);assert.equal(current.follow_up.base_pr,32);assert.equal(current.follow_up.private_photographs_used,false);
 const state=referenceState();assert.deepEqual(state.matrix.counts,{'VERIFIED EVIDENCE':0,'PARTIALLY VERIFIED':138,'UNVERIFIED':9,'CONFLICT':6});assert.equal(state.matrix.variants.length,9);
 for(const v of state.matrix.variants)for(const f of Object.values(v.fields))assert.equal(f.exact_variant_status,'UNVERIFIED');
});
test('previously missing Mint original has a real response digest and bounded context',()=>{
 const s=current.sources.find(s=>s.id==='mint-2021-pdf'),c=current.claims.find(c=>c.id==='mint-set-2021-pdf');assert.equal(s.snapshot_sha256,'a1ff653c51b844e1aeee615b4cd5c1214211504924ec2bbc60dbce0757473d60');assert.deepEqual(s.original_review.pages,[1,2]);assert.equal(c.original_response_sha256,s.snapshot_sha256);assert.equal(c.scope,'set_context');assert.equal(c.review.status,'pending_expert_review');assert.match(c.limitation,/event title Euro 2020/);assert.equal(Object.hasOwn(c.values,'date'),false);assert.equal(s.lineage_review.status,'conservative');assert.equal(s.rights.public_original_release,false);
});
test('all nine population claims bind to the refreshed NBS original without specimen claims',()=>{
 const s=current.sources.find(s=>s.id==='nbs-mintage'),claims=current.claims.filter(c=>c.id.startsWith('nbs-issue-'));assert.equal(claims.length,9);assert.equal(s.snapshot_sha256,'d2bd1c115638ef4d82c050a99dd7536a5b04b7b825d4f1510f2a85701b519ddf');for(const c of claims){assert.equal(c.scope,'issue_population');assert.equal(c.original_response_sha256,s.snapshot_sha256);assert.notEqual(c.review.status,'approved');}
});
test('fourth history event distinguishes fresh receipts from inherited source checks',()=>{
 const dir=new URL('../data/pilot/evidence-audit/source-history/',import.meta.url),entries=fs.readdirSync(dir).filter(p=>p.endsWith('.json')).sort().map(p=>{const raw=fs.readFileSync(new URL(p,dir));return {raw,event:JSON.parse(raw)};});assert.equal(entries.length,4);assert.equal(validateHistory(entries,current.baseline).valid,true);const latest=entries.at(-1).event;assert.equal(latest.review_sha256,digest(Buffer.from(JSON.stringify(current,null,2)+'\n')));assert.equal(latest.probes.filter(p=>p.state==='available').length,16);assert.equal(latest.probes.filter(p=>p.inherited_from_event_sha256).length,16);assert.equal(latest.probes.find(p=>p.source_id==='nbs-mintage').content_changed,true);
});
test('unread originals and unresolved mass conflicts are still explicit blockers',()=>{
 assert.equal(current.sources.filter(s=>!s.snapshot_sha256).length,2);const matrix=referenceState().matrix;assert.equal(matrix.counts.CONFLICT,6);assert.equal(matrix.counts['VERIFIED EVIDENCE'],0);for(const s of current.sources)assert.equal(s.lineage_review.status,'conservative');assert.equal(/"[A-Z]:[\\/]/i.test(JSON.stringify(current)),false);
});
test('bounded integrity checker refuses modified, missing, hardlinked and traversal assets',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'numis-offline-integrity-')),good=Buffer.from('synthetic bytes'),file=path.join(dir,'good.bin');fs.writeFileSync(file,good);const manifest=[{path:'good.bin',bytes:good.length,sha256:sha256(good)}];assert.equal(verifyFileSet(dir,manifest)['good.bin'],file);
 fs.writeFileSync(file,'modified');assert.throws(()=>verifyFileSet(dir,manifest),/offline_file_integrity_failed/);
 assert.throws(()=>verifyFileSet(dir,[{...manifest[0],path:'missing.bin'}]));assert.throws(()=>verifyFileSet(dir,[{...manifest[0],path:'../private.bin'}]),/offline_manifest_invalid/);
 const original=path.join(dir,'source.bin');fs.writeFileSync(original,good);fs.linkSync(original,path.join(dir,'link.bin'));assert.throws(()=>verifyFileSet(dir,[{...manifest[0],path:'link.bin'}]),/storage_link_forbidden/);
});
test('fixed model and runtime provenance exclude large models and automatic inference downloads',()=>{
 const assets=JSON.parse(read('offline-recognition/assets.json'));assert.ok(assets.assets.every(a=>a.bytes<=5*1024*1024));assert.equal(assets.assets.find(a=>a.name==='eng.traineddata').bytes,4113088);const code=read('offline-recognition/recognize-job.mjs').toString();assert.ok(code.includes("cacheMethod:'none'"));assert.equal(code.includes('setup-offline-ocr'),false);assert.ok(code.indexOf('verifyProviderFiles()')<code.indexOf("require('tesseract.js')"));
});
test('unpackaged Windows OCR cannot recognize an image by accident',()=>{
 const source=read('native/OfflineWindowsOcr.cs').toString();assert.ok(source.indexOf('if(!HasPackageIdentity())throw')<source.indexOf('Console.ReadLine()'));assert.ok(source.includes('windows_ocr_package_identity_required'));
});
