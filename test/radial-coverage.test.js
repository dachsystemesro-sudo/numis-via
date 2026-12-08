import test from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import {assessRadialCoverage,validateRadialCoverage,RADIAL_COVERAGE_LIMITS} from '../offline-recognition/radial-coverage.mjs';
import {geometryCoverage,validateGeometryCoverage} from '../offline-recognition/geometry-coverage.mjs';
import {analyzeSurface} from '../offline-recognition/surface-analysis.mjs';
import {makeContext,deriveCoinRegion} from '../offline-recognition/coin-region.mjs';
import {sha256} from '../offline-recognition/asset-integrity.mjs';
import {CASES,forwardScene} from '../offline-recognition/radial-coverage-fixtures.mjs';
import {fairShares,validateRadialSelection} from '../offline-recognition/polar-planning.mjs';
const integration=process.env.NUMIS_OCR_INTEGRATION==='1',mask={center:[.5,.5],radii:[.45,.45]},binding={original_sha256:'a'.repeat(64),source_region:[0,0,1,1],orientation:1,transform:{kind:'rotation',turns:0}};
const hash=v=>sha256(Buffer.from(JSON.stringify(v)));
function flags(r){assert.equal(r.decision,'BLOCKED');assert.equal(r.processing_status,'PARTIAL');assert.equal(r.identity,null);assert.equal(r.year,null);assert.equal(r.denomination,null);assert.equal(r.valuation_allowed,false);assert.equal(r.passport_issuance_allowed,false);assert.equal(r.accuracy,'NOT_MEASURED');assert.equal(r.outbound_transport_attempts,0);}

test('visible connected dark and bright strokes safely expand a too-tight band without changing pixels',()=>{
 for(const polarity of [1,-1]){const w=300,h=300,b=Buffer.alloc(w*h,polarity===1?235:20),points=[];for(let y=135;y<165;y++)for(let x=242;x<263;x++){b[y*w+x]=polarity===1?20:235;points.push(Math.hypot((x+.5-150)/135,(y+.5-150)/135));}const before=sha256(b),r=assessRadialCoverage(b,w,h,mask,.74,.78);validateRadialCoverage(r);assert.equal(r.status,'complete');assert.ok(r.proposed_band[0]<.74);assert.ok(r.proposed_band[1]>.78);assert.ok(points.every(x=>x>=r.proposed_band[0]&&x<=r.proposed_band[1]));assert.equal(sha256(b),before);}
});

test('unsafe support, empty support, malformed raster and altered evidence cannot certify coverage',()=>{
 const b=Buffer.alloc(300*300,230);for(let y=140;y<160;y++)for(let x=272;x<287;x++)b[y*300+x]=10;
 const r=assessRadialCoverage(b,300,300,mask,.82,.97);assert.equal(r.status,'uncertain');assert.equal(r.reason,'radial_support_outside_safe_domain');assert.equal(r.unknown_coverage,true);
 assert.equal(assessRadialCoverage(Buffer.alloc(300*300,128),300,300,mask,.7,.9).status,'uncertain');
 for(const mutate of [s=>s.proposed_band[0]=.5,s=>s.envelopes[0].region[0]+=.01,s=>s.input_gray_sha256='0'.repeat(64)]){const c=structuredClone(r);mutate(c);assert.throws(()=>validateRadialCoverage(c));}
 assert.throws(()=>assessRadialCoverage(Buffer.alloc(10),300,300,mask,.7,.9));assert.throws(()=>assessRadialCoverage(Buffer.alloc(1601*24),1601,24,mask,.7,.9));assert.equal(RADIAL_COVERAGE_LIMITS.pixels,2560000);
});

test('all quota-discarded geometry boxes survive as bounded text-free coordinate diagnostics',()=>{
 const raw={status:'complete',words:Array.from({length:128},(_,i)=>({text:'NEVER_COPY_THIS',region:[(i%16)/16,Math.floor(i/16)/8,.04,.08]}))};
 for(const quota of [0,1,32,127,128]){const s=geometryCoverage(raw,quota,binding),g={word_count:128,words:raw.words.slice(0,quota),algorithm_status:'complete',status:quota<128?'incomplete':'complete',coverage_complete:quota===128,spatial_diagnostics:s};assert.deepEqual(s.regions,raw.words.slice(quota).map(w=>w.region));assert.ok(!JSON.stringify(s).includes('NEVER_COPY_THIS'));validateGeometryCoverage(g,binding);assert.ok(Buffer.byteLength(JSON.stringify(s))<10000);
  for(const mutate of [d=>d.regions.push([0,0,.1,.1]),d=>d.regions_sha256='0'.repeat(64),d=>d.text='invented']){const c=structuredClone(g);mutate(c.spatial_diagnostics);assert.throws(()=>validateGeometryCoverage(c,binding));}
 }
 assert.throws(()=>geometryCoverage({words:Array(129).fill({region:[0,0,.1,.1]})},0,binding));
});

