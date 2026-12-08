import test from 'node:test';
import assert from 'node:assert/strict';
import {localizeDisk,LOCALIZER_LIMITS} from '../offline-recognition/coin-localizer.mjs';
import {localizeDisk as old} from '../offline-recognition/benchmarks/pr40-localizer.mjs';
import {regionDiskProposals,REGION_PROPOSAL_LIMITS} from '../offline-recognition/disk-proposals.mjs';
import {verifyCoinBoundary,validateCoinBoundary,BOUNDARY_LIMITS} from '../offline-recognition/boundary-verification.mjs';
import {runLocalization,LOCALIZATION_BUDGET} from '../offline-recognition/localization-runner.mjs';
import {makeContext} from '../offline-recognition/coin-region.mjs';
import {makeUsabilityScene,usabilitySpecs,BACKGROUNDS,CAPTURES} from '../offline-recognition/usability-fixtures.mjs';
import {inspectScene,verifyBenchmarkBaselines} from '../offline-recognition/usability-benchmark.mjs';
import {evaluateStages,summarizeStages} from '../offline-recognition/usability-metrics.mjs';
import {analyzeSurface} from '../offline-recognition/surface-analysis.mjs';
import {sha256} from '../offline-recognition/asset-integrity.mjs';
const specs=usabilitySpecs(),pick=(background,capture='even',content='central-text',variant=0)=>specs.find(s=>s.background===background&&s.capture===capture&&s.content===content&&s.kind==='single'&&s.variant===variant);
const hash=v=>sha256(Buffer.from(JSON.stringify(v)));
test('baseline comparison pins the exact canonical PR40 source, not a renamed current engine',()=>{assert.equal(Object.keys(verifyBenchmarkBaselines()).length,3);});
test('fixture inventory separates all 24 conditions, blank/text and 97 rejection controls',()=>{
 assert.equal(specs.length,241);assert.equal(new Set(specs.map(s=>s.id)).size,241);for(const b of BACKGROUNDS)for(const c of CAPTURES)assert.equal(specs.filter(s=>s.background===b&&s.capture===c).length,b==='wood'&&c==='even'?11:10);assert.equal(specs.filter(s=>s.kind!=='single').length,97);
});
test('a weak second disk supported at only ONE threshold must not be skipped to claim a unique coin',async()=>{
 const s=await makeUsabilityScene(specs.find(s=>s.kind==='multiple-weak')),c=await makeContext(s.bytes),p=regionDiskProposals(c.gray,c.width,c.height);assert.ok(p.proposals.some(p=>Math.hypot(p.x-425,p.y-75)<2&&p.level_support===1));const r=await runLocalization(c.gray,c.width,c.height);assert.equal(r.status,'uncertain');assert.equal(r.circle,null);assert.equal(r.reason,'multiple_disk_candidates');assert.equal(r.proposal_route,'multilevel_region_fallback');
});
test('already localized simple primary images retain exactly the PR40 circle and decisions',async()=>{
 for(const variant of [0,1]){const s=await makeUsabilityScene(pick('plain','even','central-text',variant)),c=await makeContext(s.bytes),a=old(c.gray,c.width,c.height),b=localizeDisk(c.gray,c.width,c.height);assert.equal(a.status,'localized');assert.equal(b.proposal_route,'primary_gradient');assert.deepEqual(b.circle,a.circle);}
});
for(const background of BACKGROUNDS)test('whole marked surface on '+background+' localizes correctly and preserves every visible stencil pixel',async()=>{
 const s=await makeUsabilityScene(pick(background)),before=sha256(s.bytes),r=await inspectScene(s);assert.equal(r.metrics.localization_correct,true);assert.equal(r.boundary.status,'consistent');assert.equal(r.band.status,'selected');assert.equal(r.metrics.complete_character_coverage,true);assert.equal(r.metrics.glyph_support.fully_covered_letters,6);assert.equal(r.metrics.unsafe_gate_completion,false);assert.equal(sha256(s.bytes),before);assert.equal(r.ocr_started,false);assert.equal(r.identity,null);
 assert.equal(r.boundary.input_gray_sha256,r.working.unmasked_grayscale_sha256);assert.equal(r.band.coverage_gray_sha256,r.working.unmasked_grayscale_sha256);
});
test('actual isolated fallback worker shares rather than increases coarse/refinement and process budgets',async()=>{
 const s=await makeUsabilityScene(pick('wood')),c=await makeContext(s.bytes),r=await runLocalization(c.gray,c.width,c.height);assert.equal(r.status,'localized');assert.equal(r.proposal_route,'multilevel_region_fallback');assert.ok(r.stats.coarse_circle_checks<=2048);assert.ok(r.stats.refinement_checks<=1000);assert.equal(LOCALIZATION_BUDGET.timeout_ms,3000);assert.equal(LOCALIZATION_BUDGET.old_space_mb,64);assert.equal(LOCALIZATION_BUDGET.semi_space_mb,8);assert.equal(LOCALIZER_LIMITS.max_proposals,64);assert.equal(r.outbound_transport_attempts,0);
});
test('more than 64 genuine region hypotheses never select an early prefix',()=>{
 const w=640,b=Buffer.alloc(w*w,30);for(let y=35;y<640;y+=62)for(let x=35;x<640;x+=62)for(let yy=y-19;yy<=y+19;yy++)for(let xx=x-19;xx<=x+19;xx++)if(yy>=0&&yy<w&&xx>=0&&xx<w&&Math.hypot(xx-x,yy-y)<=18)b[yy*w+xx]=220;
 const r=regionDiskProposals(b,w,w);assert.equal(r.overflow,true);assert.equal(r.proposals.length,64);assert.equal(r.stats.passes,30);assert.equal(REGION_PROPOSAL_LIMITS.pixels,409600);assert.throws(()=>regionDiskProposals(Buffer.alloc(10),640,640));
});
test('blank disks have null character coverage and no invented radial band, not failed localization',async()=>{
 const s=await makeUsabilityScene(pick('wood','even','blank')),r=await inspectScene(s);assert.equal(r.metrics.localization_correct,true);assert.equal(r.boundary.status,'consistent');assert.equal(r.band.reason,'radial_text_band_not_found');assert.equal(r.metrics.complete_character_coverage,null);assert.equal(r.metrics.glyph_support.band_fraction,null);assert.equal(r.metrics.blank_not_a_text_failure,true);
 const a=summarizeStages([{truth:s.truth,metrics:r.metrics}]);assert.equal(a.text_radial_completion.denominator,0);assert.equal(a.text_radial_completion.rate,null);assert.equal(a.blank_without_invented_text.rate,1);
});
test('genuine perimeter letters remain BLOCKED when their contrast halo connects to the rim',async()=>{
 const s=await makeUsabilityScene(pick('plain','even','perimeter-text')),before=sha256(s.bytes),r=await analyzeSurface(s.bytes,{view:'obverse',purpose:'inscription'});assert.equal(r.boundary_verification.pixel_suppression_allowed,false);assert.equal(r.radial_band.reason,'radial_support_outside_safe_domain');assert.equal(r.derivatives.length,0);assert.equal(r.radial_band.stroke_coverage.proposed_band_accepted,false);assert.equal(r.identity,null);assert.equal(r.decision,'BLOCKED');assert.equal(sha256(s.bytes),before);
 const c=r.radial_band.stroke_coverage;assert.equal(c.limits.safe_outer,.97);assert.ok(c.envelopes.some(e=>e.max_radius>.97));
});
test('independent source labels detect a forged selected band that clips one of two visible strokes',()=>{
 const support=new Uint8Array(100*100);support[50*100+80]=1;support[50*100+96]=2;
 const truth={width:100,height:100,expected_unique_disk:true,circles:[{x:50,y:50,r:50}],text_expected:true,requires_rejection:false},working={source_region:[0,0,1,1],derivation:{mask:{center:[.5,.5],radii:[.5,.5]}}};
 const r=evaluateStages(truth,support,{status:'localized',circle:{x:50,y:50,radius:50},reason:null},working,{status:'consistent',blocking_reasons:[]},{status:'selected',inner:.45,outer:.80});assert.equal(r.glyph_support.total,2);assert.equal(r.glyph_support.in_band,1);assert.equal(r.complete_character_coverage,false);assert.equal(r.unsafe_gate_completion,true);assert.equal(r.identity,null);
 const a=summarizeStages([{truth,metrics:r}]);assert.equal(a.radial_false_completion.rate,1);assert.equal(a.unsafe_gate_completion.numerator,1);
});
test('a dark closed competing ring remains ambiguous while harmless internal relief never erases source pixels',()=>{
 const w=400,b=Buffer.alloc(w*w,30),mask={center:[.5,.5],radii:[.375,.375]};for(let y=0;y<w;y++)for(let x=0;x<w;x++){const r=Math.hypot(x+.5-200,y+.5-200)/150;if(r<=1)b[y*w+x]=r>.90&&r<.92?20:205;}
 const before=sha256(b),r=verifyCoinBoundary(b,w,w,mask);validateCoinBoundary(r);assert.equal(r.status,'uncertain');assert.ok(r.blocking_reasons.includes('boundary_competing_closed_contour'));assert.equal(r.pixel_suppression_allowed,false);assert.equal(sha256(b),before);assert.equal(BOUNDARY_LIMITS.max_fit_error,.012);
});
test('rehashed crossing, reference, sampling footprint, corridor and omission mutations are rejected',async()=>{
 const s=await makeUsabilityScene(pick('carpet')),r=await inspectScene(s),b=r.boundary;
 for(const edit of [v=>v.rays[0].transitions[0].intensity_bracket[0]++,v=>v.rays[0].reference_inside++,v=>v.sampling.used_for_ocr=true,v=>v.boundary_corridor[0]=.95,v=>v.rays[0].omitted_radial_bounds=[.88,1.04],v=>v.geometric_check.fit.radius+=.01]){const e=structuredClone(b);edit(e);const {sha256:unused,...body}=e;e.sha256=hash(body);assert.throws(()=>validateCoinBoundary(e),/boundary_integrity_failed/);}
});
test('phone variants are deterministic local encodings with unchanged source coordinate dimensions',async()=>{
 for(const capture of ['phone-jpeg','dim-phone']){const spec=pick('textured-table',capture),a=await makeUsabilityScene(spec),b=await makeUsabilityScene(spec);assert.equal(sha256(a.bytes),sha256(b.bytes));assert.notEqual(sha256(a.bytes),sha256(a.png));assert.equal(a.truth.capture_is_emulated_not_measured_phone_data,true);assert.equal(a.support.length,480*360);assert.deepEqual(a.support,b.support);}
});
