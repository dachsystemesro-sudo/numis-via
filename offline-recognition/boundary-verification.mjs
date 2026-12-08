import {sha256} from './asset-integrity.mjs';
// Separate from gradient voting AND radial character-component extraction.
// A proposed disk is a hypothesis; grey-level transitions must corroborate it.
// These are algorithm checks on ONE photograph, never independent photographs.
export const BOUNDARY_LIMITS=Object.freeze({pixels:1600*1600,rays:96,steps:97,transitions_per_ray:3,half_window_pixels:2,min_contrast:24,min_radius:.88,max_radius:1.04,max_fit_error:.012,max_proposal_error:.02,max_radius_spread:.025});
const hash=v=>sha256(Buffer.from(JSON.stringify(v))),TAU=2*Math.PI;
const median=a=>a.length?[...a].sort((a,b)=>a-b)[Math.floor(a.length/2)]:null;
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function fitCircle(points){
 // Algebraic circle fit in proposal-normalized coordinates. No gradient votes,
 // text, font, year or catalogue input is used; every ray must be supported.
 const a=Array.from({length:3},()=>[0,0,0,0]);
 for(const [x,y] of points){const q=[x,y,1],z=-(x*x+y*y);for(let i=0;i<3;i++){for(let j=0;j<3;j++)a[i][j]+=q[i]*q[j];a[i][3]+=q[i]*z;}}
 for(let c=0;c<3;c++){let k=c;for(let i=c+1;i<3;i++)if(Math.abs(a[i][c])>Math.abs(a[k][c]))k=i;[a[c],a[k]]=[a[k],a[c]];if(Math.abs(a[c][c])<1e-10)return null;const t=a[c][c];for(let j=c;j<4;j++)a[c][j]/=t;for(let i=0;i<3;i++)if(i!==c){const f=a[i][c];for(let j=c;j<4;j++)a[i][j]-=f*a[c][j];}}
 const x=-a[0][3]/2,y=-a[1][3]/2,r2=x*x+y*y-a[2][3];if(r2<=0)return null;const r=Math.sqrt(r2),errors=points.map(([xx,yy])=>Math.abs(Math.hypot(xx-x,yy-y)-r));
 return {center:[x,y],radius:r,max_error:Math.max(...errors),rms_error:Math.sqrt(errors.reduce((s,v)=>s+v*v,0)/errors.length)};
}
function summarize(rays){
 const L=BOUNDARY_LIMITS,reasons=[];
 if(rays.some(r=>r.scan_clipped))reasons.push('boundary_probe_clipped');
 if(rays.some(r=>r.candidate_count===0))reasons.push('boundary_image_support_missing');
 if(rays.some(r=>r.candidate_count>1))reasons.push('boundary_competing_transitions');
 if(rays.some(r=>r.diagnostic_truncated))reasons.push('boundary_transition_diagnostic_limit');
 const selected=rays.filter(r=>r.candidate_count===1).map(r=>r.transitions[0]);
 const polarity=selected.length?Math.max(selected.filter(p=>p.contrast>0).length,selected.filter(p=>p.contrast<0).length)/selected.length:0;
 if(polarity<1)reasons.push('boundary_polarity_disagreement');
 const radii=selected.map(t=>t.radius),spread=radii.length?Math.max(...radii)-Math.min(...radii):null;
 const fit=selected.length===L.rays?fitCircle(selected.map(p=>p.proposal_xy)):null;
 const centered=fit?selected.map(p=>Math.hypot(p.proposal_xy[0]-fit.center[0],p.proposal_xy[1]-fit.center[1])):[],centeredSpread=centered.length?Math.max(...centered)-Math.min(...centered):null;
 if(centeredSpread!==null&&centeredSpread>L.max_radius_spread)reasons.push('boundary_radius_disagreement');
 if(!fit||fit.max_error>L.max_fit_error||Math.hypot(...fit.center)>L.max_proposal_error||Math.abs(fit.radius-1)>L.max_proposal_error)reasons.push('boundary_geometric_disagreement');
 return {blocking_reasons:reasons,image_check:{method:'unmasked_median_step_profiles',supported_rays:selected.length,polarity_agreement:polarity,proposal_radius_spread:spread,centered_radius_spread:centeredSpread,status:reasons.some(x=>x!=='boundary_geometric_disagreement')?'uncertain':'consistent'},geometric_check:{method:'algebraic_circle_fit_of_image_transitions',fit,status:reasons.includes('boundary_geometric_disagreement')?'uncertain':'consistent'}};
}
export function verifyCoinBoundary(gray,w,h,mask){
 const L=BOUNDARY_LIMITS;
 if(!Buffer.isBuffer(gray)||!Number.isInteger(w)||!Number.isInteger(h)||w<24||h<24||w>1600||h>1600||gray.length!==w*h||gray.length>L.pixels||!mask||!Array.isArray(mask.center)||!Array.isArray(mask.radii)||mask.center.length!==2||mask.radii.length!==2||![...mask.center,...mask.radii].every(Number.isFinite)||mask.center.some(v=>v<=0||v>=1)||mask.radii.some(v=>v<=0||v>.5))throw Error('boundary_input_invalid');
 const cx=mask.center[0]*w,cy=mask.center[1]*h,rx=mask.radii[0]*w,ry=mask.radii[1]*h,scale=Math.min(rx,ry);
 if(scale<16)throw Error('boundary_input_invalid');
 const sample=(a,r)=>{const x=Math.floor(cx+rx*r*Math.cos(a)),y=Math.floor(cy+ry*r*Math.sin(a));return x<0||y<0||x>=w||y>=h?null:gray[y*w+x];};
 const rays=[];
 for(let i=0;i<L.rays;i++){
  const angle=TAU*i/L.rays,profile=[],runs=[];let clipped=false;
  for(let j=0;j<L.steps;j++){
   const radius=L.min_radius+(L.max_radius-L.min_radius)*j/(L.steps-1),inside=[],outside=[];
   for(let k=1;k<=L.half_window_pixels+1;k++){const a=sample(angle,radius-k/scale),b=sample(angle,radius+k/scale);if(a!==null)inside.push(a);if(b!==null)outside.push(b);}
   // Missing exterior coverage is retained; never pad a crop with invented grey.
   if(inside.length!==3||outside.length!==3){profile.push(null);continue;}
   const inner=median(inside),outer=median(outside),contrast=inner-outer;profile.push({radius,inner,outer,contrast});
  }
  // Probe clipping at distant 1.04 is expected for guarded crops. It is unsafe
  // only when the neighbourhood of the proposed boundary itself is unavailable.
  if(!profile[Math.round((1-L.min_radius)/(L.max_radius-L.min_radius)*(L.steps-1))])clipped=true;
  let run=[];const flush=()=>{if(run.length){const peak=run.reduce((a,b)=>Math.abs(a.contrast)>=Math.abs(b.contrast)?a:b);runs.push({...peak,radial_interval:[run[0].radius,run.at(-1).radius],proposal_xy:[peak.radius*Math.cos(angle),peak.radius*Math.sin(angle)],pixel_xy:[cx+rx*peak.radius*Math.cos(angle),cy+ry*peak.radius*Math.sin(angle)]});run=[];}};
  for(const p of profile){if(p&&Math.abs(p.contrast)>=L.min_contrast){if(run.length&&Math.sign(run.at(-1).contrast)!==Math.sign(p.contrast))flush();run.push(p);}else flush();}flush();
  rays.push({index:i,angle,scan_clipped:clipped,candidate_count:runs.length,diagnostic_truncated:runs.length>L.transitions_per_ray,transitions:runs.slice(0,L.transitions_per_ray)});
 }
 const summary=summarize(rays),body={schema:'coin-boundary-verification/1',input_gray_sha256:sha256(gray),raster:{width:w,height:h},mask:{center:[...mask.center],radii:[...mask.radii]},limits:L,rays,...summary,status:summary.blocking_reasons.length?'uncertain':'consistent',unknown_coverage:true,semantic_kind:'unknown',text:null,independent_source_count:1,independent_photographic_evidence:false,pixel_suppression_allowed:false,proposal_adjusted:false,safe_radial_maximum:.97,interpretation:'sampled_boundary_consistency_not_coin_identity_or_complete_glyph_coverage'};
 return {...body,sha256:hash(body)};
}
export function validateCoinBoundary(e){
 const fail=()=>{throw Error('boundary_integrity_failed');},L=BOUNDARY_LIMITS;
 if(!e||e.schema!=='coin-boundary-verification/1'||!same(e.limits,L)||!e.raster||!Number.isInteger(e.raster.width)||!Number.isInteger(e.raster.height)||e.raster.width<24||e.raster.height<24||e.raster.width>1600||e.raster.height>1600||!(/^[a-f0-9]{64}$/).test(e.input_gray_sha256??'')||!same(Object.keys(e.mask??{}),['center','radii'])||!Array.isArray(e.mask.center)||!Array.isArray(e.mask.radii)||e.mask.center.length!==2||e.mask.radii.length!==2||![...e.mask.center,...e.mask.radii].every(Number.isFinite)||e.mask.center.some(v=>v<=0||v>=1)||e.mask.radii.some(v=>v<=0||v>.5)||!Array.isArray(e.rays)||e.rays.length!==L.rays||e.safe_radial_maximum!==.97||e.pixel_suppression_allowed!==false||e.proposal_adjusted!==false||e.text!==null||e.semantic_kind!=='unknown'||e.independent_source_count!==1||e.independent_photographic_evidence!==false||e.unknown_coverage!==true)fail();
 for(const [i,r] of e.rays.entries()){
  if(r.index!==i||r.angle!==TAU*i/L.rays||typeof r.scan_clipped!=='boolean'||!Number.isInteger(r.candidate_count)||r.candidate_count<0||r.candidate_count>L.steps||!Array.isArray(r.transitions)||r.transitions.length!==Math.min(r.candidate_count,L.transitions_per_ray)||r.diagnostic_truncated!==(r.candidate_count>L.transitions_per_ray))fail();
  for(const t of r.transitions){if(![t.radius,t.inner,t.outer,t.contrast,...(t.radial_interval??[])].every(Number.isFinite)||t.inner<0||t.inner>255||t.outer<0||t.outer>255||t.contrast!==t.inner-t.outer||Math.abs(t.contrast)<L.min_contrast||t.radius<L.min_radius||t.radius>L.max_radius||t.radial_interval?.length!==2||t.radial_interval[0]>t.radius||t.radial_interval[1]<t.radius||t.radial_interval[0]<L.min_radius||t.radial_interval[1]>L.max_radius||!same(t.proposal_xy,[t.radius*Math.cos(r.angle),t.radius*Math.sin(r.angle)])||!same(t.pixel_xy,[e.mask.center[0]*e.raster.width+e.mask.radii[0]*e.raster.width*t.radius*Math.cos(r.angle),e.mask.center[1]*e.raster.height+e.mask.radii[1]*e.raster.height*t.radius*Math.sin(r.angle)]))fail();}
 }
 const summary=summarize(e.rays);if(!same(summary.blocking_reasons,e.blocking_reasons)||!same(summary.image_check,e.image_check)||!same(summary.geometric_check,e.geometric_check)||e.status!==(summary.blocking_reasons.length?'uncertain':'consistent'))fail();
 const {sha256:stored,...body}=e;if(stored!==hash(body))fail();return true;
}
