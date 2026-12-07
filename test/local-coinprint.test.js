import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import {compareLocalEvidence,prepareLocalCoinPrint,COINPRINT_FIELDS} from '../scripts/local-coinprint.mjs';
import {captureCoverage,CAPTURE_VIEWS} from '../scripts/collection-capture.mjs';
import {initCollection,addPhotos,readCoin,reviseCoin} from '../scripts/private-collection.mjs';
import {collectionSnapshot} from '../scripts/station-backup.mjs';

const image={id:'IMG-'+'a'.repeat(64),original_sha256:'a'.repeat(64),working_sha256:'b'.repeat(64),roles:[],captured_at:null};
const card={images:[image]};
const observation=(field='date',value='2020')=>({field,value,image_id:image.id,original_sha256:image.original_sha256,working_sha256:image.working_sha256,visible_evidence:'SYNTHETIC observations, not recognition',region:[0.1,0.2,0.2,0.2]});
function passes(){return [{id:'A',independence_group:'SYNTHETIC-A',observations:[observation()]},{id:'B',independence_group:'SYNTHETIC-B',observations:[observation()]}];}
const verifier=()=>({id:'V',independence_group:'SYNTHETIC-V',observations:[observation()]});
const dateFeature=result=>result.features.find(f=>f.field==='date');

test('capture slots distinguish missing, assigned, unreadable and collector-reviewed, never semantic proof',()=>{
 assert.equal(captureCoverage(card).missing.length,7);
 const next=structuredClone(card);next.images[0].roles=['year_detail'];assert.equal(captureCoverage(next).views.find(v=>v.role==='year_detail').status,'review_needed');
 next.images[0].captured_at='2020-01-01T12:00:00Z';next.images[0].readability='unreadable';assert.ok(captureCoverage(next).missing.includes('year_detail'));
 next.images[0].readability='readable';assert.ok(!captureCoverage(next).missing.includes('year_detail'));assert.equal(captureCoverage(next).all_decisive_details_verified,false);
});
test('empty recognizer yields null features and all nine competing candidates, with reference conflicts exposed',()=>{
 const r=compareLocalEvidence(card);assert.equal(r.candidates.length,9);assert.ok(r.features.every(f=>f.value===null));assert.equal(r.reference_summary.complete_variants,0);assert.equal(r.reference_summary.counts.CONFLICT,6);assert.equal(r.candidates.filter(c=>c.reference_conflicts.includes('physical.mass_g')).length,6);assert.ok(r.candidates.every(c=>c.eligible_for_confirmation===false));assert.equal(r.identity,null);assert.equal(r.valuation_allowed,false);
});
test('two synthetic observation groups plus a separate opponent corroborate only an observation, never identity',()=>{
 const r=compareLocalEvidence(card,{passes:passes(),verifier:verifier()});assert.equal(dateFeature(r).value,'2020');assert.equal(dateFeature(r).status,'corroborated_observation');assert.equal(r.identity,null);assert.equal(r.ready_for_issue,false);assert.equal(r.valuation_allowed,false);assert.equal(r.candidates.find(c=>c.catalogue_id.includes('2019')).contradictions.includes('date'),true);
});
test('one group, missing opponent or reused opponent cannot manufacture independent evidence',()=>{
 for(const change of [p=>p[1].independence_group=p[0].independence_group,p=>p.splice(1)]){const p=passes();change(p);assert.equal(dateFeature(compareLocalEvidence(card,{passes:p,verifier:verifier()})).value,null);}
 const v=verifier();v.independence_group='SYNTHETIC-A';assert.equal(dateFeature(compareLocalEvidence(card,{passes:passes(),verifier:v})).value,null);assert.equal(dateFeature(compareLocalEvidence(card,{passes:passes()})).value,null);
});
test('adversarial disagreement and competing dates are explicit conflicts instead of majority votes',()=>{
 const p=passes();p[1].observations[0].value='2021';let r=compareLocalEvidence(card,{passes:p,verifier:verifier()});assert.equal(dateFeature(r).status,'conflict');assert.equal(dateFeature(r).value,null);
 const v=verifier();v.observations[0].value='2019';r=compareLocalEvidence(card,{passes:passes(),verifier:v});assert.equal(dateFeature(r).status,'conflict');assert.equal(r.identity,null);
});
test('wrong image hash, absent visible evidence, invalid region and uncertain digits cannot corroborate',()=>{
 for(const change of [o=>o.original_sha256='0'.repeat(64),o=>o.working_sha256='0'.repeat(64),o=>o.visible_evidence='',o=>o.region=[.9,.9,.5,.5],o=>o.value='202?',o=>o.value=null]){const p=passes();change(p[1].observations[0]);assert.equal(dateFeature(compareLocalEvidence(card,{passes:p,verifier:verifier()})).value,null);}
});
test('duplicate pass IDs or fields are rejected and punctuation is preserved',()=>{
 let p=passes();p[1].id='A';assert.throws(()=>compareLocalEvidence(card,{passes:p}),/observation_pass_invalid/);
 p=passes();p[0].observations.push(observation());assert.throws(()=>compareLocalEvidence(card,{passes:p}),/observation_field_invalid/);
 p=passes();for(const pass of p)pass.observations=[observation('mint_mark','M.K')];const v=verifier();v.observations=[observation('mint_mark','MK')];assert.equal(compareLocalEvidence(card,{passes:p,verifier:v}).features.find(f=>f.field==='mint_mark').status,'conflict');
});
test('real local preprocessing is reproducible, in memory, and preserves every synthetic archive byte',async()=>{
 const parent=fs.mkdtempSync(path.join(os.tmpdir(),'nv-cp-')),root=path.join(parent,'c');initCollection(root);const files=[];
 for(let i=0;i<7;i++){const file=path.join(parent,'SYNTHETIC-'+i+'.png');fs.writeFileSync(file,await sharp({create:{width:512,height:512,channels:3,background:{r:20+i*25,g:30,b:80}}}).png().toBuffer());files.push(file);}
 const added=await addPhotos(root,files),first=readCoin(root,added.coin_id);
 const before=await prepareLocalCoinPrint(root,added.coin_id,first.card_sha256);assert.equal(before.preprocessing.length,0);assert.equal(before.recognition.independent_passes,0);
 reviseCoin(root,added.coin_id,{photo_annotations:first.card.images.map((p,i)=>({id:p.id,roles:[CAPTURE_VIEWS[i].role],captured_at:'2020-01-01T12:00:00Z',readability:'readable'}))});
 const current=readCoin(root,added.coin_id),fingerprint=collectionSnapshot(root).fingerprint;
 const r=await prepareLocalCoinPrint(root,added.coin_id,current.card_sha256),again=await prepareLocalCoinPrint(root,added.coin_id,current.card_sha256);
 assert.equal(r.preprocessing.length,21);assert.ok(r.preprocessing.every(p=>p.stored===false&&p.recognition_performed===false));assert.equal(r.technical_fingerprint_sha256,again.technical_fingerprint_sha256);assert.equal(r.status,'BLOCKED');assert.equal(r.recognition.accuracy,'NOT_MEASURED');assert.equal(r.recognition.external_calls,0);assert.equal(r.features.length,COINPRINT_FIELDS.length);assert.equal(r.identity,null);assert.equal(r.passport_issued,false);assert.equal(r.reference_summary.complete_variants,0);assert.equal(collectionSnapshot(root).fingerprint,fingerprint);
 await assert.rejects(prepareLocalCoinPrint(root,added.coin_id,first.card_sha256),/coin_revision_changed/);
});
