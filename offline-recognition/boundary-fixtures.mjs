import sharp from 'sharp';
import {forwardScene} from './radial-coverage-fixtures.mjs';
// Forward raster painting and fixed pixel annotations, independent of the
// selector/remapper/segmentation. Context labels NEVER enter the recognizer.
export const BOUNDARY_CONTEXTS=['letter-stroke','rim','noise','damage','glint'];
export async function makeBoundaryFixture(kind,{boundary='outer',turns=0}={}){
 if(!BOUNDARY_CONTEXTS.includes(kind)||!['inner','outer'].includes(boundary)||!Number.isInteger(turns)||turns<0||turns>3)throw Error('boundary_fixture_invalid');
 const w=400,h=400,base=kind==='glint'?145:235,b=Buffer.alloc(w*h,30),mask={center:[.5,.5],radii:[.45,.45]},inner=.65,outer=.90;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(Math.hypot(x+.5-200,y+.5-200)<=180)b[y*w+x]=base;
 const px=boundary==='outer'?362:317,ink=kind==='glint'?245:25;
 // Context is separate from the tiny blocking pixels. Worn/faint context
 // cannot justify ignoring them or assigning a semantic interpretation.
 if(kind==='letter-stroke')for(let y=182;y<=215;y++)for(let x=px-23;x<px-12;x++)if(x<px-20||y<185||y>=197&&y<=199)b[y*w+x]=25;
 if(kind==='rim')for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(Math.abs(Math.hypot(x+.5-200,y+.5-200)-(boundary==='outer'?162:117))<.7)b[y*w+x]=base-5;
 if(kind==='damage')for(let n=0;n<24;n++)b[(228+n%4)*w+px-25+n]=base-6;
 if(kind==='glint')for(let y=184;y<215;y++)for(let x=px-25;x<px-12;x++)b[y*w+x]=base+Math.round(4*(x-(px-25))/13);
 const pixels=[[px-1,199],[px,199],[px,200]];for(const [x,y]of pixels)b[y*w+x]=ink;
 let gray=b,truth=pixels;for(let t=0;t<turns;t++){const out=Buffer.alloc(w*h);for(let y=0;y<h;y++)for(let x=0;x<w;x++)out[x*w+(w-1-y)]=gray[y*w+x];gray=out;truth=truth.map(([x,y])=>[w-1-y,x]);}
 const png=await sharp(gray,{raw:{width:w,height:h,channels:1}}).png().toBuffer();
 return {gray,png,width:w,height:h,mask,inner,outer,truth:{schema:'forward-boundary-fixture/1',source:'original_procedural_raster',context_hypothesis:kind,boundary,turns,blocking_pixels:truth,not_supplied_to_algorithm:true,context_is_not_runtime_semantic_proof:true}};
}
export async function makeBoundaryFaceFixture(){
 const s=await forwardScene({id:'forward-face-with-tiny-fragment',font:'grid',angle:0,radial:.78}),gray=Buffer.from(s.gray),pixels=[[97,399],[98,399],[97,400]];
 for(const [x,y]of pixels)gray[y*s.width+x]=25;
 return {png:await sharp(gray,{raw:{width:s.width,height:s.height,channels:1}}).png().toBuffer(),truth:{blocking_pixels:pixels,not_supplied_to_algorithm:true,source:'forward_stencils_and_fixed_source_pixels'}};
}
