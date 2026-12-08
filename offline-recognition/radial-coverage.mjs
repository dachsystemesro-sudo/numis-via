import {sha256} from './asset-integrity.mjs';
import {boundaryFragment,validateBoundaryFragment} from './boundary-fragment.mjs';
const hash=v=>sha256(Buffer.from(JSON.stringify(v)));
export const RADIAL_COVERAGE_LIMITS=Object.freeze({pixels:1600*1600,components:3000,envelopes:64,residual_threshold:8,mean_radius:5,probe_inner:.30,probe_outer:1.02,safe_inner:.45,safe_outer:.97});
export function radialProposal(inner,outer,margin){
 return {unclamped_band:[inner,outer],safe_domain:[.45,.97],probe_domain:[.30,1.02],support_margin:margin,within_safe_domain:inner>=.45&&outer<=.97,overshoot_inner:Math.max(0,.45-inner),overshoot_outer:Math.max(0,outer-.97),interpretation:'diagnostic_support_extent_not_permission_to_sample'};
}
// Text-free connected support on ORIGINAL UNMASKED grey pixels. The integral
// image, visited bitmap and queue are bounded by the existing 1600² raster.
// This measures visible contrast; it cannot certify semantic glyph completeness.
export function assessRadialCoverage(gray,w,h,mask,inner,outer){
 const p=RADIAL_COVERAGE_LIMITS;
 if(!Buffer.isBuffer(gray)||!Number.isInteger(w)||!Number.isInteger(h)||w<24||h<24||w>1600||h>1600||gray.length!==w*h||!Number.isFinite(inner)||!Number.isFinite(outer)||inner<p.safe_inner||outer>p.safe_outer||inner>=outer)throw Error('radial_coverage_input_invalid');
 const cx=mask?.center?.[0]*w,cy=mask?.center?.[1]*h,rx=mask?.radii?.[0]*w,ry=mask?.radii?.[1]*h;if(![cx,cy,rx,ry].every(Number.isFinite)||rx<8||ry<8)throw Error('radial_coverage_input_invalid');
 const stride=w+1,integral=new Float64Array((w+1)*(h+1)),bits=new Uint8Array(w*h),queue=new Int32Array(w*h),radius=i=>Math.hypot((i%w+.5-cx)/rx,(Math.floor(i/w)+.5-cy)/ry);
 for(let y=0;y<h;y++){let row=0;for(let x=0;x<w;x++){row+=gray[y*w+x];integral[(y+1)*stride+x+1]=integral[y*stride+x+1]+row;}}
 const localMean=(x,y)=>{const l=Math.max(0,x-p.mean_radius),t=Math.max(0,y-p.mean_radius),rr=Math.min(w,x+p.mean_radius+1),b=Math.min(h,y+p.mean_radius+1);return (integral[b*stride+rr]-integral[t*stride+rr]-integral[b*stride+l]+integral[t*stride+l])/((rr-l)*(b-t));};
 for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){const i=y*w+x,r=radius(i);if(r<p.probe_inner||r>p.probe_outer)continue;if(Math.abs(gray[i]-localMean(x,y))>=p.residual_threshold)bits[i]=1;}
 const inputSHA=sha256(gray),envelopes=[];let components=0,lo=inner,hi=outer,reason=null,fragment=null;const margin=Math.max(2/Math.min(rx,ry),.008);
 for(let start=0;start<bits.length;start++){
  if(bits[start]!==1)continue;let read=0,end=1,minR=Infinity,maxR=0,minX=w,minY=h,maxX=0,maxY=0,tangent=0;queue[0]=start;bits[start]=2;
  while(read<end){const i=queue[read++],x=i%w,y=Math.floor(i/w),r=radius(i);minR=Math.min(minR,r);maxR=Math.max(maxR,r);minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);
   const a=Math.atan2((y+.5-cy)/ry,(x+.5-cx)/rx),dx=Math.round(-Math.sin(a)*2),dy=Math.round(Math.cos(a)*2),xx=x+dx,yy=y+dy,xxx=x-dx,yyy=y-dy;
   if(xx>=0&&xx<w&&yy>=0&&yy<h&&xxx>=0&&xxx<w&&yyy>=0&&yyy<h&&Math.abs(gray[yy*w+xx]-gray[yyy*w+xxx])>=8)tangent++;
   for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const xx=x+dx,yy=y+dy;if(xx<0||xx>=w||yy<0||yy>=h)continue;const j=yy*w+xx;if(bits[j]===1){bits[j]=2;queue[end++]=j;}}
  }
  if(++components>p.components){reason='radial_coverage_component_limit';break;}
  if(end<5){if(maxR>=inner-margin&&minR<=outer+margin&&(minR<inner||maxR>outer)){fragment=boundaryFragment({gray,w,h,mask,inner,outer,componentIndex:components,indices:Array.from(queue.subarray(0,end)),localMean,inputSHA});reason='radial_small_boundary_support';break;}continue;}
  if(maxR<inner-margin||minR>outer+margin||tangent<2)continue;
  if(envelopes.length===p.envelopes){reason='radial_coverage_envelope_limit';break;}
  envelopes.push({region:[minX/w,minY/h,(maxX-minX+1)/w,(maxY-minY+1)/h],min_radius:minR,max_radius:maxR,pixels:end,tangential_pixels:tangent});
  lo=Math.min(lo,minR-margin);hi=Math.max(hi,maxR+margin);
 }
 if(!reason&&!envelopes.length)reason='radial_coverage_support_not_found';
 if(!reason&&(lo<p.safe_inner||hi>p.safe_outer))reason='radial_support_outside_safe_domain';
 if(!reason&&hi-lo>.48)reason='radial_coverage_span_ambiguous';
 const proposal=radialProposal(lo,hi,margin),reasons=reason?[reason]:[];if(!proposal.within_safe_domain&&!reasons.includes('radial_support_outside_safe_domain'))reasons.push('radial_support_outside_safe_domain');
 const evidence={schema:'radial-stroke-coverage/2',input_gray_sha256:inputSHA,limits:p,raster:{width:w,height:h},mask:{center:[...mask.center],radii:[...mask.radii]},initial_band:[inner,outer],proposed_band:[lo,hi],proposed_band_accepted:!reason,range_proposal:proposal,blocking_reasons:reasons,status:reason?'uncertain':'complete',reason,scan_complete:!['radial_coverage_component_limit','radial_coverage_envelope_limit','radial_small_boundary_support'].includes(reason),unknown_coverage:!!reason,components_examined:components,envelopes,small_boundary_fragment:fragment,fragment_diagnostic_limit:{records:1,pixels:4},semantic_glyph_completeness_verified:false};
 return {...evidence,sha256:hash(evidence)};
}
export function validateRadialCoverage(e){
 if(!e||e.schema!=='radial-stroke-coverage/2'||!['complete','uncertain'].includes(e.status)||!Array.isArray(e.envelopes)||e.envelopes.length>64||e.semantic_glyph_completeness_verified!==false||e.unknown_coverage!==(e.status!=='complete')||JSON.stringify(e.limits)!==JSON.stringify(RADIAL_COVERAGE_LIMITS)||!Number.isInteger(e.raster?.width)||!Number.isInteger(e.raster?.height)||e.raster.width<24||e.raster.height<24||e.raster.width>1600||e.raster.height>1600||!Array.isArray(e.proposed_band)||e.proposed_band.length!==2||!e.proposed_band.every(Number.isFinite)||e.proposed_band[0]>=e.proposed_band[1]||e.status==='complete'&&(e.reason!==null||!e.scan_complete||e.proposed_band[0]<.45||e.proposed_band[1]>.97))throw Error('radial_coverage_integrity_failed');
 if(!e.mask?.center||!e.mask?.radii||e.mask.center.length!==2||e.mask.radii.length!==2||![...e.mask.center,...e.mask.radii].every(Number.isFinite)||e.mask.radii.some(x=>x<=0)||JSON.stringify(e.fragment_diagnostic_limit)!==JSON.stringify({records:1,pixels:4})||e.proposed_band_accepted!==(e.status==='complete')||JSON.stringify(e.range_proposal)!==JSON.stringify(radialProposal(...e.proposed_band,Math.max(2/Math.min(e.mask.radii[0]*e.raster.width,e.mask.radii[1]*e.raster.height),.008))))throw Error('radial_coverage_integrity_failed');
 const reasons=e.reason?[e.reason]:[];if(!e.range_proposal.within_safe_domain&&!reasons.includes('radial_support_outside_safe_domain'))reasons.push('radial_support_outside_safe_domain');if(JSON.stringify(reasons)!==JSON.stringify(e.blocking_reasons))throw Error('radial_coverage_integrity_failed');
 if(e.reason==='radial_small_boundary_support'){validateBoundaryFragment(e.small_boundary_fragment,e);if(e.scan_complete||e.status!=='uncertain')throw Error('radial_coverage_integrity_failed');}else if(e.small_boundary_fragment!==null)throw Error('radial_coverage_integrity_failed');
 for(const a of e.envelopes){if(!Array.isArray(a.region)||a.region.length!==4||!a.region.every(Number.isFinite)||a.region[0]<0||a.region[1]<0||a.region[2]<=0||a.region[3]<=0||a.region[0]+a.region[2]>1.0000001||a.region[1]+a.region[3]>1.0000001||!Number.isFinite(a.min_radius)||!Number.isFinite(a.max_radius)||a.min_radius<0||a.max_radius<a.min_radius)throw Error('radial_coverage_integrity_failed');}
 const {sha256:stored,...data}=e;if(stored!==hash(data))throw Error('radial_coverage_integrity_failed');return true;
}
