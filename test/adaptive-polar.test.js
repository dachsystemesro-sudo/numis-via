import test from 'node:test';
import assert from 'node:assert/strict';
import {sha256} from '../offline-recognition/asset-integrity.mjs';
import {fairShares,selectRadialBand,annotateSeams,POLAR_POLICY,validateRadialSelection} from '../offline-recognition/polar-planning.mjs';
import {polarSpecs,mapUV,reliefNormalization} from '../offline-recognition/surface-transforms.mjs';
import {analyzeSurface} from '../offline-recognition/surface-analysis.mjs';
const integration=process.env.NUMIS_OCR_INTEGRATION==='1',mask={center:[.5,.5],radii:[.45,.45]};
function flags(r){assert.equal(r.decision,'BLOCKED');assert.equal(r.processing_status,'PARTIAL');assert.equal(r.identity,null);assert.equal(r.year,null);assert.equal(r.valuation_allowed,false);assert.equal(r.passport_issuance_allowed,false);assert.equal(r.accuracy,'NOT_MEASURED');}
function rings(bands){const w=400,h=400,b=Buffer.alloc(w*h,220);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const dx=x-200,dy=y-200,r=Math.hypot(dx,dy)/180,a=Math.atan2(dy,dx);if(bands.some(c=>Math.abs(r-c)<.035)&&Math.sin(a*24)>.25)b[y*w+x]=35;}return b;}
test('fair geometry allocation retains the final band under the unchanged global budget',()=>{
 assert.deepEqual(fairShares([52,53,23,25]),[40,40,23,25]);assert.deepEqual(fairShares([128,128,128,128]),[32,32,32,32]);assert.deepEqual(fairShares([0,2,128,128]),[0,2,63,63]);assert.deepEqual(fairShares([2,3,4,5]),[2,3,4,5]);assert.throws(()=>fairShares([1,2],129));
});
test('quota saturation, empty bands and permutation preserve fairness and deterministic totals',()=>{
 for(let i=0;i<60;i++){const counts=[i,i*3%129,i*7%129,i*11%129],q=fairShares(counts);assert.equal(q.reduce((a,b)=>a+b,0),Math.min(128,counts.reduce((a,b)=>a+b,0)));assert.ok(q.every((v,j)=>v<=counts[j]));const active=q.filter((v,j)=>v<counts[j]);if(active.length)assert.ok(Math.max(...active)-Math.min(...active)<=1);assert.deepEqual(q,fairShares(counts));}
});
test('image-only band selection follows radial location and binds its signal profile',()=>{
 for(const radius of [.55,.72,.88]){const image=rings([radius]),hash=sha256(image),r=selectRadialBand(image,400,400,mask);assert.equal(r.status,'selected');assert.ok(r.inner<radius&&r.outer>radius);assert.equal(r.input_gray_sha256,hash);assert.equal(sha256(image),hash);assert.equal(r.profile_sha256,sha256(Buffer.from(JSON.stringify(r.profile))));}
});
test('uniform rims and competing radial rings cannot masquerade as an unambiguous text band',()=>{
 const image=Buffer.alloc(400*400,128),empty=selectRadialBand(image,400,400,mask);assert.equal(empty.status,'uncertain');assert.equal(empty.inner,null);
 const multiple=selectRadialBand(rings([.56,.86]),400,400,mask);assert.equal(multiple.status,'uncertain');assert.equal(multiple.reason,'multiple_radial_text_bands');
 assert.throws(()=>selectRadialBand(Buffer.alloc(2),400,400,mask));
});
test('seam phase is selected from image gaps without an OCR string',()=>{
 const b=rings([.75]);for(let y=0;y<400;y++)for(let x=0;x<400;x++){const a=Math.atan2(y-200,x-200);if(Math.abs(Math.sin(a))>.35)b[y*400+x]=220;}const r=selectRadialBand(b,400,400,mask);assert.equal(r.status,'selected');assert.ok(Math.abs(Math.sin(r.phase))>.4);assert.match(r.selection_sha256,/^[a-f0-9]{64}$/);assert.equal(r.angular_profile.length,256);
});
test('radial plan hashes reject a changed phase or profile',()=>{
 const s=selectRadialBand(rings([.75]),400,400,mask);assert.equal(validateRadialSelection(s),true);for(const edit of [r=>r.phase+=.01,r=>r.profile[0].energy++,r=>r.angular_profile[0]++,r=>r.outer=1.1]){const r=structuredClone(s);edit(r);assert.throws(()=>validateRadialSelection(r),/radial_integrity_failed/);}
});
test('overlapped strips contain complete words straddling either old seam in both reading directions',()=>{
 const specs=polarSpecs(400,400,mask);for(const seam of [0,Math.PI])for(const direction of [1,-1]){
  const candidates=specs.filter(s=>s.direction===direction);let found=false;for(const s of candidates)for(const shift of [-2*Math.PI,0,2*Math.PI]){const a=(seam-.20+shift-s.start)/(s.direction*s.sweep),b=(seam+.20+shift-s.start)/(s.direction*s.sweep);if(Math.min(a,b)>.001&&Math.max(a,b)<.999)found=true;}assert.ok(found);
 }assert.equal(specs.length,4);assert.ok(specs.every(s=>s.width<=1600));assert.equal(POLAR_POLICY.overlap_radians,Math.PI/9);
});
test('paired polar directions preserve spatial order without reversing literal characters',()=>{
 const specs=polarSpecs(400,400,mask),a={...specs[0],source_width:400,source_height:400},b={...specs[1],source_width:400,source_height:400};for(const [u,v] of [[.2,.3],[.9,.8]]){const p=mapUV(u,v,a),q=mapUV(1-u,1-v,b);assert.ok(p.every((n,i)=>Math.abs(n-q[i])<1e-12));}
});
test('seam diagnostics retain raw alternatives, reject clipped fragments and never join strings',()=>{
 const specs=polarSpecs(400,400,mask),derivatives=specs.map((t,id)=>({id,binding:{transform:t,width:t.width,height:t.height},ocr:{words:[{text:'XKTM',region:[.3,.3,.2,.3]}]}}));derivatives[0].ocr.words.push({text:'XI',region:[0,.2,.03,.3]});const r=annotateSeams(derivatives);assert.equal(r.joining_fragments_allowed,false);assert.equal(derivatives[0].ocr.words[1].seam.clipped_by_strip,true);assert.ok(!r.reading_paths.clockwise.some(w=>w.literal==='XI'));assert.ok(derivatives.every(d=>d.ocr.words[0].text==='XKTM'));assert.ok(r.overlap_hypotheses.every(h=>h.independent_evidence===false));
});
test('both bright and dark thin relief lines remain available with separate polarity hashes',async()=>{
 const w=160,h=100,b=Buffer.alloc(w*h,128);for(let y=15;y<85;y++){b[y*w+50]=240;b[y*w+110]=15;}const hash=sha256(b),r=await reliefNormalization(b,w,h);assert.ok(r.pixels[50*w+50]<200);assert.ok(r.pixels[50*w+110]<200);assert.equal(r.evidence.dark_plane_sha256,sha256(r.dark));assert.equal(r.evidence.light_plane_sha256,sha256(r.light));assert.equal(sha256(b),hash);
});
test('generated typefaces, seam placement, wear and lighting remain bounded and fail closed',{skip:!integration,timeout:180000},async t=>{
 const {ADAPTIVE_CASES,makeAdaptiveFixture}=await import('../offline-recognition/adaptive-fixtures.mjs');for(const fixture of ADAPTIVE_CASES)await t.test(fixture.id,async()=>{
  const image=await makeAdaptiveFixture(fixture.id),r=await analyzeSurface(image,{view:'obverse',purpose:'inscription'});flags(r);assert.equal(r.input_sha256,sha256(image));assert.equal(r.outbound_transport_attempts,0);
  // The new boundary opponent must not discard a second transition (e.g. a
  // raised rim or a genuine serif near the perimeter) to force OCR coverage.
  if(['serif-wear','relief-left','relief-right','relief-diagonal'].includes(fixture.id)){assert.equal(r.reason,'coin_boundary_unverified');assert.deepEqual(r.boundary_verification.blocking_reasons,['boundary_competing_transitions','boundary_geometric_disagreement']);assert.equal(r.derivatives.length,0);assert.ok(r.boundary_verification.rays.some(a=>a.candidate_count>1));return;}
  assert.equal(r.derivatives.length,4);assert.equal(r.radial_band.status,'selected');assert.ok(r.derivatives.every(d=>d.binding.transform.sweep>Math.PI));const counts=r.derivatives.map(d=>d.geometry.word_count),quota=fairShares(counts);assert.deepEqual(r.budget_allocation.geometry,quota);assert.deepEqual(r.derivatives.map(d=>d.geometry.words.length),quota);assert.ok(r.derivatives.reduce((n,d)=>n+d.geometry.words.length,0)<=128);assert.equal(r.seam_analysis.joining_fragments_allowed,false);
 });
});
