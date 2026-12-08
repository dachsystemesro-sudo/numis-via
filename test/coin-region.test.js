import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import {sha256} from '../offline-recognition/asset-integrity.mjs';
import {parseTsv,boundedRaw,summarize,OCR_WORD_LIMIT,OCR_TSV_BYTES} from '../offline-recognition/observations.mjs';
import {localizeDisk,LOCALIZER_LIMITS} from '../offline-recognition/coin-localizer.mjs';
import {runLocalization,LOCALIZATION_BUDGET} from '../offline-recognition/localization-runner.mjs';
import {makeContext,deriveCoinRegion,roiToOriented,orientedToEncoded} from '../offline-recognition/coin-region.mjs';
import {makeCoinScene,COIN_SCENES} from '../offline-recognition/coin-scenes.mjs';
import {analyzePhoto} from '../offline-recognition/analyze.mjs';
import {validateAnalysisResult} from '../offline-recognition/result-integrity.mjs';
const integration=process.env.NUMIS_OCR_INTEGRATION==='1';
const header='level\tpage_num\tblock_num\tpar_num\tline_num\tword_num\tleft\ttop\twidth\theight\tconf\ttext\n';
const row=(text='2020',x=1)=>`5\t1\t1\t1\t1\t1\t${x}\t2\t30\t20\t99\t${text}\n`;
const tsv=n=>header+row().repeat(n);
function flags(r){assert.equal(r.identity,null);assert.equal(r.decision,'BLOCKED');assert.equal(r.valuation_allowed,false);assert.equal(r.passport_issuance_allowed,false);assert.equal(r.accuracy.status,'NOT_MEASURED');}
function partial(r){flags(r);assert.equal(r.processing_status,'PARTIAL');assert.equal(r.observations.year.value,null);assert.equal(r.observations.denomination.value,null);assert.ok(r.observations.text.every(w=>!w.corroborated));}
const localize=async png=>{const c=await makeContext(png);return {c,l:await runLocalization(c.gray,c.width,c.height)};};
const fakeJob=code=>{const dir=fs.mkdtempSync(path.join(os.tmpdir(),'numis-roi-synthetic-'));const file=path.join(dir,'job.mjs');fs.writeFileSync(file,code);return file;};

