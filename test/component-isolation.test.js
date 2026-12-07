import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import sharp from 'sharp';
import {collectComponents,components,thresholdImage,MAX_GEOMETRY_PIXELS,MAX_COMPONENT_CANDIDATES} from '../offline-recognition/geometry.mjs';
import {runGeometry,GEOMETRY_BUDGET} from '../offline-recognition/geometry-runner.mjs';
import {summarize} from '../offline-recognition/observations.mjs';
import {analyzePhoto} from '../offline-recognition/analyze.mjs';
import {makeStressFixture} from '../offline-recognition/stress-fixtures.mjs';
const integration=process.env.NUMIS_OCR_INTEGRATION==='1';
const jobCode=code=>{const dir=fs.mkdtempSync(path.join(os.tmpdir(),'numis-geometry-synthetic-'));const file=path.join(dir,'job.mjs');fs.writeFileSync(file,code);return file;};
function flags(r){assert.equal(r.decision,'BLOCKED');assert.equal(r.identity,null);assert.equal(r.valuation_allowed,false);assert.equal(r.passport_issuance_allowed,false);assert.equal(r.accuracy.status,'NOT_MEASURED');}
function grid(width,height,w,h,stepX,stepY){const bits=new Uint8Array(width*height);for(let y=1;y+h<height;y+=stepY)for(let x=1;x+w<width;x+=stepX)for(let yy=y;yy<y+h;yy++)bits.fill(1,yy*width+x,yy*width+x+w);return bits;}

test('more than 3,000 irrelevant islands do not consume the retained candidate budget',()=>{
 const width=600,height=600,bits=grid(width,height,3,3,6,6);
 assert.throws(()=>components(bits,width,height),/image_component_limit/);
 const scan=collectComponents(bits,width,height,{accept:c=>c.height>=10&&c.width>=2});assert.equal(scan.status,'complete');assert.equal(scan.stats.scan_complete,true);assert.ok(scan.stats.raw_components>3000);assert.equal(scan.items.length,0);assert.equal(scan.stats.discarded_components,scan.stats.raw_components);
});
test('candidate budget remains 3,000 and never silently treats a prefix as complete',()=>{
 const width=1000,height=1000,bits=grid(width,height,2,10,5,20),scan=collectComponents(bits,width,height,{accept:c=>c.height>=10&&c.width>=2});assert.equal(scan.status,'incomplete');assert.equal(scan.reason,'image_component_limit');assert.equal(scan.stats.candidates_seen,3001);assert.equal(scan.items.length,3000);assert.equal(scan.stats.scan_complete,false);
 assert.throws(()=>collectComponents(bits,width,height,{limit:3001}),/geometry_budget_invalid/);
});
test('pixel and allocation boundaries reject malformed or enlarged geometry input',()=>{
 assert.equal(MAX_GEOMETRY_PIXELS,2560000);assert.equal(MAX_COMPONENT_CANDIDATES,3000);
 for(const [b,w,h] of [[new Uint8Array(100),11,10],[new Uint8Array(1),0,1],[new Uint8Array(1601*1600),1601,1600]])assert.throws(()=>collectComponents(b,w,h),/geometry_image_limit/);
 assert.throws(()=>runGeometry(Buffer.alloc(100),10,10,{budgetMs:5001}),/geometry_budget_invalid/);
});
test('maximum-size singleton noise is scanned without storing an unbounded list',()=>{
 const bits=grid(1600,1600,1,1,2,2),scan=collectComponents(bits,1600,1600);assert.equal(scan.status,'complete');assert.ok(scan.stats.raw_components>500000);assert.equal(scan.items.length,0);assert.ok(scan.stats.visited_foreground_pixels<=MAX_GEOMETRY_PIXELS);
});
test('failed geometric coverage cannot corroborate even injected matching words',()=>{
 const words=[{text:'2020',score:99,status:'tentative',box:{x:1,y:1,width:40,height:20},region:[.01,.01,.4,.2],verifier:{text:'2020'}}];
 const r=summarize(words,words,{usable:true},{geometryComplete:false});flags(r);assert.equal(r.observations.year.value,null);assert.equal(r.observations.text[0].text,'2020');assert.equal(r.observations.text[0].corroborated,false);assert.ok(r.missing_evidence.includes('complete_geometric_verification'));
});
test('geometry timeout terminates its process and returns no corroborating results',{timeout:10000},async()=>{
 const jobPath=jobCode('while(true){}');const start=performance.now(),r=await runGeometry(Buffer.alloc(32*32,255),32,32,{jobPath,budgetMs:150});assert.equal(r.status,'incomplete');assert.equal(r.reason,'geometry_timeout');assert.deepEqual(r.words,[]);assert.ok(performance.now()-start<5000);
});
test('worker exit, malformed output and stdout overflow are isolated',{timeout:20000},async()=>{
 for(const [code,reason] of [['process.exit(17)','geometry_worker_exit'],['process.stdout.write("not JSON")','geometry_worker_exit'],['process.stdout.write("x".repeat(2*1024*1024));setInterval(()=>{},1000)','geometry_output_limit']]){
  const r=await runGeometry(Buffer.alloc(32*32,255),32,32,{jobPath:jobCode(code)});assert.equal(r.reason,reason);assert.deepEqual(r.words,[]);assert.notEqual(r.status,'complete');
 }
});
test('subprocess uses the smaller heap budget; heap exhaustion leaves the caller alive',{timeout:20000},async()=>{
 const jobPath=jobCode(`import v8 from 'node:v8';process.stdin.resume();process.stdin.on('end',()=>process.stdout.write(JSON.stringify({status:'complete',reason:null,words:[],symbols:[],outbound_transport_attempts:0,heap_bytes:v8.getHeapStatistics().heap_size_limit})));`);
 const r=await runGeometry(Buffer.alloc(32*32,255),32,32,{jobPath});assert.equal(r.status,'complete');assert.ok(r.heap_bytes<=128*1024*1024);assert.equal(r.resource_limits.old_space_mb,64);
 const oom=await runGeometry(Buffer.alloc(32*32,255),32,32,{jobPath:jobCode(`const keep=[];while(true)keep.push(new Array(10000).fill('synthetic allocation'));`)});assert.notEqual(oom.status,'complete');assert.deepEqual(oom.words,[]);
});
test('fatal integrity failures are not downgraded into an ordinary partial result',async()=>{
 const jobPath=jobCode(`process.stdout.write(JSON.stringify({status:'failed',reason:'offline_asset_integrity_failed',words:[],symbols:[],fatal:true,outbound_transport_attempts:0}));process.exitCode=1;`);
 await assert.rejects(runGeometry(Buffer.alloc(32*32,255),32,32,{jobPath}),/offline_asset_integrity_failed/);
});
test('out-of-bounds geometry cannot claim complete coverage',async()=>{
 const jobPath=jobCode(`process.stdout.write(JSON.stringify({status:'complete',reason:null,words:[{text:'2020',box:{x:0,y:0,width:9999,height:32},region:[0,0,2,1]}],symbols:[],outbound_transport_attempts:0}));`);
 const r=await runGeometry(Buffer.alloc(32*32,255),32,32,{jobPath});assert.equal(r.reason,'geometry_protocol_invalid');assert.deepEqual(r.words,[]);
});
test('self watchdog also stops a geometry process when no supervisor supplies EOF',{timeout:10000},async()=>{
 const child=spawn(process.execPath,['--max-old-space-size=64',fileURLToPath(new URL('../offline-recognition/geometry-job.mjs',import.meta.url)),String(Date.now()+500)],{windowsHide:true,stdio:['pipe','ignore','ignore']});
 let fallbackUsed=false;const timer=setTimeout(()=>{fallbackUsed=true;child.kill();},5000);const code=await new Promise(resolve=>child.once('close',code=>resolve(code)));clearTimeout(timer);assert.equal(fallbackUsed,false);assert.notEqual(code,0);
});
test('production pipeline finishes Tesseract before isolated geometry, without weakening outer budgets',()=>{
 const source=fs.readFileSync(new URL('../offline-recognition/recognize-job.mjs',import.meta.url),'utf8'),parent=fs.readFileSync(new URL('../offline-recognition/analyze.mjs',import.meta.url),'utf8');assert.ok(source.indexOf('await worker.terminate();worker=null')<source.indexOf('await runGeometry'));assert.ok(parent.includes('--max-old-space-size=384'));assert.ok(parent.includes('60000'));assert.ok(source.includes('limitInputPixels:25_000_000'));assert.ok(source.includes('width:1600,height:1600'));assert.equal(GEOMETRY_BUDGET.timeout_ms,5000);
});

