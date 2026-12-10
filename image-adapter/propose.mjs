import sharp from 'sharp';import {sha256} from '../offline-recognition/asset-integrity.mjs';import {makeContext,deriveCoinRegion} from '../offline-recognition/coin-region.mjs';import {runLocalization} from '../offline-recognition/localization-runner.mjs';import {verifyCoinBoundary} from '../offline-recognition/boundary-verification.mjs';import {selectRadialBand} from '../offline-recognition/polar-planning.mjs';import {BLOCKED} from '../synthetic-reader/policy.mjs';import {rejectAnimatedPng} from '../offline-recognition/image-container.mjs';
// Pixel-only proposals. No centre/radius/view/text option, catalogue or transcript.
export async function proposeImage(bytes){
 if(!Buffer.isBuffer(bytes)||bytes.length<1||bytes.length>10485760)throw Error('image_byte_limit');rejectAnimatedPng(bytes);
 const opts={limitInputPixels:25000000,failOn:'warning',animated:false},meta=await sharp(bytes,opts).metadata();if(!['png','jpeg','webp'].includes(meta.format)||(meta.pages??1)!==1||meta.width<24||meta.height<24)throw Error('image_format_or_dimensions');
 const c=await makeContext(bytes),l=await runLocalization(c.gray,c.width,c.height),r={schema:'pixel-adapter-proposal/1',original_sha256:sha256(bytes),context_sha256:c.sha256,context_gray_sha256:c.gray_sha256,frame:{encoded_width:meta.width,encoded_height:meta.height,orientation:meta.orientation??1,detection_width:c.width,detection_height:c.height},view:{proposal:'UNKNOWN',status:'unverified',alternatives:['obverse','reverse','detail','edge'],reason:'insufficient_pixel_evidence'},localization:l,regions:[],safe_outer:.97,ocr_executed:false,global_coverage:'unknown',...BLOCKED};
 if(l.status==='localized'){
  r.view.reason='full_face_geometry_does_not_determine_obverse_or_reverse';r.view.alternatives=['obverse','reverse'];
  const roi=await deriveCoinRegion(bytes,meta,c,l,{boundaryProbe:true}),mask=roi.working.derivation.mask,b=verifyCoinBoundary(roi.unmasked_gray,roi.working.width,roi.working.height,mask),band=selectRadialBand(roi.gray,roi.working.width,roi.working.height,mask,roi.unmasked_gray);
  r.face=roi.working;r.boundary=b;r.radial_band=band;
  r.regions.push({kind:'unmasked_face_review',source_region:roi.working.source_region,parent_sha256:r.original_sha256,unmasked_gray_sha256:roi.working.unmasked_grayscale_sha256,eligible_for_reading:false,reason:'semantic_side_unknown',pixel_discard_permitted:false});
  if(b.status==='consistent'&&band.status==='selected')r.regions.push({kind:'annular_candidate',inner:band.inner,outer:band.outer,parent_sha256:r.original_sha256,frame_sha256:roi.working.sha256,radial_selection_sha256:band.selection_sha256,eligible_for_reading:false,reason:'view_unverified_and_reader_not_enabled'});
 }else{
  // Independent bounded contrast geometry. It suggests a thin profile but
  // never asserts it is a coin edge (a ruler/line can produce the same pixels).
  const w=c.width,h=c.height,g=c.gray,samples=[];for(let x=0;x<w;x++){samples.push(g[x],g[(h-1)*w+x]);}for(let y=0;y<h;y++)samples.push(g[y*w],g[y*w+w-1]);samples.sort((a,b)=>a-b);const bg=samples[Math.floor(samples.length/2)];let left=w,top=h,right=-1,bottom=-1,n=0;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(Math.abs(g[y*w+x]-bg)>40){left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);n++;}
  if(n){const ww=right-left+1,hh=bottom-top+1,ratio=Math.min(ww,hh)/Math.max(ww,hh),clipped=left<4||top<4||right>=w-4||bottom>=h-4;
   r.contrast_geometry={box:[left,top,ww,hh],coordinate_space:'oriented_context_detection_pixels',support:n,aspect_ratio:ratio,clipped,bg};
   if(ratio<.22&&!clipped&&n/(ww*hh)>.7){r.view.alternatives=['edge','detail'];r.view.reason='thin_profile_cannot_distinguish_coin_edge_from_other_object';r.regions.push({kind:'thin_profile_candidate',source_region:[left/w,top/h,ww/w,hh/h],parent_sha256:r.original_sha256,eligible_for_reading:false,pixel_discard_permitted:false,reason:'edge_or_detail_unverified'});}
   else r.view.reason=clipped?'clipped_object_or_detail_not_resolved':'shape_not_unambiguous';
  }
 }
 r.result_sha256=sha256(Buffer.from(JSON.stringify(r)));return r;
}
export async function compareImages(buffers){if(!Array.isArray(buffers)||buffers.length<1||buffers.length>5)throw Error('one_to_five_images_required');const results=[];for(const b of buffers){try{results.push({ok:true,result:await proposeImage(b)});}catch(e){results.push({ok:false,error:/^[a-z_]+$/.test(e.message)?e.message:'image_failed',...BLOCKED});}}return {results,registration:'NOT_ESTABLISHED',same_object:'UNVERIFIED',fusion_permitted:false,independent_source_quorum_met:false,conflicts_not_suppressed:true,...BLOCKED};}
