import test from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import {sha256} from '../offline-recognition/asset-integrity.mjs';
import {analyzeSurface,validateSurfaceRaw} from '../offline-recognition/surface-analysis.mjs';
import {boundedRaw} from '../offline-recognition/observations.mjs';
import {SURFACE_LIMITS,validateSurfaceOptions,polarSpecs,mapUV,unwrap,mappedRegion,flattenRelief,makeDerivatives} from '../offline-recognition/surface-transforms.mjs';
const integration=process.env.NUMIS_OCR_INTEGRATION==='1';
const base={original_sha256:'a'.repeat(64),frame_sha256:'b'.repeat(64),source_region:[.1,.2,.6,.5],orientation:1};
function flags(r){assert.equal(r.identity,null);assert.equal(r.year,null);assert.equal(r.denomination,null);assert.equal(r.decision,'BLOCKED');assert.equal(r.processing_status,'PARTIAL');assert.equal(r.valuation_allowed,false);assert.equal(r.passport_issuance_allowed,false);assert.equal(r.accuracy,'NOT_MEASURED');}
test('capture routing accepts five declared views and rejects textual hints or arbitrary parameters',()=>{
 for(const view of ['obverse','reverse','detail','edge','unknown'])assert.equal(validateSurfaceOptions({view,purpose:'inscription'}).view,view);
 for(const o of [{view:'detail',purpose:'numerals',expected_year:'1987'},{view:'detail',purpose:'numerals',text:'MK'},{view:'detail',purpose:'numerals',region:[.9,0,.2,1]},{view:'obverse',purpose:'inscription',region:[0,0,1,1]},{view:'wrong',purpose:'numerals'}])assert.throws(()=>validateSurfaceOptions(o));
});
test('polar pixel centres have an explicit inverse mapping for both radial directions',()=>{
 const specs=polarSpecs(200,200,{center:[.5,.5],radii:[.45,.45]});assert.equal(specs.length,4);
 for(const s of specs){const spec={...s,source_width:200,source_height:200},[x,y]=mapUV(.5,.5,spec);assert.ok(Math.abs(Math.hypot(x-.5,y-.5)-.45*.78)<1e-10);}
 const a={...specs[0],source_width:200,source_height:200},b={...specs[1],source_width:200,source_height:200};for(const [u,v] of [[.1,.2],[.8,.7]]){const p=mapUV(u,v,a),q=mapUV(1-u,1-v,b);assert.ok(p.every((n,i)=>Math.abs(n-q[i])<1e-12));}
});
test('inverse remapping is deterministic, bounded and does not mutate its source',()=>{
 const gray=Buffer.alloc(200*200);for(let y=0;y<200;y++)for(let x=0;x<200;x++)gray[y*200+x]=x;const hash=sha256(gray),s=polarSpecs(200,200,{center:[.5,.5],radii:[.45,.45]})[0],a=unwrap(gray,200,200,s),b=unwrap(gray,200,200,s);assert.ok(a.equals(b));assert.equal(sha256(gray),hash);assert.equal(a.length,s.width*s.height);assert.ok(s.width<=1600&&s.height<=1600);
 assert.throws(()=>unwrap(gray,200,200,{...s,width:1601}));assert.throws(()=>unwrap(Buffer.alloc(2),200,200,s));
});
test('polar boxes retain a nonlinear boundary and exact parameters instead of a misleading rectangle',()=>{
 const transform={...polarSpecs(200,200,{center:[.5,.5],radii:[.45,.45]})[0],source_width:200,source_height:200},m=mappedRegion([.1,.2,.5,.5],{...base,transform});assert.equal(m.source_polygon.length,34);assert.equal(m.source_mapping.transform.kind,'polar');assert.ok(m.source_polygon.every(p=>p.every(v=>v>=0&&v<=1)));assert.equal(m.encoded_polygon.length,34);
});
test('rotation maps and EXIF source binding preserve the selected region',()=>{
 const expected=[[.2,.3],[.3,.8],[.8,.7],[.7,.2]];for(let turns=0;turns<4;turns++)mapUV(.2,.3,{kind:'rotation',turns}).forEach((v,i)=>assert.ok(Math.abs(v-expected[turns][i])<1e-12));
 for(let orientation=1;orientation<=8;orientation++){const m=mappedRegion([.1,.2,.3,.4],{...base,orientation,transform:{kind:'rotation',turns:1}});assert.ok(m.encoded_polygon.every(p=>p.every(v=>v>=0&&v<=1)));}
});
test('local relief normalization suppresses broad illumination without adding digits',async()=>{
 const w=160,h=100,gray=Buffer.alloc(w*h);for(let y=0;y<h;y++)for(let x=0;x<w;x++)gray[y*w+x]=50+x;const hash=sha256(gray),out=await flattenRelief(gray,w,h);assert.equal(sha256(gray),hash);assert.equal(out.length,gray.length);const middle=[];for(let y=10;y<h-10;y++)for(let x=10;x<w-10;x++)middle.push(out[y*w+x]);assert.ok(Math.max(...middle)-Math.min(...middle)<8);
});
test('all four derivatives bind their own pixels, normalization and original hash',async()=>{
 const gray=Buffer.alloc(200*120,128),d=await makeDerivatives(gray,200,120,base);assert.equal(d.length,4);for(const v of d){assert.equal(v.gray.length,v.width*v.height);assert.equal(v.verification_gray.length,v.width*v.height);assert.equal(v.binding.verification_gray_sha256,sha256(v.verification_gray));assert.equal(v.binding.original_sha256,base.original_sha256);assert.equal(v.binding.gray_sha256,sha256(v.gray));assert.equal(v.binding.png_sha256,sha256(v.png));assert.equal(v.binding.parent_gray_sha256,sha256(gray));assert.ok(v.width<=1600&&v.height<=1600);}assert.equal(SURFACE_LIMITS.words,128);
});
test('surface entry refuses paths, oversized inputs and invalid options before work',async()=>{
 for(const value of ['C:/private.jpg',{},Buffer.alloc(0),Buffer.alloc(10*1024*1024+1)])await assert.rejects(analyzeSurface(value,{view:'detail',purpose:'numerals'}));await assert.rejects(analyzeSurface(Buffer.from('x'),{view:'detail',purpose:'numerals',expected_year:'1987'}));
});
test('raw diagnostic hashes and byte budgets cannot be forged or silently truncated',()=>{
 const r=boundedRaw('synthetic TSV data');validateSurfaceRaw(r,16384);for(const change of [r=>r.prefix+='x',r=>r.sha256='0'.repeat(64),r=>r.prefix_bytes++,r=>r.complete=false]){const c=structuredClone(r);change(c);assert.throws(()=>validateSurfaceRaw(c,16384),/surface_raw_integrity_failed/);}assert.throws(()=>validateSurfaceRaw(r,1),/surface_raw_integrity_failed/);
});
test('surface decoder preserves the prior animated and malformed input guards',async()=>{
 const {makeAnimatedPng}=await import('../offline-recognition/fixtures.mjs');await assert.rejects(analyzeSurface(makeAnimatedPng(),{view:'unknown',purpose:'inscription'}),/image_animated_forbidden/);await assert.rejects(analyzeSurface(Buffer.from('not an image'),{view:'detail',purpose:'numerals'}));
});
test('unknown view requests classification rather than inventing a circle or OCR result',async()=>{
 const png=await sharp({create:{width:100,height:50,channels:3,background:'white'}}).png().toBuffer(),r=await analyzeSurface(png,{view:'unknown',purpose:'inscription'});flags(r);assert.equal(r.reason,'capture_view_required');assert.deepEqual(r.derivatives,[]);
});
test('actual polar OCR and independent geometry run only on generated curved text',{skip:!integration,timeout:60000},async()=>{
 const {makeSurfaceFixture}=await import('../offline-recognition/surface-fixtures.mjs'),image=await makeSurfaceFixture('arc'),r=await analyzeSurface(image,{view:'obverse',purpose:'inscription'});flags(r);assert.equal(r.localization.status,'localized');assert.equal(r.derivatives.length,4);assert.ok(r.derivatives.some(d=>d.ocr.words.some(w=>w.text.includes('TEST'))));assert.equal(r.input_sha256,sha256(image));assert.equal(r.evidence_accounting.independent_evidence,0);assert.ok(r.derivatives.every(d=>d.geometry!==null));
});
test('actual numeral details cover illumination, reversal, rotation, incomplete and competing literals',{skip:!integration,timeout:240000},async t=>{
 const {makeSurfaceFixture}=await import('../offline-recognition/surface-fixtures.mjs');for(const kind of ['plain','relief-left','relief-right','relief-top','rotated','incomplete','competing','blank'])await t.test(kind,async()=>{
  const r=await analyzeSurface(await makeSurfaceFixture(kind),{view:'detail',purpose:'numerals'});flags(r);assert.equal(r.derivatives.length,4);assert.ok(r.derivatives.reduce((n,d)=>n+d.ocr.words.length,0)<=128);assert.ok(r.derivatives.every(d=>d.binding.transform.kind==='rotation'&&d.geometry!==null));if(kind==='plain')assert.ok(r.derivatives.some(d=>d.ocr.words.some(w=>w.text==='1987')));if(kind==='blank')assert.ok(r.derivatives.every(d=>d.literal_four_digit_candidates.length===0));
 });
});
test('edge text is processed without a circular boundary and never interpreted as a year',{skip:!integration,timeout:60000},async()=>{
 const {makeSurfaceFixture}=await import('../offline-recognition/surface-fixtures.mjs'),r=await analyzeSurface(await makeSurfaceFixture('edge'),{view:'edge',purpose:'inscription'});flags(r);assert.equal(r.localization,undefined);assert.equal(r.derivatives.length,4);assert.ok(r.derivatives.every(d=>d.literal_four_digit_candidates.length===0));assert.ok(r.derivatives.some(d=>d.ocr.words.length));
});
