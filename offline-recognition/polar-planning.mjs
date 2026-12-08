import {sha256} from './asset-integrity.mjs';
import {assessRadialCoverage,validateRadialCoverage} from './radial-coverage.mjs';
export const POLAR_POLICY=Object.freeze({radial_bins:64,angular_samples:256,search_inner:.45,search_outer:.97,overlap_radians:Math.PI/9,max_words:128});
export function validateRadialSelection(s){
 if(!s||s.status!=='selected'||!Array.isArray(s.profile)||s.profile.length!==64||!Array.isArray(s.angular_profile)||s.angular_profile.length!==256||!s.angular_profile.every(Number.isFinite)||!Number.isFinite(s.inner)||!Number.isFinite(s.outer)||s.inner<.45||s.outer>.97||s.inner>=s.outer||!Number.isFinite(s.phase)||s.phase<0||s.phase>=Math.PI||sha256(Buffer.from(JSON.stringify(s.profile)))!==s.profile_sha256||sha256(Buffer.from(JSON.stringify({input_gray_sha256:s.input_gray_sha256,coverage_sha256:s.stroke_coverage?.sha256,inner:s.inner,outer:s.outer,phase:s.phase,angular:s.angular_profile})))!==s.selection_sha256)throw Error('radial_integrity_failed');
 validateRadialCoverage(s.stroke_coverage);if(s.stroke_coverage.status!=='complete'||s.stroke_coverage.input_gray_sha256!==s.coverage_gray_sha256||s.stroke_coverage.proposed_band[0]!==s.inner||s.stroke_coverage.proposed_band[1]!==s.outer)throw Error('radial_integrity_failed');
 return true;
}
export function fairShares(counts,limit=128){
 if(!Array.isArray(counts)||counts.length>4||!counts.every(n=>Number.isInteger(n)&&n>=0)||!Number.isInteger(limit)||limit<0||limit>128)throw Error('polar_budget_invalid');
 const q=counts.map(()=>0);let used=0;while(used<limit){let changed=false;for(let i=0;i<counts.length&&used<limit;i++)if(q[i]<counts[i]){q[i]++;used++;changed=true;}if(!changed)break;}return q;
}
// Text-free signal: variation along the tangent, not radial rim strength.
// No OCR, character templates, catalogue or user transcript enters selection.
export function selectRadialBand(gray,w,h,mask,coverageGray=gray){
 if(!Buffer.isBuffer(gray)||gray.length!==w*h||!Buffer.isBuffer(coverageGray)||coverageGray.length!==gray.length||w>1600||h>1600||w<24||h<24||!mask?.center||!mask?.radii)throw Error('radial_input_invalid');
 const p=POLAR_POLICY,cx=mask.center[0]*w,cy=mask.center[1]*h,rx=mask.radii[0]*w,ry=mask.radii[1]*h;
 if(![cx,cy,rx,ry].every(Number.isFinite)||rx<8||ry<8)throw Error('radial_input_invalid');
 const sample=(r,a)=>{const x=Math.round(cx+rx*r*Math.cos(a)),y=Math.round(cy+ry*r*Math.sin(a));if(x<1||y<1||x>=w-1||y>=h-1)throw Error('radial_support_out_of_bounds');return gray[y*w+x];};
 const profile=[];for(let i=0;i<p.radial_bins;i++){const r=p.search_inner+(i+.5)*(p.search_outer-p.search_inner)/p.radial_bins;let energy=0,active=0;for(let j=0;j<p.angular_samples;j++){const a=j*Math.PI*2/p.angular_samples,d=Math.abs(sample(r,a+.008)-sample(r,a-.008));energy+=d;if(d>=8)active++;}profile.push({radius:r,energy:energy/p.angular_samples,support:active/p.angular_samples});}
 const smooth=profile.map((v,i)=>(profile[Math.max(0,i-1)].energy+v.energy+profile[Math.min(profile.length-1,i+1)].energy)/3),peak=Math.max(...smooth),threshold=Math.max(2,peak*.25),ranges=[];let start=null;
 for(let i=0;i<=smooth.length;i++){const active=i<smooth.length&&smooth[i]>=threshold&&profile[i].support>=.015;if(active&&start===null)start=i;if(!active&&start!==null){if(i-start>=3)ranges.push({first:start,last:i-1,score:smooth.slice(start,i).reduce((a,b)=>a+b,0)});start=null;}}
 ranges.sort((a,b)=>b.score-a.score);const shared={method:'tangential_contrast_with_unmasked_stroke_guard/2',input_gray_sha256:sha256(gray),coverage_gray_sha256:sha256(coverageGray),policy:p,profile,profile_sha256:sha256(Buffer.from(JSON.stringify(profile))),candidates:ranges};
 if(peak<3||!ranges.length)return {...shared,status:'uncertain',reason:'radial_text_band_not_found',inner:null,outer:null};
 if(ranges[1]&&ranges[1].score>=ranges[0].score*.6)return {...shared,status:'uncertain',reason:'multiple_radial_text_bands',inner:null,outer:null};
 const best=ranges[0],step=(p.search_outer-p.search_inner)/p.radial_bins,inner=Math.max(p.search_inner,p.search_inner+(best.first-3)*step),outer=Math.min(p.search_outer,p.search_inner+(best.last+4)*step);
 if(outer-inner>.48)return {...shared,status:'uncertain',reason:'radial_texture_ambiguous',inner:null,outer:null};
 // Minimum width protects thin strokes from an overly tight profile peak.
 const mid=(inner+outer)/2;let lo=inner,hi=outer;
 // At a domain edge grow the minimum width INTO available image space, not
 // symmetrically toward a rim. The unchanged unmasked guard must still prove
 // stroke coverage; no component, letter or uncertain pixel is suppressed.
 if(hi-lo<.22){if(mid>.80)lo=Math.max(p.search_inner,hi-.22);else if(mid<.60)hi=Math.min(p.search_outer,lo+.22);else{lo=Math.max(p.search_inner,mid-.11);hi=Math.min(p.search_outer,mid+.11);}}
 const coverage=assessRadialCoverage(coverageGray,w,h,mask,lo,hi);shared.stroke_coverage=coverage;
 if(coverage.status!=='complete')return {...shared,status:'uncertain',reason:coverage.reason,inner:null,outer:null};
 [lo,hi]=coverage.proposed_band;
 const angular=[];for(let j=0;j<p.angular_samples;j++){let sum=0;for(let k=0;k<16;k++){const radius=lo+(k+.5)*(hi-lo)/16,a=j*Math.PI*2/p.angular_samples;sum+=Math.abs(sample(radius,a+.008)-sample(radius,a-.008));}angular.push(sum/16);}
 let bestCost=Infinity,bestClearance=-1,phaseIndex=0;const energy=i=>angular[(i+p.angular_samples)%p.angular_samples];
 for(let i=0;i<p.angular_samples/2;i++){let cost=0;for(let d=-8;d<=8;d++)cost+=energy(i+d)+energy(i+p.angular_samples/2+d);let clearance=0;for(let d=0;d<p.angular_samples/4;d++){if([i-d,i+d,i+p.angular_samples/2-d,i+p.angular_samples/2+d].some(j=>energy(j)>2))break;clearance=d;}if(cost<bestCost-1e-9||Math.abs(cost-bestCost)<1e-9&&clearance>bestClearance){bestCost=cost;bestClearance=clearance;phaseIndex=i;}}
 const phase=phaseIndex*Math.PI*2/p.angular_samples,selection={input_gray_sha256:shared.input_gray_sha256,coverage_sha256:coverage.sha256,inner:lo,outer:hi,phase,angular};
 return {...shared,status:'selected',reason:null,inner:lo,outer:hi,phase,angular_profile:angular,seam_cost:bestCost,selection_sha256:sha256(Buffer.from(JSON.stringify(selection))),semantic_text_verified:false};
}
const mod=a=>(a%(2*Math.PI)+2*Math.PI)%(2*Math.PI);
export function annotateSeams(derivatives){
 const paths={clockwise:[],counterclockwise:[]},overlaps=[],disagreements=[];
 for(const d of derivatives){const t=d.binding.transform;if(t.kind!=='polar')continue;for(const [index,w] of d.ocr.words.entries()){
  const [x,y,width,height]=w.region,mid=t.start+t.direction*t.sweep*(x+width/2),core=mod(mid-t.core_start)<Math.PI,clipped=x*d.binding.width<1||(x+width)*d.binding.width>d.binding.width-1,radialClipped=y*d.binding.height<1||(y+height)*d.binding.height>d.binding.height-1;
  const radius=v=>t.radial_order==='outer_to_inner'?t.outer-v*(t.outer-t.inner):t.inner+v*(t.outer-t.inner),rr=[radius(y),radius(y+height)].sort((a,b)=>a-b);
  w.seam={clipped_by_strip:clipped,clipped_by_radial_band:radialClipped,in_core:core,angle_start:t.start+t.direction*t.sweep*x,angle_end:t.start+t.direction*t.sweep*(x+width),radial_interval:rr,direction:t.direction,order_is_ocr_literal_not_reversed:true};
  w.interpretation_status=clipped||radialClipped?'clipped_uncertain':'unverified_literal';
  if(core&&!clipped&&!radialClipped)paths[t.direction===1?'clockwise':'counterclockwise'].push({derivative:d.id,word:index,literal:w.text,angle:mod(mid)});
 }}
 paths.clockwise.sort((a,b)=>a.angle-b.angle);paths.counterclockwise.sort((a,b)=>b.angle-a.angle);
 const entries=derivatives.flatMap(d=>d.ocr.words.filter(w=>w.seam).map((w,i)=>({d:d.id,i,w})));
 for(let i=0;i<entries.length;i++)for(let j=i+1;j<entries.length;j++){const a=entries[i],b=entries[j];if(a.d===b.d)continue;const sa=a.w.seam,sb=b.w.seam,la=Math.abs(sa.angle_end-sa.angle_start),lb=Math.abs(sb.angle_end-sb.angle_start),ma=mod((sa.angle_start+sa.angle_end)/2),mb=mod((sb.angle_start+sb.angle_end)/2),distance=Math.min(Math.abs(ma-mb),Math.PI*2-Math.abs(ma-mb));if(distance>=Math.min(la,lb)*.3)continue;
  const ra=sa.radial_interval,rb=sb.radial_interval,radialIntersection=Math.max(0,Math.min(ra[1],rb[1])-Math.max(ra[0],rb[0]));if(radialIntersection/Math.max(1e-12,Math.max(ra[1],rb[1])-Math.min(ra[0],rb[0]))<.5)continue;
  const record={a:{derivative:a.d,word:a.i},b:{derivative:b.d,word:b.i},same_photograph:true,independent_evidence:false};
  if(a.w.text===b.w.text){if(overlaps.length<128)overlaps.push(record);}else if(disagreements.length<128)disagreements.push({...record,code:'same_source_polar_reading_disagreement',values:[a.w.text,b.w.text]});
 }
 return {reading_paths:paths,overlap_hypotheses:overlaps,disagreements,joining_fragments_allowed:false,interpretation:'alternative_same_source_readings_not_a_transcript'};
}
