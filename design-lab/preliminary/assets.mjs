import sharp from 'sharp';
import {hash} from './contract.mjs';
// Forward-painted test marks, never real photographs or an OCR answer key.
const grids={A:['01110','10001','10001','11111','10001','10001','10001'],B:['11110','10001','10001','11110','10001','10001','11110'],'3':['11110','00001','00001','01110','00001','00001','11110'],'7':['11111','00001','00010','00100','01000','01000','01000']};
export const pixelFingerprint=(pixels,frame)=>hash(Buffer.concat([Buffer.from(`oriented-srgb-u8-dimensions/1:${frame.width}:${frame.height}:${frame.channels}\n`),pixels]));
function paintText(b,w,text,left,top,scale){for(const [n,char]of [...text].entries())for(let y=0;y<7;y++)for(let x=0;x<5;x++)if(grids[char][y][x]==='1')for(let yy=0;yy<scale;yy++)for(let xx=0;xx<scale;xx++)b[(top+y*scale+yy)*w+left+n*6*scale+x*scale+xx]=40;}
async function capture(n,object='A'){
 const w=400,h=400,b=Buffer.alloc(w*h);for(let y=0;y<h;y++)for(let x=0;x<w;x++){let v=30+(x*7+y*11+n*17)%19;if(n===4){if(y>175&&y<225&&x>45&&x<355)v=170+((x+n)%13)*4;}else if(Math.hypot(x-200,y-200)<=155)v=180+Math.round(30*(x*Math.cos(n)+y*Math.sin(n))/560);b[y*w+x]=v;}
 if(n!==4){paintText(b,w,object==='A'?'AB':'BA',145,155,8);paintText(b,w,'37',170,235,5);}
 const png=await sharp(b,{raw:{width:w,height:h,channels:1}}).png().toBuffer();return {bytes:png,width:w,height:h};
}
export async function makeSyntheticAssets(){
 const assets=[],data=new Map();
 async function add(id,bytes,meta){const decoded=await sharp(bytes).rotate().removeAlpha().toColourspace('srgb').raw().toBuffer({resolveWithObject:true}),pixels=decoded.data,source_frame={width:decoded.info.width,height:decoded.info.height,channels:decoded.info.channels,encoded_orientation:1,coordinate_space:'oriented_original_normalized_xywh',pixel_hash_method:'oriented-srgb-u8-dimensions/1'},a={photo_id:id,original_sha256:hash(bytes),pixels_sha256:pixelFingerprint(pixels,source_frame),source_frame,capture_event:meta.capture_event,source_group:meta.source_group,derived_from:meta.derived_from??null,object_fixture:meta.object_fixture,declared_view:meta.declared_view,provenance:'forward_synthetic_fixture_only',independence_in_real_world:'NOT_VERIFIED'};assets.push(a);data.set(id,{bytes,pixels});}
 for(let n=1;n<=6;n++){const {bytes}=await capture(n);await add('PHOTO-A'+n,bytes,{capture_event:'EXPOSURE-A'+n,source_group:'EXPOSURE-A'+n,object_fixture:'A',declared_view:n===4?'edge':n===2?'reverse':n===3||n===6?'detail':'obverse'});}
 await add('PHOTO-B1',(await capture(1,'B')).bytes,{capture_event:'EXPOSURE-B1',source_group:'EXPOSURE-B1',object_fixture:'B',declared_view:'obverse'});
 const first=data.get('PHOTO-A1').bytes;
 const reduced=await sharp(first).resize(360,360).png().toBuffer();
 await add('PHOTO-DERIVED',await sharp(reduced).resize(400,400).png().toBuffer(),{capture_event:'DERIVATION-A1',source_group:'EXPOSURE-A1',derived_from:'PHOTO-A1',object_fixture:'A',declared_view:'obverse'});
 await add('PHOTO-PIXEL-DUP',await sharp(first).png({compressionLevel:0}).toBuffer(),{capture_event:'UNTRUSTED-DUP-EVENT',source_group:'CLAIMED-NEW-EVENT',object_fixture:'A',declared_view:'obverse'});
 await add('PHOTO-BYTE-DUP',first,{capture_event:'UNTRUSTED-BYTE-EVENT',source_group:'CLAIMED-NEW-EVENT-2',object_fixture:'A',declared_view:'obverse'});
 return {assets,data,fixture_only:true,ocr_performed:false};
}
