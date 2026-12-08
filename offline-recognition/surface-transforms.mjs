import sharp from 'sharp';
import {sha256} from './asset-integrity.mjs';
import {orientedToEncoded} from './coin-region.mjs';
import {POLAR_POLICY} from './polar-planning.mjs';

export const SURFACE_LIMITS=Object.freeze({derivatives:4,dimension:1600,pixels:2560000,words:128,geometry_words:128,preview_bytes:262144});
export const validRegion=r=>Array.isArray(r)&&r.length===4&&r.every(Number.isFinite)&&r.every(v=>v>=0&&v<=1)&&r[2]>0&&r[3]>0&&r[0]+r[2]<=1&&r[1]+r[3]<=1;
export function validateSurfaceOptions(o){
 if(!o||Object.getPrototypeOf(o)!==Object.prototype||Object.keys(o).some(k=>!['view','purpose','region'].includes(k))||!['obverse','reverse','detail','edge','unknown'].includes(o.view)||!['inscription','numerals'].includes(o.purpose)||o.region!==undefined&&!validRegion(o.region))throw Error('surface_options_invalid');
 if(['obverse','reverse'].includes(o.view)&&o.region!==undefined)throw Error('face_region_must_be_image_localized');
 return o;
}
function raster(data,w,h){if(!Buffer.isBuffer(data)||!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1||w>1600||h>1600||w*h!==data.length)throw Error('surface_raster_limit');}
export function polarSpecs(w,h,mask,band={inner:.60,outer:.96}){
 const cx=mask.center[0]*w,cy=mask.center[1]*h,rx=mask.radii[0]*w,ry=mask.radii[1]*h;
 if(![cx,cy,rx,ry].every(Number.isFinite)||rx<8||ry<8||cx-rx< -1||cy-ry< -1||cx+rx>w+1||cy+ry>h+1)throw Error('surface_disk_invalid');
 if(!Number.isFinite(band.inner)||!Number.isFinite(band.outer)||band.inner<.45||band.outer>.97||band.outer<=band.inner)throw Error('radial_band_invalid');
 const overlap=POLAR_POLICY.overlap_radians,sweep=Math.PI+2*overlap,phase=band.phase??0;
 if(!Number.isFinite(phase)||phase<0||phase>=Math.PI)throw Error('polar_phase_invalid');
 return [0,1].flatMap(half=>[1,-1].map(direction=>({kind:'polar',cx,cy,rx,ry,inner:band.inner,outer:band.outer,core_start:phase+half*Math.PI,overlap,start:phase+half*Math.PI-overlap+(direction===1?0:sweep),sweep,direction,radial_order:direction===1?'outer_to_inner':'inner_to_outer',width:Math.min(1600,Math.ceil(sweep*Math.max(rx,ry)*band.outer)),height:Math.max(24,Math.ceil(Math.max(rx,ry)*(band.outer-band.inner)))})));
}
export function mapUV(u,v,spec){
 if(![u,v].every(Number.isFinite)||u<0||u>1||v<0||v>1)throw Error('surface_coordinate_invalid');
 if(spec.kind==='polar'){
  const a=spec.start+spec.direction*spec.sweep*u,r=spec.radial_order==='outer_to_inner'?spec.outer-v*(spec.outer-spec.inner):spec.inner+v*(spec.outer-spec.inner);
  return [(spec.cx+spec.rx*r*Math.cos(a))/spec.source_width,(spec.cy+spec.ry*r*Math.sin(a))/spec.source_height];
 }
 return [[u,v],[v,1-u],[1-u,1-v],[1-v,u]][spec.turns];
}
// Bilinear inverse remapping. Each output pixel centre has an explicit source
// position. Invalid support is fatal; padding is never invented as evidence.
export function unwrap(gray,w,h,spec){
 raster(gray,w,h);if(spec.kind!=='polar'||spec.width<1||spec.height<1||spec.width>1600||spec.height>1600)throw Error('surface_transform_invalid');
 const out=Buffer.alloc(spec.width*spec.height),s={...spec,source_width:w,source_height:h};
 for(let y=0;y<spec.height;y++)for(let x=0;x<spec.width;x++){
  const [u,v]=mapUV((x+.5)/spec.width,(y+.5)/spec.height,s),xx=u*w,yy=v*h,x0=Math.floor(xx),y0=Math.floor(yy),fx=xx-x0,fy=yy-y0;
  if(x0<0||y0<0||x0+1>=w||y0+1>=h)throw Error('surface_sampling_out_of_bounds');
  out[y*spec.width+x]=Math.round((1-fy)*((1-fx)*gray[y0*w+x0]+fx*gray[y0*w+x0+1])+fy*((1-fx)*gray[(y0+1)*w+x0]+fx*gray[(y0+1)*w+x0+1]));
 }
 return out;
}
export async function reliefNormalization(gray,w,h){
 raster(gray,w,h);const low=await sharp(gray,{raw:{width:w,height:h,channels:1}}).blur(15).greyscale().raw().toBuffer();
 const delta=new Int16Array(gray.length);let peak=0,white=0,black=0;for(let i=0;i<gray.length;i++){delta[i]=gray[i]-low[i];peak=Math.max(peak,Math.abs(delta[i]));if(gray[i]>=240)white++;if(gray[i]<=40)black++;}
 const threshold=Math.max(8,peak*.25);let darkCount=0,lightCount=0;for(const v of delta){if(v< -threshold)darkCount++;if(v>threshold)lightCount++;}
 const mode=white/gray.length>.6&&black/gray.length>.01?'dark':black/gray.length>.6&&white/gray.length>.01?'light':lightCount<darkCount*.25?'dark':darkCount<lightCount*.25?'light':'dual';
 const dark=Buffer.alloc(gray.length),light=Buffer.alloc(gray.length);for(let i=0;i<gray.length;i++){dark[i]=Math.max(0,Math.min(255,255+3*delta[i]));light[i]=Math.max(0,Math.min(255,255-3*delta[i]));}const pixels=mode==='dark'?dark:mode==='light'?light:Buffer.from(dark.map((v,i)=>Math.min(v,light[i])));
 return {pixels,dark,light,evidence:{method:'image_selected_signed_residual_gaussian15_gain3_white255',mode,dark_strong_pixels:darkCount,light_strong_pixels:lightCount,white_fraction:white/gray.length,black_fraction:black/gray.length,signal_threshold:threshold,dark_plane_sha256:sha256(dark),light_plane_sha256:sha256(light)}};
}
export async function flattenRelief(gray,w,h){return (await reliefNormalization(gray,w,h)).pixels;}
export function mappedRegion(region,binding){
 if(!validRegion(region)||!validRegion(binding.source_region))throw Error('surface_coordinate_invalid');
 const [x,y,w,h]=region,points=[];
 // A polar rectangle maps to a sector, NOT an affine rectangle. Retain the
// exact sector descriptor plus a sampled boundary for display only.
 for(let i=0;i<=16;i++)points.push([x+w*i/16,y]);for(let i=16;i>=0;i--)points.push([x+w*i/16,y+h]);
 const polygon=points.map(([u,v])=>{const [a,b]=mapUV(u,v,binding.transform),[tx,ty,sx,sy]=binding.source_region;return [tx+a*sx,ty+b*sy];});
 if(polygon.some(p=>p.some(v=>!Number.isFinite(v)||v<0||v>1)))throw Error('surface_coordinate_invalid');
 const encoded_polygon=polygon.map(([x,y])=>{const b=orientedToEncoded([x,y,1e-12,1e-12],binding.orientation);return [b[0],b[1]];});
 return {source_polygon:polygon,encoded_polygon,source_mapping:{derivative_region:region,transform:binding.transform,source_region:binding.source_region,orientation:binding.orientation},boundary_interpretation:'sampled_display_boundary_exact_parametric_mapping_retained'};
}
export async function makeDerivatives(gray,w,h,base,arcMask=null,band=null){
 raster(gray,w,h);const output=[];
 if(arcMask&&band?.status!=='selected')throw Error('radial_selection_required');
 const specs=arcMask?polarSpecs(w,h,arcMask,band):[0,1,2,3].map(turns=>({kind:'rotation',turns}));
 const detailNormalization=arcMask?null:await reliefNormalization(gray,w,h),normalized=arcMask?gray:detailNormalization.pixels;
 for(const spec of specs){
  let pixels,width,height;
  let polarOriginal=null,normalization=detailNormalization;
  if(arcMask){polarOriginal=unwrap(gray,w,h,spec);normalization=await reliefNormalization(polarOriginal,spec.width,spec.height);pixels=normalization.pixels;width=spec.width;height=spec.height;}
  else{const r=await sharp(normalized,{raw:{width:w,height:h,channels:1}}).rotate(spec.turns*90).greyscale().raw().toBuffer({resolveWithObject:true});pixels=r.data;width=r.info.width;height=r.info.height;}
  const png=await sharp(pixels,{raw:{width,height,channels:1}}).png().toBuffer();
  const transform={...spec,source_width:w,source_height:h,normalization:normalization.evidence};
  const verification=arcMask?polarOriginal:await sharp(gray,{raw:{width:w,height:h,channels:1}}).rotate(spec.turns*90).greyscale().raw().toBuffer();
  output.push({png,gray:pixels,verification_gray:verification,width,height,binding:{...base,parent_gray_sha256:sha256(gray),normalized_gray_sha256:sha256(arcMask?pixels:normalized),radial_profile_sha256:band?.profile_sha256??null,radial_selection_sha256:band?.selection_sha256??null,radial_coverage_sha256:band?.stroke_coverage?.sha256??null,png_sha256:sha256(png),gray_sha256:sha256(pixels),verification_gray_sha256:sha256(verification),width,height,transform}});
 }
 return output;
}
