import {sha256} from './asset-integrity.mjs';
export const BOUNDARY_LIMITS=Object.freeze({pixels:1600*1600,rays:96,steps:97,transitions_per_ray:3,half_window_pixels:2,min_contrast:24,min_radius:.88,max_radius:1.04,max_fit_error:.012,max_proposal_error:.02,max_radius_spread:.025});
export const BOUNDARY_SAMPLING=Object.freeze({method:'intensity_crossing_tangential_median_5_boundary_only',tangent_offsets_pixels:[-2,-1,0,1,2],inside_reference_radii:[.90,.92,.94,.96,.98],outside_reference_radii:[1.03,1.035,1.04],source_pixels_changed:false,used_for_ocr:false,used_for_radial_glyph_guard:false});
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),hash=v=>sha256(Buffer.from(JSON.stringify(v))),median=a=>[...a].sort((a,b)=>a-b)[Math.floor(a.length/2)],TAU=2*Math.PI;
function fitCircle(points){
 const a=Array.from({length:3},()=>[0,0,0,0]);
 for(const [x,y] of points){const q=[x,y,1],z=-(x*x+y*y);for(let i=0;i<3;i++){for(let j=0;j<3;j++)a[i][j]+=q[i]*q[j];a[i][3]+=q[i]*z;}}
 for(let c=0;c<3;c++){let k=c;for(let i=c+1;i<3;i++)if(Math.abs(a[i][c])>Math.abs(a[k][c]))k=i;[a[c],a[k]]=[a[k],a[c]];if(Math.abs(a[c][c])<1e-10)return null;const t=a[c][c];for(let j=c;j<4;j++)a[c][j]/=t;for(let i=0;i<3;i++)if(i!==c){const f=a[i][c];for(let j=c;j<4;j++)a[i][j]-=f*a[c][j];a[i][c]=0;}}
 const x=-a[0][3]/2,y=-a[1][3]/2,r2=x*x+y*y-a[2][3];if(r2<=0)return null;const r=Math.sqrt(r2),e=points.map(([xx,yy])=>Math.abs(Math.hypot(xx-x,yy-y)-r));
 return {center:[x,y],radius:r,max_error:Math.max(...e),rms_error:Math.sqrt(e.reduce((s,v)=>s+v*v,0)/e.length)};
}
function summarize(rays){
 const L=BOUNDARY_LIMITS,reasons=[];
 if(rays.some(r=>r.scan_clipped))reasons.push('boundary_probe_clipped');
 if(rays.some(r=>r.boundary_candidate_count===0))reasons.push('boundary_image_support_missing');
 if(rays.some(r=>r.boundary_candidate_count>1))reasons.push('boundary_competing_transitions');
 if(rays.some(r=>r.diagnostic_truncated))reasons.push('boundary_transition_diagnostic_limit');
 const selected=rays.filter(r=>r.boundary_candidate_count===1).map(r=>r.transitions.find(t=>t.boundary_candidate));
 const polarity=selected.length?Math.max(selected.filter(p=>p.contrast>0).length,selected.filter(p=>p.contrast<0).length)/selected.length:0;if(polarity<1)reasons.push('boundary_polarity_disagreement');
 const fit=selected.length===L.rays?fitCircle(selected.map(p=>p.proposal_xy)):null,rr=fit?selected.map(p=>Math.hypot(p.proposal_xy[0]-fit.center[0],p.proposal_xy[1]-fit.center[1])):[],spread=rr.length?Math.max(...rr)-Math.min(...rr):null;
 if(spread!==null&&spread>L.max_radius_spread)reasons.push('boundary_radius_disagreement');
 if(!fit||fit.max_error>L.max_fit_error||Math.hypot(...fit.center)>L.max_proposal_error||Math.abs(fit.radius-1)>L.max_proposal_error)reasons.push('boundary_geometric_disagreement');
 const other=rays.map(r=>r.transitions.find(t=>!t.boundary_candidate)),alternate=other.every(Boolean)?fitCircle(other.map(t=>t.proposal_xy)):null;
 if(alternate&&alternate.max_error<=L.max_fit_error&&Math.hypot(...alternate.center)<=L.max_proposal_error)reasons.push('boundary_competing_closed_contour');
 return {blocking_reasons:reasons,image_check:{method:BOUNDARY_SAMPLING.method,supported_rays:selected.length,polarity_agreement:polarity,centered_radius_spread:spread,source_pixels_retained:true,status:reasons.some(r=>r!=='boundary_geometric_disagreement')?'uncertain':'consistent'},geometric_check:{method:'algebraic_circle_fit_of_image_intensity_crossings',fit,alternate_fit:alternate,status:reasons.includes('boundary_geometric_disagreement')||reasons.includes('boundary_competing_closed_contour')?'uncertain':'consistent'}};
}
export function verifyCoinBoundary(gray,w,h,mask){
 const L=BOUNDARY_LIMITS,S=BOUNDARY_SAMPLING;
 if(!Buffer.isBuffer(gray)||!Number.isInteger(w)||!Number.isInteger(h)||w<24||h<24||w>1600||h>1600||gray.length!==w*h||!mask||!Array.isArray(mask.center)||!Array.isArray(mask.radii)||mask.center.length!==2||mask.radii.length!==2||![...mask.center,...mask.radii].every(Number.isFinite)||mask.center.some(v=>v<=0||v>=1)||mask.radii.some(v=>v<=0||v>.5))throw Error('boundary_input_invalid');
 const cx=mask.center[0]*w,cy=mask.center[1]*h,rx=mask.radii[0]*w,ry=mask.radii[1]*h;if(Math.min(rx,ry)<16)throw Error('boundary_input_invalid');
 const sample=(a,r)=>{const values=[];for(const k of S.tangent_offsets_pixels){const x=Math.floor(cx+rx*r*Math.cos(a)-k*Math.sin(a)),y=Math.floor(cy+ry*r*Math.sin(a)+k*Math.cos(a));if(x<0||y<0||x>=w||y>=h)return null;values.push(gray[y*w+x]);}return median(values);};
 const rays=[];
 for(let i=0;i<L.rays;i++){
  const angle=i*TAU/L.rays,inside=S.inside_reference_radii.map(r=>sample(angle,r)),outside=S.outside_reference_radii.map(r=>sample(angle,r)),clipped=[...inside,...outside].some(x=>x===null),inner=clipped?null:median(inside),outer=clipped?null:median(outside),contrast=clipped?0:inner-outer,level=clipped?null:(inner+outer)/2,profile=[],runs=[];
  for(let j=0;j<L.steps;j++){const radius=L.min_radius+(L.max_radius-L.min_radius)*j/(L.steps-1);profile.push({radius,intensity:sample(angle,radius)});}
  if(!clipped&&Math.abs(contrast)>=L.min_contrast)for(let j=0;j<profile.length-1;j++){
   const a=profile[j],b=profile[j+1];if(a.intensity===null||b.intensity===null)continue;
   // Only the inside->outside crossing of the independently measured levels.
   // Internal letters are retained as additional crossings, never erased.
   if((a.intensity-level)*Math.sign(contrast)<=0||(b.intensity-level)*Math.sign(contrast)>0)continue;
   const fraction=(level-a.intensity)/(b.intensity-a.intensity),radius=a.radius+fraction*(b.radius-a.radius),boundary_candidate=radius>=1-L.max_proposal_error&&radius<=1+L.max_proposal_error;
   runs.push({radius,inner,outer,contrast,level,boundary_candidate,radial_interval:[a.radius,b.radius],intensity_bracket:[a.intensity,b.intensity],proposal_xy:[radius*Math.cos(angle),radius*Math.sin(angle)],pixel_xy:[cx+rx*radius*Math.cos(angle),cy+ry*radius*Math.sin(angle)]});
  }
  runs.sort((a,b)=>Number(b.boundary_candidate)-Number(a.boundary_candidate)||Math.abs(a.radius-1)-Math.abs(b.radius-1));
  const omitted=runs.slice(L.transitions_per_ray);
  rays.push({index:i,angle,scan_clipped:clipped,reference_inside:inner,reference_outside:outer,candidate_count:runs.length,boundary_candidate_count:runs.filter(r=>r.boundary_candidate).length,diagnostic_truncated:omitted.length>0,omitted_radial_bounds:omitted.length?[Math.min(...omitted.map(t=>t.radial_interval[0])),Math.max(...omitted.map(t=>t.radial_interval[1]))]:null,omitted_interpretation:omitted.length?'spatial_diagnostic_coverage_unknown_no_pixel_suppression':null,transitions:runs.slice(0,L.transitions_per_ray)});
 }
 const summary=summarize(rays),body={schema:'coin-boundary-verification/2',input_gray_sha256:sha256(gray),raster:{width:w,height:h},mask:{center:[...mask.center],radii:[...mask.radii]},limits:L,sampling:S,boundary_corridor:[1-L.max_proposal_error,1+L.max_proposal_error],rays,...summary,status:summary.blocking_reasons.length?'uncertain':'consistent',unknown_coverage:true,semantic_kind:'unknown',text:null,independent_source_count:1,independent_photographic_evidence:false,pixel_suppression_allowed:false,proposal_adjusted:false,safe_radial_maximum:.97,interpretation:'sampled_boundary_consistency_not_coin_identity_or_complete_glyph_coverage'};
 return {...body,sha256:hash(body)};
}
export function validateCoinBoundary(e){
 const fail=()=>{throw Error('boundary_integrity_failed');},L=BOUNDARY_LIMITS;
 if(!e||e.schema!=='coin-boundary-verification/2'||!same(e.sampling,BOUNDARY_SAMPLING)||!same(e.limits,L)||!same(e.boundary_corridor,[1-L.max_proposal_error,1+L.max_proposal_error])||!Number.isInteger(e.raster?.width)||!Number.isInteger(e.raster?.height)||e.raster.width<24||e.raster.height<24||e.raster.width>1600||e.raster.height>1600||!(/^[a-f0-9]{64}$/).test(e.input_gray_sha256??'')||!Array.isArray(e.mask?.center)||!Array.isArray(e.mask?.radii)||e.mask.center.length!==2||e.mask.radii.length!==2||![...e.mask.center,...e.mask.radii].every(Number.isFinite)||e.mask.center.some(v=>v<=0||v>=1)||e.mask.radii.some(v=>v<=0||v>.5)||!Array.isArray(e.rays)||e.rays.length!==L.rays||e.safe_radial_maximum!==.97||e.pixel_suppression_allowed!==false||e.proposal_adjusted!==false||e.text!==null||e.semantic_kind!=='unknown'||e.independent_source_count!==1||e.independent_photographic_evidence!==false||e.unknown_coverage!==true)fail();
 for(const [i,r] of e.rays.entries()){
  if(r.index!==i||r.angle!==TAU*i/L.rays||typeof r.scan_clipped!=='boolean'||!Number.isInteger(r.candidate_count)||r.candidate_count<0||r.candidate_count>L.steps||!Array.isArray(r.transitions)||r.transitions.length!==Math.min(r.candidate_count,L.transitions_per_ray)||r.diagnostic_truncated!==(r.candidate_count>L.transitions_per_ray)||!Number.isInteger(r.boundary_candidate_count)||r.boundary_candidate_count<0||r.boundary_candidate_count>r.candidate_count||r.transitions.filter(t=>t.boundary_candidate).length!==Math.min(r.boundary_candidate_count,L.transitions_per_ray))fail();
  if(r.scan_clipped){if(r.reference_inside!==null||r.reference_outside!==null||r.transitions.length)fail();}else if(![r.reference_inside,r.reference_outside].every(v=>Number.isInteger(v)&&v>=0&&v<=255))fail();
  if(r.diagnostic_truncated){if(!Array.isArray(r.omitted_radial_bounds)||r.omitted_radial_bounds.length!==2||!r.omitted_radial_bounds.every(Number.isFinite)||r.omitted_radial_bounds[0]<L.min_radius||r.omitted_radial_bounds[1]>L.max_radius||r.omitted_radial_bounds[0]>r.omitted_radial_bounds[1]||r.omitted_interpretation!=='spatial_diagnostic_coverage_unknown_no_pixel_suppression')fail();}else if(r.omitted_radial_bounds!==null||r.omitted_interpretation!==null)fail();
  for(const t of r.transitions){
   if(![t.radius,t.inner,t.outer,t.contrast,t.level,...(t.radial_interval??[]),...(t.intensity_bracket??[])].every(Number.isFinite)||t.inner!==r.reference_inside||t.outer!==r.reference_outside||t.contrast!==t.inner-t.outer||Math.abs(t.contrast)<L.min_contrast||t.level!==(t.inner+t.outer)/2||t.radial_interval?.length!==2||t.intensity_bracket?.length!==2||t.intensity_bracket.some(v=>!Number.isInteger(v)||v<0||v>255)||t.radial_interval[0]<L.min_radius||t.radial_interval[1]>L.max_radius||t.radial_interval[0]>=t.radial_interval[1]||Math.abs(t.radial_interval[1]-t.radial_interval[0]-(L.max_radius-L.min_radius)/(L.steps-1))>1e-12||t.intensity_bracket[0]===t.intensity_bracket[1]||t.radius<t.radial_interval[0]||t.radius>t.radial_interval[1])fail();
   const [r0,r1]=t.radial_interval,[v0,v1]=t.intensity_bracket,radius=r0+(t.level-v0)/(v1-v0)*(r1-r0);
   if(Math.abs(radius-t.radius)>1e-12||(v0-t.level)*Math.sign(t.contrast)<=0||(v1-t.level)*Math.sign(t.contrast)>0||t.boundary_candidate!==(t.radius>=1-L.max_proposal_error&&t.radius<=1+L.max_proposal_error)||!same(t.proposal_xy,[t.radius*Math.cos(r.angle),t.radius*Math.sin(r.angle)])||!same(t.pixel_xy,[e.mask.center[0]*e.raster.width+e.mask.radii[0]*e.raster.width*t.radius*Math.cos(r.angle),e.mask.center[1]*e.raster.height+e.mask.radii[1]*e.raster.height*t.radius*Math.sin(r.angle)]))fail();
  }
 }
 const summary=summarize(e.rays);if(!same(summary.blocking_reasons,e.blocking_reasons)||!same(summary.image_check,e.image_check)||!same(summary.geometric_check,e.geometric_check)||e.status!==(summary.blocking_reasons.length?'uncertain':'consistent'))fail();
 const {sha256:stored,...body}=e;if(stored!==hash(body))fail();return true;
}
