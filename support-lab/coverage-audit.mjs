import {createHash} from 'node:crypto';
import {RADIAL_COVERAGE_LIMITS as L} from '../offline-recognition/radial-coverage.mjs';
const hash=b=>createHash('sha256').update(b).digest('hex');
export const AUDIT_LIMITS=Object.freeze({...L,diagnostic_records:64,small_pixel_records:4});
// Diagnostic evidence, not a character classifier. No component-size or
// tangential-response exclusion. A bounded aggregate preserves omissions.
export function auditSupport(gray,w,h,mask,band){
 if(!Buffer.isBuffer(gray)||!Number.isInteger(w)||!Number.isInteger(h)||w<24||h<24||w>1600||h>1600||gray.length!==w*h||!mask||Object.keys(mask).sort().join()!=='center,radii'||!Array.isArray(mask.center)||!Array.isArray(mask.radii)||mask.center.length!==2||mask.radii.length!==2||![...mask.center,...mask.radii].every(Number.isFinite)||mask.center.some(v=>v<=0||v>=1)||mask.radii.some(v=>v<=0||v>.5)||!Array.isArray(band)||band.length!==2||!band.every(Number.isFinite)||band[0]<L.safe_inner||band[1]>L.safe_outer||band[0]>=band[1])throw Error('support_audit_input_invalid');
 const cx=mask.center[0]*w,cy=mask.center[1]*h,rx=mask.radii[0]*w,ry=mask.radii[1]*h;if(Math.min(rx,ry)<8)throw Error('support_audit_input_invalid');
 const stride=w+1,integral=new Float64Array((w+1)*(h+1)),bits=new Uint8Array(gray.length),queue=new Int32Array(gray.length),radius=i=>Math.hypot((i%w+.5-cx)/rx,(Math.floor(i/w)+.5-cy)/ry);
 for(let y=0;y<h;y++){let row=0;for(let x=0;x<w;x++){row+=gray[y*w+x];integral[(y+1)*stride+x+1]=integral[y*stride+x+1]+row;}}
 const mean=(x,y)=>{const a=Math.max(0,x-5),b=Math.max(0,y-5),c=Math.min(w,x+6),d=Math.min(h,y+6);return(integral[d*stride+c]-integral[b*stride+c]-integral[d*stride+a]+integral[b*stride+a])/((c-a)*(d-b));};
 let observed=0,uncovered=0,insideBand=0,outsideDomain=0,components=0,omittedCount=0,omittedBounds=null,scanComplete=true;
 const records=[],reasons=new Set(),lo0=band[0],hi0=band[1];let suggestedInner=lo0,suggestedOuter=hi0;
 for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){const i=y*w+x,r=radius(i);if(r<L.probe_inner||r>L.probe_outer)continue;if(Math.abs(gray[i]-mean(x,y))>=L.residual_threshold){bits[i]=1;observed++;}}
 for(let start=0;start<bits.length;start++){
  if(bits[start]!==1)continue;
  if(components===L.components){scanComplete=false;reasons.add('support_component_limit');break;}components++;
  queue[0]=start;bits[start]=2;let read=0,end=1,left=w,top=h,right=0,bottom=0,minR=Infinity,maxR=0,minA=Infinity,maxA=-Infinity,pixelsOut=0,pixelsIn=0,safe=0,contrast=0;
  while(read<end){const i=queue[read++],x=i%w,y=Math.floor(i/w),r=radius(i),a=Math.atan2((y+.5-cy)/ry,(x+.5-cx)/rx);left=Math.min(left,x);top=Math.min(top,y);right=Math.max(right,x);bottom=Math.max(bottom,y);minR=Math.min(minR,r);maxR=Math.max(maxR,r);minA=Math.min(minA,a);maxA=Math.max(maxA,a);contrast+=Math.abs(gray[i]-mean(x,y));
   if(r>=L.safe_inner&&r<=L.safe_outer){safe++;if(r<lo0||r>hi0){pixelsOut++;uncovered++;suggestedInner=Math.min(suggestedInner,r);suggestedOuter=Math.max(suggestedOuter,r);}else{pixelsIn++;insideBand++;}}else outsideDomain++;
   for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const xx=x+dx,yy=y+dy;if(xx<0||xx>=w||yy<0||yy>=h)continue;const j=yy*w+xx;if(bits[j]===1){bits[j]=2;queue[end++]=j;}}
  }
  const crosses=safe>0&&(minR<L.safe_inner||maxR>L.safe_outer);
  if(pixelsOut)reasons.add('uncovered_visible_support');if(crosses)reasons.add('support_crosses_safe_domain');
  const record={index:components,box:[left,top,right-left+1,bottom-top+1],pixels:end,radial_interval:[minR,maxR],angular_envelope:[minA,maxA],angular_envelope_may_cross_seam:maxA-minA>Math.PI,mean_residual:contrast/end,safe_domain_pixels:safe,covered_pixels:pixelsIn,uncovered_pixels:pixelsOut,crosses_safe_domain:crosses,scope:safe?'intersects_declared_safe_domain':'outside_safe_domain_unassessed',small_pixels:end<=4?Array.from(queue.subarray(0,end),i=>({x:i%w,y:Math.floor(i/w),value:gray[i],radius:radius(i)})):null,semantic_kind:'UNKNOWN'};
  if(records.length<AUDIT_LIMITS.diagnostic_records)records.push(record);else{omittedCount++;omittedBounds=omittedBounds?[Math.min(omittedBounds[0],left),Math.min(omittedBounds[1],top),Math.max(omittedBounds[2],right),Math.max(omittedBounds[3],bottom),Math.min(omittedBounds[4],minR),Math.max(omittedBounds[5],maxR)]:[left,top,right,bottom,minR,maxR];}
 }
 if(omittedCount)reasons.add('support_spatial_diagnostic_limit');if(!observed)reasons.add('no_observed_support');
 const proposed=[suggestedInner,suggestedOuter],proposalPossible=proposed[1]-proposed[0]<=.48&&!reasons.has('support_crosses_safe_domain')&&scanComplete&&!omittedCount;
 const body={schema:'independent-support-audit/1',input_gray_sha256:hash(gray),raster:{width:w,height:h},mask,requested_band:[...band],limits:AUDIT_LIMITS,scan_complete:scanComplete,observed_support_pixels:observed,safe_domain_covered_pixels:insideBand,safe_domain_uncovered_pixels:uncovered,outside_safe_domain_pixels:outsideDomain,components_examined:components,records,omitted:{count:omittedCount,aggregate_bounds:omittedBounds,individual_bounds_known:omittedCount===0},blocking_reasons:[...reasons],requested_coverage:reasons.size?'UNCERTAIN':'COMPLETE_OBSERVED_SUPPORT_ONLY',proposed_band:proposalPossible?proposed:null,proposed_band_is_reading_permission:false,unassessed_domains:[[0,L.probe_inner],[L.probe_outer,null]],semantic_glyph_completeness_verified:false,view:'UNKNOWN',text:[],ocr_enabled:false,identity:null,valuation_allowed:false,passport_issuance_allowed:false,decision:'BLOCKED'};
 return {...body,sha256:hash(Buffer.from(JSON.stringify(body)))};
}
export function validateAudit(result,gray,w,h,mask,band){
 const actual=auditSupport(gray,w,h,mask,band);if(JSON.stringify(actual)!==JSON.stringify(result))throw Error('support_audit_integrity');return true;
}
