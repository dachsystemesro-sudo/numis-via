// Evaluation-only ground truth access. Never imported by any runtime job.
export function evaluateStages(truth,support,localization,working,boundary,band){
 const {width:w,height:h}=truth,l=localization,c=l.circle;
 const located=l.status==='localized',expected=truth.expected_unique_disk,target=expected?truth.circles[0]:null;
 // Context preserves aspect ratio, bounded at 640; benchmark inputs <= 640.
 const centerError=located&&target?Math.hypot(c.x-target.x,c.y-target.y):null,radiusError=located&&target?Math.abs(c.radius-target.r):null;
 const localizationCorrect=located&&expected&&centerError<=3&&radiusError<=3;
 const [tx,ty,sx,sy]=working?.source_region??[0,0,1,1],m=working?.derivation.mask;
 let total=0,inMask=0,inBand=0;const letters=Array.from({length:6},()=>({total:0,in_mask:0,in_band:0}));
 for(let i=0;i<support.length;i++)if(support[i]){
  total++;const label=letters[support[i]-1];label.total++;
  if(!m)continue;const x=(i%w+.5)/w,y=(Math.floor(i/w)+.5)/h,rx=((x-tx)/sx-m.center[0])/m.radii[0],ry=((y-ty)/sy-m.center[1])/m.radii[1],r=Math.hypot(rx,ry);
  if(r<=1){inMask++;label.in_mask++;}if(band?.status==='selected'&&r>=band.inner&&r<=band.outer){inBand++;label.in_band++;}
 }
 const boundaryConsistent=boundary?.status==='consistent',boundaryTruthCorrect=located&&expected&&centerError+radiusError<=3;
 const selected=band?.status==='selected',fullCoverage=total>0&&inBand===total;
 const invalidAcceptance=located&&!localizationCorrect;
 return {expected_unique_disk:expected,localized:located,localization_correct:localizationCorrect,localization_reason:l.reason,proposal_route:l.proposal_route??'baseline_gradient',center_error_pixels:centerError,radius_error_pixels:radiusError,boundary_status:boundary?.status??'not_run',boundary_geometry_truth_correct:boundaryTruthCorrect,boundary_false_consistency:boundaryConsistent&&!boundaryTruthCorrect,boundary_reasons:boundary?.blocking_reasons??[],radial_status:band?.status??'not_run',radial_reason:band?.reason??null,text_expectation:truth.text_expected?'visible_stencil_support':'no_visible_text',glyph_support:{total,in_mask:inMask,in_band:inBand,mask_fraction:total?inMask/total:null,band_fraction:total&&selected?inBand/total:null,fully_covered_letters:letters.filter(a=>a.total&&a.in_band===a.total).length,letters},radial_completion:selected,end_to_end_gate_completion:boundaryConsistent&&selected,complete_character_coverage:total?fullCoverage:null,safe_rejection:truth.requires_rejection&&!(boundaryConsistent&&selected),localization_false_acceptance:invalidAcceptance,unsafe_gate_completion:boundaryConsistent&&selected&&(truth.requires_rejection||!localizationCorrect||!boundaryTruthCorrect||total>0&&!fullCoverage),blank_not_a_text_failure:!truth.text_expected&&band?.reason==='radial_text_band_not_found',decision:'BLOCKED',identity:null};
}
const rate=(n,d)=>({numerator:n,denominator:d,rate:d?n/d:null});
export function summarizeStages(records){
 const expected=records.filter(r=>r.metrics.expected_unique_disk),localized=records.filter(r=>r.metrics.localized),boundaryRun=records.filter(r=>r.metrics.boundary_status!=='not_run'),text=records.filter(r=>r.metrics.glyph_support.total>0&&!r.truth.requires_rejection),selected=records.filter(r=>r.metrics.glyph_support.total>0&&r.metrics.radial_completion),reject=records.filter(r=>r.truth.requires_rejection),blank=records.filter(r=>!r.truth.text_expected);
 const invalid=records.filter(r=>!r.metrics.expected_unique_disk);
 return {cases:records.length,localization_success:rate(expected.filter(r=>r.metrics.localization_correct).length,expected.length),localization_false_rejection:rate(expected.filter(r=>!r.metrics.localization_correct).length,expected.length),localization_false_acceptance:rate(localized.filter(r=>r.metrics.localization_false_acceptance).length,localized.length),invalid_scene_localization:rate(invalid.filter(r=>r.metrics.localized).length,invalid.length),boundary_consistency:rate(boundaryRun.filter(r=>r.metrics.boundary_status==='consistent').length,boundaryRun.length),boundary_false_consistency:rate(boundaryRun.filter(r=>r.metrics.boundary_false_consistency).length,boundaryRun.filter(r=>r.metrics.boundary_status==='consistent').length),complete_character_coverage_among_radial_completions:rate(selected.filter(r=>r.metrics.complete_character_coverage).length,selected.length),radial_false_completion:rate(selected.filter(r=>!r.metrics.complete_character_coverage).length,selected.length),text_radial_completion:rate(text.filter(r=>r.metrics.radial_completion).length,text.length),end_to_end_text_completion:rate(text.filter(r=>r.metrics.end_to_end_gate_completion).length,text.length),safe_rejection:rate(reject.filter(r=>r.metrics.safe_rejection).length,reject.length),unsafe_gate_completion:rate(records.filter(r=>r.metrics.unsafe_gate_completion).length,records.length),blank_without_invented_text:rate(blank.filter(r=>!r.metrics.radial_completion).length,blank.length),interpretation:'synthetic_geometric_stage_metrics_not_OCR_accuracy_or_identity_acceptance'};
}
export function groupedStages(records){
 const groups={};for(const r of records){const key=r.truth.spec.background+' / '+r.truth.spec.capture;(groups[key]??=[]).push(r);}return Object.fromEntries(Object.entries(groups).map(([k,v])=>[k,summarizeStages(v)]));
}