test('actual Tesseract survives synthetic irrelevant noise and candidate overflow',{skip:!integration,timeout:180000},async t=>{
 for(const id of ['speckled-text','candidate-bars'])await t.test(id,async()=>{
  const png=await makeStressFixture(id),r=await analyzePhoto(png);flags(r);assert.equal(r.primary.status,'complete');assert.ok(r.primary.words.some(w=>w.text==='2020'));assert.equal(r.integrity.outbound_transport_attempts,0);assert.equal(r.integrity.geometry_outbound_transport_attempts,0);
  if(id==='speckled-text'){assert.equal(r.processing_status,'COMPLETE');assert.equal(r.verifier.status,'complete');assert.ok(r.verifier.stages.glyphs.segmentation.discarded_components>3000);assert.equal(r.observations.year.value,'2020');}
  else{assert.equal(r.processing_status,'PARTIAL');assert.equal(r.verifier.reason,'image_component_limit');assert.deepEqual(r.verifier.words,[]);assert.deepEqual(r.symbols,[]);assert.equal(r.observations.year.value,null);assert.equal(r.observations.denomination.value,null);assert.equal(r.evidence_accounting.algorithm_count,1);assert.ok(r.observations.text.every(w=>!w.corroborated));}
 });
});
test('extreme synthetic textures remain bounded and fail closed',{skip:!integration,timeout:240000},async t=>{
 for(const id of ['random-noise','checkerboard','dense-islands'])await t.test(id,async()=>{
  const png=await makeStressFixture(id);
  // This seeded random image produces >128 primary OCR words. The existing
  // OCR output budget must still stop it; this is separate from geometry.
  if(id==='random-noise'){await assert.rejects(analyzePhoto(png),/ocr_word_limit/);return;}
  const r=await analyzePhoto(png);flags(r);assert.equal(r.primary.status,'complete');assert.equal(r.input.sha256.length,64);assert.ok(r.working.width<=1600&&r.working.height<=1600);assert.equal(r.observations.year.value,null);assert.equal(r.observations.denomination.value,null);
 });
});
test('standalone real geometry job is offline and retains complete blank output',{skip:!integration,timeout:20000},async()=>{
 const r=await runGeometry(Buffer.alloc(1600*1600,255),1600,1600);assert.equal(r.status,'complete');assert.equal(r.outbound_transport_attempts,0);assert.deepEqual(r.words,[]);assert.deepEqual(r.symbols,[]);assert.equal(r.resource_limits.timeout_ms,5000);
});
