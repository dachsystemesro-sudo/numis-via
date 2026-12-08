import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {spawnSync} from 'node:child_process';
import {parseTsv,summarize} from '../offline-recognition/observations.mjs';
import {thresholdImage,shapeCandidates,imageQuality} from '../offline-recognition/geometry.mjs';
import {overlap} from '../offline-recognition/glyph-verifier.mjs';
import {analyzePhoto} from '../offline-recognition/analyze.mjs';
import {rejectAnimatedPng} from '../offline-recognition/image-container.mjs';
import {makeAnimatedPng} from '../offline-recognition/fixtures.mjs';
const quality={usable:true};
const word=(text,x=10,y=10,verifier=text)=>({text,score:95,status:'tentative',box:{x,y,width:text.length*20,height:50},region:[x/1000,y/1000,text.length*.02,.05],verifier:{text:verifier}});
const clear=()=>[word('SLOVENSKO',10,10),word('2020',10,100),word('1',10,200),word('CENT',70,200),word('MK',10,300)];
function blocked(r){assert.equal(r.identity,null);assert.equal(r.valuation_allowed,false);assert.equal(r.passport_issuance_allowed,false);assert.equal(r.accuracy.status,'NOT_MEASURED');assert.equal(r.decision,'BLOCKED');}

test('only decoded word boxes inside the analysis image enter observations',()=>{
 const header='level\tpage_num\tblock_num\tpar_num\tline_num\tword_num\tleft\ttop\twidth\theight\tconf\ttext\n';
 const row='5\t1\t1\t1\t1\t1\t10\t20\t50\t30\t95\t2020';
 const {words:[w]}=parseTsv(header+row,100,100);assert.equal(w.text,'2020');assert.deepEqual(w.region,[.1,.2,.5,.3]);
 assert.throws(()=>parseTsv(header+row,40,40),/ocr_region_invalid/);
 assert.throws(()=>parseTsv(header+row.replace('\t95\t','\tNaN\t'),100,100),/ocr_region_invalid/);
});
test('literal agreement is tentative and never grants identity, price or passport',()=>{
 const r=summarize(clear(),clear(),quality);assert.equal(r.observations.year.value,'2020');assert.equal(r.observations.denomination.value,'1 cent');blocked(r);
 assert.equal(r.observations.marks.find(m=>m.literal==='MK').semantic_identity,null);assert.equal(r.observations.motif,null);assert.equal(r.observations.edge_type,null);
});
test('two visible years are an explicit contradiction and not a majority vote',()=>{
 const words=[...clear(),word('2019',200,100)],r=summarize(words,words,quality);assert.equal(r.observations.year.value,null);assert.ok(r.conflicts.some(c=>c.code==='multiple_visible_years'));blocked(r);
});
test('a same-engine adversarial reading is a check, never independent evidence',()=>{
 const r=summarize(clear(),[word('2021')],quality);assert.equal(r.observations.year.value,null);assert.ok(r.conflicts.some(c=>c.code==='same_engine_opponent_disagrees_on_year'));blocked(r);
});
test('independent algorithm disagreement blocks the proposed year',()=>{
 const words=clear();words[1].verifier.text='2028';const r=summarize(words,words,quality);assert.equal(r.observations.year.value,null);assert.ok(r.conflicts.some(c=>c.code==='algorithm_text_disagreement'));blocked(r);
});
test('unreadable verifier and low primary confidence do not fill missing digits',()=>{
 for(const value of [null,'202?']){const words=clear();words[1].verifier.text=value;const r=summarize(words,words,quality);assert.equal(r.observations.year.value,null);blocked(r);}
 const words=clear();words[1].status='uncertain';words[1].score=42;assert.equal(summarize(words,words,quality).observations.year.value,null);
});
test('a year outside the nine reference variants is preserved, not repaired',()=>{
 const words=clear().map(w=>w.text==='2020'?word('1998',10,100):w);assert.equal(summarize(words,words,quality).observations.year.value,'1998');
});
test('a four-digit year never supplies a one-digit denomination',()=>{
 const words=[word('2021'),word('CENT',110)];const r=summarize(words,words,quality);assert.equal(r.observations.denomination.value,null);blocked(r);
});
test('spatially separated numbers and units cannot manufacture a denomination',()=>{
 const r=summarize([word('1'),word('CENT',800,700)],[],quality);assert.equal(r.observations.denomination.value,null);blocked(r);
});
test('foreign country, COPY and FAKE text are retained as adversarial warnings',()=>{
 for(const text of ['SLOVENIJA','COPY','FAKE','REPLICA']){const words=[...clear(),word(text,10,400)],r=summarize(words,words,quality);assert.ok(r.conflicts.some(c=>c.code==='misleading_or_non_target_text'));assert.equal(r.observations.denomination.value,null);blocked(r);}
});
test('low quality returns uncertainty even when mock OCRs agree',()=>{
 const r=summarize(clear(),clear(),{usable:false});assert.equal(r.observations.year.value,null);assert.equal(r.observations.denomination.value,null);assert.ok(r.observations.text.every(t=>t.status==='uncertain'&&!t.corroborated));blocked(r);
});
test('blank image has no semantic symbols or usable quality',()=>{
 const gray=new Uint8Array(100*100).fill(255),q=imageQuality(gray,100,100),b=thresholdImage(gray,100,100);assert.equal(q.usable,false);assert.deepEqual(shapeCandidates(b.bits,100,100),[]);blocked(summarize([],[],q));
});
test('container guard rejects hidden APNG frames even when static metadata omits them',async()=>{
 const sharp=(await import('sharp')).default,apng=makeAnimatedPng(),meta=await sharp(apng).metadata();assert.equal(meta.format,'png');assert.equal(meta.width,32);assert.throws(()=>rejectAnimatedPng(apng),/image_animated_forbidden/);
 const staticPng=await sharp({create:{width:32,height:32,channels:3,background:'white'}}).png().toBuffer();assert.doesNotThrow(()=>rejectAnimatedPng(staticPng));assert.throws(()=>rejectAnimatedPng(staticPng.subarray(0,staticPng.length-5)),/image_png_container_invalid/);
});
test('component geometry is position only; no mint, coat of arms or motif guess',()=>{
 const bits=new Uint8Array(100*100);for(let y=20;y<40;y++)for(let x=30;x<50;x++)bits[y*100+x]=1;
 const [s]=shapeCandidates(bits,100,100);assert.equal(s.semantic_identity,null);assert.equal(s.status,'unverified_geometry');assert.deepEqual(s.region,[.3,.2,.2,.2]);
 assert.equal(overlap({x:0,y:0,width:10,height:10},{x:0,y:0,width:10,height:10}),1);
 assert.equal(overlap({x:0,y:0,width:10,height:10},{x:20,y:20,width:10,height:10}),0);
});
test('analyzer rejects URLs, paths, objects, empty and oversized inputs before work',async()=>{
 for(const value of ['https://example.com/photo.jpg','C:\\private.jpg',{},new Uint8Array(1)])await assert.rejects(analyzePhoto(value),/image_bytes_required/);
 await assert.rejects(analyzePhoto(Buffer.alloc(0)),/image_byte_limit/);await assert.rejects(analyzePhoto(Buffer.alloc(10*1024*1024+1)),/image_byte_limit/);
});
test('inference transport guard blocks fetch, HTTP, raw sockets, TLS and UDP',()=>{
 const code="const d=require('./offline-recognition/network-deny.cjs');for(const f of [()=>fetch('https://example.invalid'),()=>require('http').get('http://127.0.0.1:9'),()=>require('https').request('https://example.invalid'),()=>require('net').connect(9),()=>require('tls').connect(9),()=>require('dgram').createSocket('udp4')]){try{f();process.exit(2)}catch(e){if(e.message!=='offline_network_forbidden')process.exit(3)}}console.log(d.attempts())";
 const r=spawnSync(process.execPath,['-e',code],{cwd:new URL('../',import.meta.url),encoding:'utf8',timeout:5000});assert.equal(r.status,0);assert.equal(Number(r.stdout.trim()),6);
});
test('demo accepts only fixed synthetic IDs; no real-photo or archive write route',()=>{
 const s=fs.readFileSync(new URL('../scripts/offline-coinprint-demo.mjs',import.meta.url),'utf8');assert.ok(s.includes("server.listen(port,'127.0.0.1'"));assert.ok(s.includes('timingSafeEqual'));assert.ok(s.includes('same_origin_json_required'));assert.equal(/importCoin|PhotoStation|backupCollection|NUMIS-VIA-PrivateCollection/.test(s),false);
 const ui=fs.readFileSync(new URL('../offline-recognition/web/app.js',import.meta.url),'utf8');assert.equal(/innerHTML|eval\(/.test(ui),false);
});

const integration=process.env.NUMIS_OCR_INTEGRATION==='1';
test('real local Tesseract plus separate glyph pipeline on synthetic adversarial fixtures',{skip:!integration,timeout:180000},async t=>{
 const {makeFixture}=await import('../offline-recognition/fixtures.mjs');
 for(const id of ['clear','conflicting-years','misleading','blurred','blank','partial'])await t.test(id,async()=>{
  const bytes=await makeFixture(id),r=await analyzePhoto(bytes);blocked(r);assert.equal(r.evidence_accounting.source_photo_count,1);assert.equal(r.evidence_accounting.algorithm_count,id==='blank'?0:2);assert.equal(r.evidence_accounting.approved_independent_evidence,0);assert.equal(r.evidence_accounting.independent_source_quorum_met,false);assert.equal(r.integrity.outbound_transport_attempts,0);assert.equal(r.integrity.inference_downloads_allowed,false);assert.equal(r.references.complete_variants,0);
  for(const w of r.primary.words){assert.ok(w.region.every(v=>Number.isFinite(v)&&v>=0&&v<=1));if(w.crop)assert.match(w.crop.sha256,/^[a-f0-9]{64}$/);}
  if(id==='clear'){assert.equal(r.observations.year.value,'2020');assert.equal(r.observations.denomination.value,'1 cent');assert.equal(r.primary.words.find(w=>w.text==='MK').verifier.text,'MK');}
  if(id==='conflicting-years'){assert.equal(r.observations.year.value,null);assert.ok(r.conflicts.some(c=>c.code==='multiple_visible_years'));}
  if(id==='misleading')assert.ok(r.conflicts.some(c=>c.code==='misleading_or_non_target_text'));
  if(['blank','blurred','partial'].includes(id))assert.equal(r.observations.year.value,null);
 });
});
test('decoder rejects damaged, non-image, truncated, animated and excessive pixel inputs',{skip:!integration,timeout:180000},async()=>{
 const sharp=(await import('sharp')).default,{makeFixture}=await import('../offline-recognition/fixtures.mjs'),png=await makeFixture('clear');
 for(const bytes of [Buffer.from('not an image'),Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200"/>'),png.subarray(0,png.length/2),await sharp({create:{width:5001,height:5000,channels:3,background:'white'}}).png().toBuffer()])await assert.rejects(analyzePhoto(bytes));
 const animated=Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7','base64');await assert.rejects(analyzePhoto(animated),/image_format_or_dimensions/);
 await assert.rejects(analyzePhoto(makeAnimatedPng()),/image_animated_forbidden/);
 const pixels=Buffer.alloc(32*64*3,255);pixels.fill(0,32*32*3);const webp=await sharp(pixels,{raw:{width:32,height:64,channels:3,pageHeight:32}}).webp({loop:0,delay:[100,100]}).toBuffer();assert.equal((await sharp(webp).metadata()).pages,2);await assert.rejects(analyzePhoto(webp),/image_format_or_dimensions/);
});
test('loopback demo has token/origin checks, bounded inputs and actual analysis',{skip:!integration,timeout:90000},async t=>{
 const {startDemo}=await import('../scripts/offline-coinprint-demo.mjs');const d=await startDemo({port:0});t.after(()=>new Promise(r=>d.server.close(r)));const origin='http://127.0.0.1:'+d.port,headers={'X-Numis-Token':d.token,'Content-Type':'application/json','Origin':origin};
 assert.equal((await fetch(origin+'/api/fixtures')).status,403);
 assert.equal((await fetch(origin+'/api/fixtures',{headers:{...headers,Origin:'https://example.invalid'}})).status,403);
 assert.equal((await fetch(origin+'/api/image/../../private',{headers})).status,404);
 assert.equal((await fetch(origin+'/api/analyze',{method:'POST',headers,body:JSON.stringify({fixture:'clear',file:'private.jpg'})})).status,400);
 assert.equal((await fetch(origin+'/api/analyze',{method:'POST',headers,body:' '.repeat(1025)})).status,413);
 const response=await fetch(origin+'/api/analyze',{method:'POST',headers,body:JSON.stringify({fixture:'clear'})});assert.equal(response.status,200);assert.ok(response.headers.get('content-security-policy').includes("connect-src 'self'"));const r=await response.json();blocked(r);assert.equal(r.observations.year.value,'2020');assert.equal(r.demo_fixture,'clear');
});
