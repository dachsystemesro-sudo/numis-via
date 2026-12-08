import test from 'node:test';
import assert from 'node:assert/strict';
import {verifyCoinBoundary,validateCoinBoundary,BOUNDARY_LIMITS} from '../offline-recognition/boundary-verification.mjs';
import {makeBoundaryScene,BOUNDARY_SCENES} from '../offline-recognition/boundary-verification-fixtures.mjs';
import {assessRadialCoverage,RADIAL_COVERAGE_LIMITS} from '../offline-recognition/radial-coverage.mjs';
import {sha256} from '../offline-recognition/asset-integrity.mjs';
import {analyzeSurface,validateBoundaryBinding} from '../offline-recognition/surface-analysis.mjs';
const hash=v=>sha256(Buffer.from(JSON.stringify(v)));
for(const kind of BOUNDARY_SCENES)test('independent boundary profiles: '+kind,async()=>{
 for(const turns of [0,1,2,3])for(const dark of [false,true]){
  const s=await makeBoundaryScene(kind,{turns,dark}),before=sha256(s.gray),r=verifyCoinBoundary(s.gray,s.width,s.height,s.mask);validateCoinBoundary(r);
  assert.equal(sha256(s.gray),before);assert.equal(r.input_gray_sha256,before);assert.equal(r.text,null);assert.equal(r.semantic_kind,'unknown');assert.equal(r.pixel_suppression_allowed,false);assert.equal(r.proposal_adjusted,false);assert.equal(r.independent_photographic_evidence,false);assert.equal(r.rays.length,96);
  if(['clean','rough-background','vertical-near','rim','weak-letters','perimeter-sign'].includes(kind))assert.equal(r.status,'consistent',JSON.stringify(r.blocking_reasons));
  else assert.equal(r.status,'uncertain',kind);
  assert.ok(JSON.stringify(r).length<100000);assert.ok(r.rays.every(a=>a.transitions.length<=3));
  for(const a of r.rays)for(const p of a.transitions)assert.ok(Math.abs(Math.hypot(...p.proposal_xy)-p.radius)<1e-12);
 }
});
test('faint and one-pixel genuine signs remain unchanged and unsafe support still blocks',async()=>{
 for(const kind of ['weak-letters','perimeter-sign']){
  const s=await makeBoundaryScene(kind),before=Buffer.from(s.gray),b=verifyCoinBoundary(s.gray,400,400,s.mask),r=assessRadialCoverage(s.gray,400,400,s.mask,.65,.97);
  assert.equal(b.status,'consistent');assert.deepEqual(s.gray,before);assert.ok(s.truth.sign_pixels.length>0);assert.equal(r.status,'uncertain');assert.equal(r.proposed_band_accepted,false);assert.equal(RADIAL_COVERAGE_LIMITS.safe_outer,.97);
  if(kind==='perimeter-sign'){assert.equal(r.reason,'radial_support_outside_safe_domain');for(const [x,y] of s.truth.sign_pixels)assert.ok(r.envelopes.some(e=>x/400>=e.region[0]&&y/400>=e.region[1]&&x/400<e.region[0]+e.region[2]&&y/400<e.region[1]+e.region[3]));}
 }
});
test('wrong circle proposals are not silently refitted or granted authority to suppress pixels',async()=>{
 const s=await makeBoundaryScene('clean');for(const mask of [{center:[.53,.5],radii:[.375,.375]},{center:[.5,.5],radii:[.35,.35]}]){const r=verifyCoinBoundary(s.gray,400,400,mask);assert.equal(r.status,'uncertain');assert.equal(r.proposal_adjusted,false);}
});
test('geometric fit matches independent forward circle truth rather than merely its own hash',async()=>{
 for(const turns of [0,1,2,3])for(const dark of [false,true]){
  const s=await makeBoundaryScene('clean',{turns,dark}),r=verifyCoinBoundary(s.gray,400,400,s.mask),fit=r.geometric_check.fit;
  assert.equal(r.geometric_check.status,'consistent');assert.ok(Math.abs(fit.center[0]*150)<1.5);assert.ok(Math.abs(fit.center[1]*150)<1.5);assert.ok(Math.abs(fit.radius*150-s.truth.circle.radius)<2);
  // Source circle was forward-painted independently at radius 150. Every
  // diagnostic point must lie in its subpixel discretization neighbourhood.
  for(const a of r.rays)for(const p of a.transitions)assert.ok(Math.abs(Math.hypot(p.pixel_xy[0]-200,p.pixel_xy[1]-200)-150)<3);
 }
});
test('changed AND rehashed coordinate, fit, contrast, status or policy data are rejected',async()=>{
 const s=await makeBoundaryScene('clean'),r=verifyCoinBoundary(s.gray,400,400,s.mask);
 for(const edit of [v=>v.rays[0].transitions[0].pixel_xy[0]++,v=>v.rays[0].transitions[0].contrast++,v=>v.geometric_check.fit.radius+=.01,v=>v.status='uncertain',v=>v.safe_radial_maximum=1.03,v=>v.pixel_suppression_allowed=true,v=>v.text='guessed']){const e=structuredClone(r);edit(e);const {sha256:unused,...body}=e;e.sha256=hash(body);assert.throws(()=>validateCoinBoundary(e),/boundary_integrity_failed/);}
});
test('input, scan and output budgets stay bounded on a maximum-size alternating adversary',()=>{
 assert.deepEqual([BOUNDARY_LIMITS.rays,BOUNDARY_LIMITS.steps,BOUNDARY_LIMITS.transitions_per_ray],[96,97,3]);
 const b=Buffer.alloc(1600*1600);for(let i=0;i<b.length;i++)b[i]=(Math.floor(i/1600)+i%1600)%2?255:0;
 const r=verifyCoinBoundary(b,1600,1600,{center:[.5,.5],radii:[.49,.49]});validateCoinBoundary(r);assert.equal(r.status,'uncertain');assert.ok(JSON.stringify(r).length<100000);
 for(const args of [[Buffer.alloc(10),400,400,{center:[.5,.5],radii:[.4,.4]}],[b,1601,1600,{center:[.5,.5],radii:[.4,.4]}],[Buffer.alloc(400*400),400,400,{center:[.5,.5],radii:[NaN,.4]}]])assert.throws(()=>verifyCoinBoundary(...args),/boundary_input_invalid/);
});
test('surface API blocks ambiguous synthetic boundary BEFORE OCR and binds original / frame / raw grey',async()=>{
 const s=await makeBoundaryScene('damaged-edge'),r=await analyzeSurface(s.png,{view:'obverse',purpose:'inscription'});
 assert.equal(r.reason,'coin_boundary_unverified');assert.equal(r.derivatives.length,0);assert.equal(r.identity,null);assert.equal(r.year,null);assert.equal(r.valuation_allowed,false);assert.equal(r.passport_issuance_allowed,false);assert.equal(r.decision,'BLOCKED');assert.equal(r.outbound_transport_attempts,0);
 validateCoinBoundary(r.boundary_verification);assert.equal(r.boundary_binding.original_sha256,sha256(s.png));assert.equal(r.boundary_binding.unmasked_gray_sha256,r.face_derivation.unmasked_grayscale_sha256);assert.equal(r.boundary_binding.boundary_sha256,r.boundary_verification.sha256);assert.ok(r.radial_band); // diagnostics preserved, uncertainty never suppressed
 for(const edit of [v=>delete v.boundary_verification,v=>delete v.face_derivation,v=>v.boundary_binding.original_sha256='0'.repeat(64),v=>v.boundary_binding.source_region[0]+=.01,v=>v.derivatives.push({binding:{}}),v=>v.reason='experimental_derivatives_require_review']){const bad=structuredClone(r);edit(bad);assert.throws(()=>validateBoundaryBinding(bad));}
});
