import test from 'node:test';
import assert from 'node:assert/strict';
import {assessRadialCoverage,validateRadialCoverage,radialProposal,RADIAL_COVERAGE_LIMITS} from '../offline-recognition/radial-coverage.mjs';
import {validateBoundaryFragment,FRAGMENT_LIMITS} from '../offline-recognition/boundary-fragment.mjs';
import {makeBoundaryFixture,makeBoundaryFaceFixture,BOUNDARY_CONTEXTS} from '../offline-recognition/boundary-fixtures.mjs';
import {sha256} from '../offline-recognition/asset-integrity.mjs';
import {fragmentSourceMap} from '../offline-recognition/fragment-source-map.mjs';
import {analyzeSurface} from '../offline-recognition/surface-analysis.mjs';
const hash=v=>sha256(Buffer.from(JSON.stringify(v)));
for(const kind of BOUNDARY_CONTEXTS)for(const boundary of ['inner','outer'])test(kind+' at '+boundary+' retains exact ambiguous pixels and never classifies or reads text',async()=>{
 for(const turns of [0,1,2,3]){
  const s=await makeBoundaryFixture(kind,{boundary,turns}),before=sha256(s.gray),r=assessRadialCoverage(s.gray,s.width,s.height,s.mask,s.inner,s.outer);validateRadialCoverage(r);
  assert.equal(r.status,'uncertain');assert.equal(r.reason,'radial_small_boundary_support');assert.equal(r.scan_complete,false);assert.equal(r.proposed_band_accepted,false);assert.equal(r.unknown_coverage,true);
  const f=r.small_boundary_fragment;assert.equal(f.pixel_count,3);assert.equal(f.semantic_kind,'unknown');assert.equal(f.text,null);assert.deepEqual(f.samples.map(s=>[s.x,s.y]).sort(),s.truth.blocking_pixels.sort());assert.equal(f.input_gray_sha256,before);assert.equal(sha256(s.gray),before);assert.ok(Buffer.byteLength(JSON.stringify(f))<5000);
  for(const p of f.samples){const radius=Math.hypot((p.x+.5-200)/180,(p.y+.5-200)/180);assert.ok(Math.abs(radius-p.radius)<1e-12);assert.ok(Math.abs(p.distance_to_inner-(radius-.65))<1e-12);assert.ok(Math.abs(p.distance_to_outer-(.90-radius))<1e-12);assert.equal(p.intensity,s.gray[p.y*s.width+p.x]);assert.ok(p.residual_absolute>=8);}
 }
});
test('angle interval crosses zero without spuriously covering the full circumference',async()=>{const s=await makeBoundaryFixture('noise'),r=assessRadialCoverage(s.gray,400,400,s.mask,s.inner,s.outer),f=r.small_boundary_fragment;assert.equal(f.angular_interval.wraps_zero,true);assert.ok(f.angular_interval.span<.02);});
test('changed or rehashed inconsistent coordinates, contrast, semantics or support hashes are rejected',async()=>{
 const s=await makeBoundaryFixture('noise'),r=assessRadialCoverage(s.gray,400,400,s.mask,s.inner,s.outer);
 for(const edit of [f=>f.samples[0].x++,f=>f.samples[0].radius+=.1,f=>f.samples[0].residual_absolute++,f=>f.region[0]+=.01,f=>f.text='invented',f=>f.semantic_kind='noise',f=>f.input_gray_sha256='0'.repeat(64),f=>f.samples.push(f.samples[0])]){const e=structuredClone(r),f=e.small_boundary_fragment;edit(f);const {sha256:unused,...body}=f;f.sha256=hash(body);assert.throws(()=>validateBoundaryFragment(f,e));const {sha256:old,...whole}=e;e.sha256=hash(whole);assert.throws(()=>validateRadialCoverage(e));}
});
test('diagnostic maximum plus guard margin is explicitly NOT an accepted radial domain',()=>{
 const e=radialProposal(.653125,1.019989878544932+.008,.008);assert.equal(e.unclamped_band[1],1.027989878544932);assert.equal(e.within_safe_domain,false);assert.ok(e.overshoot_outer>.0579);assert.deepEqual(e.safe_domain,[.45,.97]);assert.equal(RADIAL_COVERAGE_LIMITS.safe_outer,.97);assert.equal(RADIAL_COVERAGE_LIMITS.probe_outer,1.02);
});
test('source mapping binds fragment, frame, EXIF and original without interpreting text',async()=>{
 const s=await makeBoundaryFixture('noise'),c=assessRadialCoverage(s.gray,400,400,s.mask,s.inner,s.outer),working={sha256:'a'.repeat(64),unmasked_grayscale_sha256:c.input_gray_sha256,source_region:[.1,.2,.6,.5]};
 for(let orientation=1;orientation<=8;orientation++){const m=fragmentSourceMap(c,working,orientation,'b'.repeat(64));assert.equal(m.fragment_sha256,c.small_boundary_fragment.sha256);assert.equal(m.coverage_sha256,c.sha256);assert.equal(m.unmasked_gray_sha256,c.input_gray_sha256);assert.ok(m.source_region.every(Number.isFinite));assert.ok(m.encoded_region.every(x=>x>=0&&x<=1));const {sha256:stored,...data}=m;assert.equal(stored,hash(data));}
 assert.deepEqual(FRAGMENT_LIMITS,{records:1,pixels:4});
});
test('full synthetic face API returns exact source fragment mapping and BLOCKED without starting readers',async()=>{
 const s=await makeBoundaryFaceFixture(),r=await analyzeSurface(s.png,{view:'obverse',purpose:'inscription'});assert.equal(r.reason,'radial_small_boundary_support');assert.equal(r.derivatives.length,0);assert.equal(r.outbound_transport_attempts,0);assert.equal(r.identity,null);assert.equal(r.valuation_allowed,false);assert.equal(r.passport_issuance_allowed,false);assert.equal(r.decision,'BLOCKED');assert.equal(r.processing_status,'PARTIAL');
 validateRadialCoverage(r.radial_band.stroke_coverage);assert.equal(r.radial_fragment_mapping.original_sha256,sha256(s.png));assert.equal(r.radial_fragment_mapping.fragment_sha256,r.radial_band.stroke_coverage.small_boundary_fragment.sha256);const expected=[97/800,399/800,2/800,2/800];assert.ok(r.radial_fragment_mapping.source_region.every((x,i)=>Math.abs(x-expected[i])<1e-12));
});
