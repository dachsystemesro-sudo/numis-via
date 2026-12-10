// Closed forward generator; no file/URL/image input or user text parameter.
import sharp from 'sharp';
import {verifyAssets} from '../offline-recognition/asset-integrity.mjs';
import {loadFont,renderText} from '../offline-recognition/font-render.mjs';
import {fixedPhoto,sha256,LIMITS} from './policy.mjs';
export async function makePhoto(id){
 fixedPhoto(id);const width=800,height=800,radius=330,center=[400,400],font=loadFont(verifyAssets()['NotoSans-Regular.ttf']);
 const exposure=/^A[1-6]$/.test(id)?Number(id[1]):1;
 // Generator labels are deliberately fictional and have no catalogue semantics.
 const text=id==='B1'?'MAPLE\n6824':id==='CONFLICT'?'RAVEN\n6834':id==='BLANK'||id==='EDGE'?'':id==='PARTIAL'?'RAVEN\n47 ?':'RAVEN\n4738';
 const canvas=Buffer.alloc(width*height*3);for(let y=0;y<height;y++)for(let x=0;x<width;x++){const disk=Math.hypot(x+.5-400,y+.5-400)<=radius,edge=id==='EDGE';let v=edge?(y>350&&y<450&&x>70&&x<730?180+(x%9)*3:35):disk?210+Math.round((exposure-3)*(x-400)/150):28+(x*3+y*7+exposure*17)%19;v=Math.max(0,Math.min(255,v));canvas.fill(v,(y*width+x)*3,(y*width+x)*3+3);}
 let bytes=await sharp(canvas,{raw:{width,height,channels:3}}).png().toBuffer();
 if(text){const patch=await renderText(text,font,{size:60,padding:15,spacing:22});const m=await sharp(patch).metadata();bytes=await sharp(bytes).composite([{input:patch,left:Math.floor((800-m.width)/2),top:Math.floor((800-m.height)/2)}]).png().toBuffer();}
 if(id==='PHONE')bytes=await sharp(bytes).blur(1.2).jpeg({quality:43}).toBuffer();
 if(id==='DERIVED'){const reduced=await sharp(bytes).resize(600,600).png().toBuffer();bytes=await sharp(reduced).resize(800,800).png().toBuffer();}
 if(id==='DUPLICATE')return {...await makePhoto('A1'),id,exposure:'CLAIMED-DUPLICATE',source_group:'A1',derived_from:'A1'};
 if(id==='PIXEL-DUPLICATE'){const first=await makePhoto('A1');bytes=await sharp(first.bytes).png({compressionLevel:0}).toBuffer();}
 const decoded=await sharp(bytes).rotate().removeAlpha().toColourspace('srgb').raw().toBuffer(),pixels_sha256=sha256(Buffer.concat([Buffer.from('oriented-srgb-u8-dimensions/1:800:800:3\n'),decoded]));
 // Fixed *declared diagnostic region*, not automatic coin localization. It is
 // inside the generator's true .97 disk; all exterior coverage stays unknown.
 const region={left:210,top:270,width:380,height:260},view=id==='EDGE'?'edge':'obverse';
 if(view!=='edge')for(const [x,y]of [[210,270],[590,270],[210,530],[590,530]])if(Math.hypot(x-400,y-400)/radius>LIMITS.safe_outer)throw Error('fixture_region_outside_safe_domain');
 return {id,bytes,width,height,original_sha256:sha256(bytes),pixels_sha256,exposure:id==='PIXEL-DUPLICATE'?'CLAIMED-PIXEL-DUPLICATE':id==='DERIVED'?'DERIVATION-A1':id,source_group:['PIXEL-DUPLICATE','DERIVED'].includes(id)?'A1':id,derived_from:id==='DERIVED'?'A1':null,object_fixture:id==='B1'?'B':'A',adversarial_declared_same_object:id==='CONFLICT',view,region,geometry:{origin:'forward_generator_not_localization',center,radius,safe_outer:.97},truth:{text,role:'export_test_oracle_only_never_passed_to_ocr_or_geometry',independence:'separate_forward_exposures_not_real_world_proof'}};
}
export function provenance(photo){const {bytes,truth,...p}=photo;return {...p,provenance:'closed_forward_generator/1',real_photo_supported:false};}
