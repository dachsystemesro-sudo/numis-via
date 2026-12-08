import sharp from 'sharp';
// Original forward-painted geometry and stencil marks. No production localizer,
// radial selector, inverse polar mapper, OCR or catalogue is imported here.
export const BACKGROUNDS=['plain','carpet','wood','textured-table','vertical-lines','mixed-texture'];
export const CAPTURES=['even','uneven-light','phone-jpeg','dim-phone'];
export const CONTENTS=['blank','central-text','perimeter-text'];
const glyphs=['11111100001000011110100001000010000','10001100011000111111100011000110001','11110100011000111110101001001010001','10001100101010011000101001001010001','10001110111010110101100011000110001','10000100001000010000100001000011111'];
export function usabilitySpecs(){
 const a=[];for(const background of BACKGROUNDS)for(const capture of CAPTURES){for(const content of CONTENTS)for(const variant of [0,1])a.push({id:`${background}-${capture}-${content}-${variant}`,background,capture,content,variant,kind:'single'});for(const kind of ['no-disk','multiple','clipped','unsafe-sign'])a.push({id:`${background}-${capture}-${kind}`,background,capture,content:kind==='unsafe-sign'?'unsafe-sign':'central-text',variant:0,kind});}a.push({id:'wood-even-weak-second-control',background:'wood',capture:'even',content:'central-text',variant:0,kind:'multiple-weak'});return a;
}
export async function makeUsabilityScene(spec){
 if(spec.kind==='multiple-weak'){
  const s=await makeUsabilityScene({...spec,kind:'single'}),gray=await sharp(s.bytes).greyscale().raw().toBuffer();
  for(let y=25;y<125;y++)for(let x=375;x<475;x++)gray[y*480+x]=Math.hypot(x-425,y-75)<=35?76:50;
  const bytes=await sharp(gray,{raw:{width:480,height:360,channels:1}}).png().toBuffer();return {...s,bytes,png:bytes,truth:{...s.truth,spec:{...spec},circles:[...s.truth.circles,{x:425,y:75,r:35}],expected_unique_disk:false,requires_rejection:true,adversarial_control:'weak_second_disk_supported_by_one_intensity_level'}};
 }
 if(!BACKGROUNDS.includes(spec.background)||!CAPTURES.includes(spec.capture)||!['single','no-disk','multiple','clipped','unsafe-sign'].includes(spec.kind)||![0,1].includes(spec.variant))throw Error('usability_fixture_invalid');
 const width=480,height=360,gray=Buffer.alloc(width*height),support=new Uint8Array(gray.length);let seed=0x9aca34^(spec.variant*123457),dark=spec.variant===1;
 const circles=spec.kind==='no-disk'?[]:spec.kind==='multiple'?[{x:135,y:180,r:83},{x:350,y:180,r:79}]:[{x:spec.kind==='clipped'?45:spec.variant?290:227,y:spec.variant?172:185,r:spec.variant?132:107}];
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;const noise=(seed>>>0)%100/100;
  let v=42;
  if(spec.background==='carpet')v=22+55*noise+32*((Math.floor(x/9)+Math.floor(y/7))%2);
  if(spec.background==='wood')v=60+30*Math.sin(x*.15+Math.sin(y*.025)*3)+15*Math.sin(x*.4+y*.015)+8*noise;
  if(spec.background==='textured-table')v=55+25*Math.sin(x*.7)*Math.sin(y*.8)+40*noise;
  if(spec.background==='vertical-lines')v=22+45*noise+25*((Math.floor(x/11)+Math.floor(y/7))%2);
  if(spec.background==='mixed-texture')v=35+25*Math.sin(x*.16+y*.08)+45*noise+20*((Math.floor(x/8)+Math.floor(y/9))%2);
  if(spec.background==='vertical-lines'&&circles.length){const xx=circles[0].x+circles[0].r+8;if(x>=xx&&x<xx+3)v=245;}
  for(const c of circles)if(Math.hypot(x+.5-c.x,y+.5-c.y)<=c.r)v=210;
  if(spec.capture==='uneven-light')v*=.65+.5*x/width;
  if(spec.capture==='dim-phone')v*=.65;
  gray[y*width+x]=Math.max(0,Math.min(255,Math.round(dark?255-v:v)));
 }
 if(spec.content!=='blank')for(const c of circles){
  const radius=c.r*(spec.content==='perimeter-text'?.89:spec.content==='unsafe-sign'?.966:.72),scale=spec.content==='perimeter-text'?1:2;
  for(let n=0;n<6;n++){const a=-.62+n*.25,tx=-Math.sin(a),ty=Math.cos(a),ix=-Math.cos(a),iy=-Math.sin(a),g=glyphs[n];
   for(let y=0;y<7;y++)for(let x=0;x<5;x++)if(g[y*5+x]==='1')for(let yy=0;yy<scale;yy++)for(let xx=0;xx<scale;xx++){
    const u=(x-2.5)*scale+xx,v=(y-3.5)*scale+yy,px=Math.round(c.x+radius*Math.cos(a)+u*tx+v*ix),py=Math.round(c.y+radius*Math.sin(a)+u*ty+v*iy);
    if(px<0||py<0||px>=width||py>=height||Math.hypot(px+.5-c.x,py+.5-c.y)>c.r)continue;const i=py*width+px;gray[i]=dark?235:25;support[i]=n+1;
   }
  }
 }
 let png=await sharp(gray,{raw:{width,height,channels:1}}).png().toBuffer(),bytes=png;
 if(['phone-jpeg','dim-phone'].includes(spec.capture))bytes=await sharp(png).blur(spec.capture==='dim-phone'?1.0:.6).jpeg({quality:spec.capture==='dim-phone'?38:55,chromaSubsampling:'4:2:0'}).toBuffer();
 const truth={schema:'forward-usability-truth/1',spec:{...spec},width,height,circles,visible_glyph_support_pixels:support.reduce((a,b)=>a+(b?1:0),0),support_space:'forward_stencil_before_camera_degradation_same_pixel_coordinates',capture_is_emulated_not_measured_phone_data:true,expected_unique_disk:spec.kind==='single'||spec.kind==='unsafe-sign',requires_rejection:spec.kind!=='single',text_expected:spec.content!=='blank'&&circles.length>0,semantic_identity:null,labels_not_supplied_to_engine:true};
 return {bytes,png,support,width,height,truth};
}