test('128 complete words and 129 partial words retain the unchanged budget and raw integrity',()=>{
 assert.equal(OCR_WORD_LIMIT,128);const complete=parseTsv(tsv(128),100,100),p=parseTsv(tsv(129),100,100);assert.equal(complete.status,'complete');assert.equal(p.status,'partial');assert.equal(p.reason,'ocr_word_limit');assert.equal(p.words.length,128);assert.equal(p.word_count,129);assert.equal(p.discarded_word_count,1);assert.equal(p.coverage_complete,false);assert.equal(p.raw_tsv.sha256,sha256(Buffer.from(tsv(129))));assert.equal(p.raw_tsv.prefix,tsv(129));assert.equal(p.raw_tsv.complete,true);
});
test('a corrupt omitted tail is fatal rather than laundering an apparently valid prefix',()=>{
 for(const tail of [row('2020',99),row('X'.repeat(81)),row().replace('\t99\t','\tNaN\t'),row().replace('\t30\t','\t30.5\t')])assert.throws(()=>parseTsv(tsv(128)+tail,100,100),/ocr_region_invalid|ocr_text_limit/);
 assert.throws(()=>parseTsv('x'.repeat(OCR_TSV_BYTES+1),100,100),/ocr_output_limit/);
 assert.throws(()=>parseTsv('not TSV',100,100),/ocr_tsv_header_invalid/);
 assert.throws(()=>parseTsv(tsv(1)+'broken tail',100,100),/ocr_tsv_row_invalid/);
});
test('headerless engine TSV is accepted without dropping its first word',()=>{
 const r=parseTsv(row('1998'),100,100);assert.equal(r.words[0].text,'1998');assert.equal(r.word_count,1);
});
test('UTF-8 raw prefixes are bounded, accurately hashed and explicitly incomplete',()=>{
 const text='é€😀'.repeat(20000),r=boundedRaw(text);assert.ok(r.prefix_bytes<=65536);assert.equal(r.complete,false);assert.equal(r.sha256,sha256(Buffer.from(text)));assert.equal(r.prefix_sha256,sha256(Buffer.from(r.prefix)));assert.equal(r.prefix.includes('\uFFFD'),false);
 const p=parseTsv(header+row('MK').repeat(4000),100,100);assert.equal(p.word_count,4000);assert.equal(p.words.length,128);assert.equal(p.raw_tsv.complete,false);
});
test('a matching retained year cannot corroborate incomplete primary or opponent coverage',()=>{
 const words=parseTsv(tsv(129),100,100).words.map(w=>({...w,verifier:{text:w.text}}));
 for(const config of [{ocrComplete:false},{localizationComplete:false},{geometryComplete:false}]){const r=summarize(words,words,{usable:true},config);flags(r);assert.equal(r.observations.year.value,null);assert.equal(r.observations.denomination.value,null);assert.ok(r.observations.text.every(w=>!w.corroborated&&w.status==='uncertain'));}
});
test('coordinate transforms include all eight EXIF orientations and reject invalid boxes',()=>{
 const r=[.1,.2,.3,.4],expected=[[.1,.2,.3,.4],[.6,.2,.3,.4],[.6,.4,.3,.4],[.1,.4,.3,.4],[.2,.1,.4,.3],[.2,.6,.4,.3],[.4,.6,.4,.3],[.4,.1,.4,.3]];
 for(let o=1;o<=8;o++)orientedToEncoded(r,o).forEach((v,i)=>assert.ok(Math.abs(v-expected[o-1][i])<1e-12));
 assert.deepEqual(roiToOriented([.2,.3,.4,.5],[.1,.2,.5,.5]),[.2,.35,.2,.25]);
 for(const r of [[-.1,0,.2,.2],[0,0,2,1],[0,0,0,1],[0,0,NaN,1]])assert.throws(()=>roiToOriented(r,[0,0,1,1]),/coordinate_region_invalid/);
});
test('all generated scene categories accept only a single complete, contrasted disk',{timeout:20000},async t=>{
 for(const id of COIN_SCENES)await t.test(id,async()=>{
  const {l}=await localize(await makeCoinScene(id,{withText:false}));assert.equal(l.semantic_identity,null);assert.equal(l.outbound_transport_attempts,0);
  if(['small-textured','strong-light','crowded-disk'].includes(id)){assert.equal(l.status,'localized');assert.ok(l.candidates[0].support>=.94);assert.ok(Math.abs(l.circle.x-650*640/1200)<=4);}
  else{assert.equal(l.status,'uncertain');assert.equal(l.circle,null);if(id==='multiple-disks')assert.equal(l.reason,'multiple_disk_candidates');if(id==='clipped-disk')assert.equal(l.reason,'coin_boundary_clipped');}
 });
});
test('localization is not tied to one location, radius or bright polarity',{timeout:10000},async()=>{
 for(const [x,y,r,dark] of [[85,90,35,false],[330,190,60,false],[230,210,120,true]]){
  const w=480,h=420,pixels=Buffer.alloc(w*h,dark?220:30);for(let yy=0;yy<h;yy++)for(let xx=0;xx<w;xx++)if(Math.hypot(xx-x,yy-y)<=r)pixels[yy*w+xx]=dark?45:220;
  const png=await sharp(pixels,{raw:{width:w,height:h,channels:1}}).png().toBuffer(),{l}=await localize(png);assert.equal(l.status,'localized');assert.ok(Math.abs(l.circle.x-x)<=3);assert.ok(Math.abs(l.circle.y-y)<=3);assert.ok(Math.abs(l.circle.radius-r)<=3);
 }
});
test('ROI suppresses exterior pixels, retains input bytes and binds every derivative hash',async()=>{
 const b=await makeCoinScene('small-textured',{withText:false}),originalHash=sha256(b),{c,l}=await localize(b),meta=await sharp(b).metadata(),r=await deriveCoinRegion(b,meta,c,l),again=await deriveCoinRegion(b,meta,c,l);
 assert.equal(sha256(b),originalHash);assert.equal(r.working.source_sha256,originalHash);assert.equal(sha256(r.png),r.working.sha256);assert.equal(sha256(r.gray),r.working.grayscale_sha256);assert.equal(r.working.context_sha256,c.sha256);assert.ok(r.png.equals(again.png));assert.ok(r.working.source_region[2]<.25);assert.ok(r.working.source_region[3]<.35);assert.ok(r.working.width<=1600&&r.working.height<=1600);
 const raw=await sharp(r.png).raw().toBuffer();assert.deepEqual([...raw.subarray(0,3)],[255,255,255]);assert.equal(r.working.derivation.mask.rim_requires_unmasked_source_review,true);
 await assert.rejects(deriveCoinRegion(b,meta,c,{status:'uncertain',circle:null}),/unambiguous_coin_region_required/);
});
test('rotated EXIF scene maps its ROI back to the encoded source without altering it',async()=>{
 const source=await sharp(await makeCoinScene('small-textured',{withText:false})).jpeg().withMetadata({orientation:6}).toBuffer(),hash=sha256(source),meta=await sharp(source).metadata(),{c,l}=await localize(source),r=await deriveCoinRegion(source,meta,c,l),encoded=orientedToEncoded(r.working.source_region,6);
 assert.equal(l.status,'localized');assert.equal(r.working.derivation.oriented_width,900);assert.equal(r.working.derivation.oriented_height,1200);assert.ok(encoded[0]<650/1200&&encoded[0]+encoded[2]>650/1200);assert.ok(encoded[1]<.5&&encoded[1]+encoded[3]>.5);assert.equal(sha256(source),hash);
});
test('malformed rasters and enlarged process budgets are rejected',()=>{
 assert.equal(LOCALIZATION_BUDGET.timeout_ms,3000);assert.equal(LOCALIZATION_BUDGET.old_space_mb,64);assert.equal(LOCALIZER_LIMITS.max_edge_samples,20000);
 assert.throws(()=>localizeDisk(Buffer.alloc(10),640,640),/localization_image_limit/);assert.throws(()=>localizeDisk(Buffer.alloc(641*640),641,640),/localization_image_limit/);assert.throws(()=>runLocalization(Buffer.alloc(24*24),24,24,{budgetMs:3001}),/localization_budget_invalid/);
});
test('localization process timeout, crash and malformed output cannot select a region',{timeout:15000},async()=>{
 for(const [code,reason] of [['while(true){}','localization_timeout'],['process.exit(17)','localization_worker_exit'],['process.stdout.write("oops")','localization_worker_exit'],['process.stdout.write("x".repeat(70000));setInterval(()=>{},1000)','localization_output_limit']]){
  const r=await runLocalization(Buffer.alloc(24*24,255),24,24,{jobPath:fakeJob(code),budgetMs:500});assert.equal(r.status,'uncertain');assert.equal(r.circle,null);assert.equal(r.reason,reason);
 }
});
test('out-of-bounds localization and fatal network violations cannot produce a crop',async()=>{
 const value={status:'localized',reason:null,circle:{x:1,y:1,radius:20},candidates:[],outbound_transport_attempts:0},job=code=>fakeJob('process.stdout.write(JSON.stringify('+JSON.stringify(code)+'));');
 const r=await runLocalization(Buffer.alloc(24*24),24,24,{jobPath:job(value)});assert.equal(r.reason,'localization_protocol_invalid');
 await assert.rejects(runLocalization(Buffer.alloc(24*24),24,24,{jobPath:job({...value,fatal:true})}),/localization_integrity_failed/);
});
test('actual OCR uses only the derived disk; small textured scenes retain readable literal text',{skip:!integration,timeout:60000},async t=>{
 for(const id of ['small-textured','strong-light'])await t.test(id,async()=>{
  const image=await makeCoinScene(id),r=await analyzePhoto(image);flags(r);assert.equal(r.localization.status,'localized');assert.ok(r.primary.words.some(w=>w.text==='2020'));assert.ok(r.primary.raw_tsv.prefix.includes('2020'));assert.equal(r.input.sha256,sha256(image));assert.equal(r.working.source_sha256,r.input.sha256);assert.equal(r.integrity.outbound_transport_attempts,0);assert.equal(r.integrity.localization_outbound_transport_attempts,0);assert.ok(r.primary.words.every(w=>w.source_region&&w.encoded_region));assert.ok(r.missing_evidence.includes('unmasked_rim_and_localization_review'));
  const broken=structuredClone(r);broken.primary.words[0].source_region[0]+=.01;assert.throws(()=>validateAnalysisResult(broken,r.input.sha256),/offline_coordinate_integrity_failed/);
  const badHash=structuredClone(r);badHash.working.source_sha256='0'.repeat(64);assert.throws(()=>validateAnalysisResult(badHash,r.input.sha256),/offline_derivation_integrity_failed/);
 });
});
test('actual Tesseract overflow returns 128 diagnostic words and still attempts isolated geometry',{skip:!integration,timeout:60000},async()=>{
 const r=await analyzePhoto(await makeCoinScene('crowded-disk'));partial(r);assert.equal(r.primary.status,'partial');assert.equal(r.primary.reason,'ocr_word_limit');assert.ok(r.primary.word_count>128);assert.equal(r.primary.words.length,128);assert.equal(r.primary.stage,'tesseract_sparse_text');assert.ok(r.primary.raw_tsv.prefix.length>0);assert.equal(r.primary.raw_tsv.prefix_sha256,sha256(Buffer.from(r.primary.raw_tsv.prefix)));assert.notEqual(r.verifier.status,'not_run');assert.ok(r.missing_evidence.includes('complete_ocr_coverage'));assert.ok(JSON.stringify(r).length<3*1024*1024);
 const broken=structuredClone(r);broken.observations.year.value='2020';assert.throws(()=>validateAnalysisResult(broken,r.input.sha256),/offline_partial_result_violation/);
 const raw=structuredClone(r);raw.primary.raw_tsv.prefix+='x';assert.throws(()=>validateAnalysisResult(raw,r.input.sha256),/offline_result_integrity_failed/);
});
test('uncertain scenes return no working area, OCR or geometry and never analyze the background',{skip:!integration,timeout:60000},async t=>{
 for(const id of ['low-contrast','multiple-disks','clipped-disk','occluded-rim','no-disk','ellipse'])await t.test(id,async()=>{const r=await analyzePhoto(await makeCoinScene(id));partial(r);assert.equal(r.localization.status,'uncertain');assert.equal(r.working,null);assert.equal(r.primary.status,'not_run');assert.equal(r.opponent.status,'not_run');assert.equal(r.verifier.status,'not_run');assert.equal(r.evidence_accounting.algorithm_count,0);assert.ok(r.missing_evidence.includes('unambiguous_coin_region'));});
});
