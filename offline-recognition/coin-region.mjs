import sharp from 'sharp';
import {sha256} from './asset-integrity.mjs';
const options={limitInputPixels:25_000_000,failOn:'warning',animated:false};
const regionOK=r=>Array.isArray(r)&&r.length===4&&r.every(Number.isFinite)&&r.every(v=>v>=0&&v<=1)&&r[2]>0&&r[3]>0&&r[0]+r[2]<=1.0000001&&r[1]+r[3]<=1.0000001;
export function roiToOriented(region,transform){
 if(!regionOK(region)||!regionOK(transform))throw Error('coordinate_region_invalid');
 const [x,y,w,h]=region,[tx,ty,sx,sy]=transform;return [tx+x*sx,ty+y*sy,w*sx,h*sy];
}
// EXIF orientation is an explicit reversible coordinate transform. Boxes are
// axis-aligned in each space; no OCR coordinate is silently reused on EXIF data.
export function orientedToEncoded(region,orientation=1){
 if(!regionOK(region)||!Number.isInteger(orientation)||orientation<1||orientation>8)throw Error('coordinate_region_invalid');
 const [x,y,w,h]=region;
 return [[x,y,w,h],[1-x-w,y,w,h],[1-x-w,1-y-h,w,h],[x,1-y-h,w,h],[y,x,h,w],[y,1-x-w,h,w],[1-y-h,1-x-w,h,w],[1-y-h,x,h,w]][orientation-1].map(v=>Math.max(0,Math.min(1,v)));
}
export function sourceRegions(region,working,orientation){
 const source_region=roiToOriented(region,working.source_region);
 return {source_region,encoded_region:orientedToEncoded(source_region,orientation)};
}
export async function makeContext(original){
 const png=await sharp(original,options).rotate().flatten({background:'white'}).resize({width:1600,height:1600,fit:'inside',withoutEnlargement:true}).png().toBuffer();
 const {data,info}=await sharp(png).resize({width:640,height:640,fit:'inside',withoutEnlargement:true}).greyscale().blur(1.2).raw().toBuffer({resolveWithObject:true});
 return {png,gray:data,width:info.width,height:info.height,sha256:sha256(png),gray_sha256:sha256(data)};
}
export async function deriveCoinRegion(original,meta,context,localization,{boundaryProbe=false}={}){
 if(localization.status!=='localized'||!localization.circle)throw Error('unambiguous_coin_region_required');
 const orientation=meta.orientation??1,swap=orientation>=5,ow=swap?meta.height:meta.width,oh=swap?meta.width:meta.height;
 const {x,y,radius}=localization.circle,guard=boundaryProbe?Math.ceil(radius*.04)+6:3;
 // Inspection margin only: never enlarge the disk mask or safe text domain.
 // Clamp to REAL source pixels; the boundary verifier will expose missing probes.
 let left=Math.floor((x-radius-guard)*ow/context.width),top=Math.floor((y-radius-guard)*oh/context.height),right=Math.ceil((x+radius+guard)*ow/context.width),bottom=Math.ceil((y+radius+guard)*oh/context.height);
 if(boundaryProbe){left=Math.max(0,left);top=Math.max(0,top);right=Math.min(ow,right);bottom=Math.min(oh,bottom);}
 if(left<0||top<0||right>ow||bottom>oh||right<=left||bottom<=top)throw Error('coin_crop_out_of_bounds');
 const crop={left,top,width:right-left,height:bottom-top};
 const {data,info}=await sharp(original,options).rotate().flatten({background:'white'}).toColourspace('srgb').extract(crop).resize({width:1600,height:1600,fit:'inside',withoutEnlargement:true}).removeAlpha().raw().toBuffer({resolveWithObject:true});
 if(info.channels!==3)throw Error('coin_roi_pixel_format');
 const cx=(x*ow/context.width-left)/crop.width*info.width,cy=(y*oh/context.height-top)/crop.height*info.height,rx=radius*ow/context.width/crop.width*info.width,ry=radius*oh/context.height/crop.height*info.height;
 const unmasked_gray=await sharp(data,{raw:{width:info.width,height:info.height,channels:3}}).greyscale().raw().toBuffer();
 for(let yy=0;yy<info.height;yy++)for(let xx=0;xx<info.width;xx++)if(((xx+.5-cx)/rx)**2+((yy+.5-cy)/ry)**2>1)data.fill(255,(yy*info.width+xx)*3,(yy*info.width+xx)*3+3);
 const png=await sharp(data,{raw:{width:info.width,height:info.height,channels:3}}).png().toBuffer(),gray=await sharp(png).greyscale().raw().toBuffer();
 return {png,gray,unmasked_gray,working:{sha256:sha256(png),grayscale_sha256:sha256(gray),unmasked_grayscale_sha256:sha256(unmasked_gray),source_sha256:sha256(original),context_sha256:context.sha256,detection_grayscale_sha256:context.gray_sha256,width:info.width,height:info.height,coordinate_space:'coin_roi_normalized_xywh',source_coordinate_space:'oriented_original_normalized_xywh',encoded_coordinate_space:'encoded_original_normalized_xywh',source_photo_count:1,source_region:[left/ow,top/oh,crop.width/ow,crop.height/oh],
  derivation:{oriented_width:ow,oriented_height:oh,exif_orientation:orientation,crop_oriented_pixels:crop,operation_order:['exif_auto_orient','flatten_white','extract','resize_inside_1600_without_enlargement','white_mask_outside_estimated_disk'],mask:{center:[cx/info.width,cy/info.height],radii:[rx/info.width,ry/info.height],crop_guard_detection_pixels:guard,boundary_uncertainty_detection_pixels:3,rim_requires_unmasked_source_review:true},background_suppressed:true,independent_evidence:false}}};
}