test('timeouts and incomplete segmentation expose unknown spatial coverage, never an empty verified field',()=>{
 const raw={status:'incomplete',words:[]},s=geometryCoverage(raw,0,binding),g={words:[],word_count:0,algorithm_status:'incomplete',status:'incomplete',coverage_complete:false,spatial_diagnostics:s};validateGeometryCoverage(g,binding);assert.equal(s.unknown_coverage,true);assert.equal(s.coverage,'unknown');assert.equal(s.candidate_scan_complete,false);g.coverage_complete=true;assert.throws(()=>validateGeometryCoverage(g,binding));
});

test('all independent forward audit scenes preserve support or reject the band before OCR',{skip:!integration,timeout:180000},async t=>{
 for(const spec of CASES)await t.test(spec.id,async()=>{
  const scene=await forwardScene(spec),r=await analyzeSurface(scene.png,{view:'obverse',purpose:'inscription'});flags(r);assert.equal(r.input_sha256,sha256(scene.png));
  if(['outer-domain-stress','inner-domain-stress'].includes(spec.id)){assert.equal(r.radial_band.status,'uncertain');assert.equal(r.radial_band.reason,'radial_support_outside_safe_domain');assert.equal(r.reason,spec.id==='outer-domain-stress'?'coin_boundary_unverified':'radial_support_outside_safe_domain');if(spec.id==='outer-domain-stress')assert.ok(r.boundary_verification.blocking_reasons.includes('boundary_competing_transitions'));assert.equal(r.derivatives.length,0);assert.equal(r.radial_band.stroke_coverage.unknown_coverage,true);return;}
  if(['relief-left','relief-right'].includes(spec.id)){assert.equal(r.radial_band.status,'uncertain');assert.equal(r.derivatives.length,0);return;}
  assert.equal(r.derivatives.length,4);validateRadialSelection(r.radial_band);
  const roi=await deriveCoinRegion(scene.png,await sharp(scene.png).metadata(),await makeContext(scene.png),r.localization,{boundaryProbe:true}),c=roi.working.derivation.crop_oriented_pixels,m=roi.working.derivation.mask,cx=c.left+m.center[0]*c.width,cy=c.top+m.center[1]*c.height,rx=m.radii[0]*c.width,ry=m.radii[1]*c.height;
  assert.equal(sha256(roi.unmasked_gray),r.radial_band.coverage_gray_sha256);
  // Independent source stencil support, created BEFORE inference, never given
  // to the guard or OCR. This checks radii without production remapping code.
  let visible=0;for(let y=0;y<scene.height;y++)for(let x=0;x<scene.width;x++)if(scene.support[y*scene.width+x]){const radius=Math.hypot((x+.5-cx)/rx,(y+.5-cy)/ry);assert.ok(radius>=r.radial_band.inner&&radius<=r.radial_band.outer);visible++;}assert.ok(visible>0);
  for(const d of r.derivatives){validateGeometryCoverage(d.geometry,d.binding);assert.equal(d.binding.radial_coverage_sha256,r.radial_band.stroke_coverage.sha256);}
 });
});

test('actual 64-group image retains 32 per direction and ALL 128 omitted boxes with valid hash maps',{skip:!integration,timeout:60000},async()=>{
 const w=720,b=Buffer.alloc(w*w,245);for(let y=0;y<8;y++)for(let x=0;x<8;x++)for(let yy=0;yy<28;yy++)for(let xx=0;xx<20;xx++)if(xx<3||xx>=17||yy>=12&&yy<=15)b[(40+y*85+yy)*w+40+x*85+xx]=20;
 const png=await sharp(b,{raw:{width:w,height:w,channels:1}}).png().toBuffer(),r=await analyzeSurface(png,{view:'edge',purpose:'inscription'});flags(r);assert.deepEqual(r.budget_allocation.geometry,[32,32,32,32]);assert.deepEqual(fairShares(r.derivatives.map(d=>d.geometry.word_count)),[32,32,32,32]);
 for(const d of r.derivatives){validateGeometryCoverage(d.geometry,d.binding);const s=d.geometry.spatial_diagnostics;assert.equal(s.regions.length,32);assert.equal(s.known_omitted_count,32);assert.equal(s.unknown_coverage,false);assert.equal(s.regions_sha256,hash(s.regions));assert.equal(d.geometry.coverage_complete,false);assert.equal(d.geometry.status,'incomplete');}
 assert.equal(r.derivatives.reduce((n,d)=>n+d.geometry.words.length,0),128);assert.equal(r.derivatives.reduce((n,d)=>n+d.geometry.spatial_diagnostics.regions.length,0),128);
});
