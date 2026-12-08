import sharp from 'sharp';
import {loadFont,renderText} from './font-render.mjs';
import {verifyAssets} from './asset-integrity.mjs';
// Independent forward placement of character stencils. Does not import polar
// mapping, radial selection, OCR, templates or production fixture generators.
const grids={F:['11111','10000','10000','11110','10000','10000','10000'],H:['10001','10001','10001','11111','10001','10001','10001'],R:['11110','10001','10001','11110','10100','10010','10001'],K:['10001','10010','10100','11000','10100','10010','10001'],M:['10001','11011','10101','10101','10001','10001','10001'],L:['10000','10000','10000','10000','10000','10000','11111']};
export const CASES=[
 {id:'forward-zero',font:'grid',angle:0,radial:.78},
 {id:'forward-pi-serif',font:'serif',angle:Math.PI,radial:.78},
 {id:'forward-noto',font:'noto',angle:.5,radial:.78},
 {id:'outer-domain-stress',font:'noto',angle:0,radial:.94},
 {id:'inner-domain-stress',font:'grid',angle:Math.PI,radial:.48},
 {id:'relief-left',font:'grid',angle:0,radial:.78,light:[1,0]},
 {id:'relief-right',font:'serif',angle:Math.PI,radial:.78,light:[-1,0]},
 {id:'worn-and-missing',font:'grid',angle:.8,radial:.78,worn:true,missing:true}
];
async function stencil(char,type){if(type==='noto'){const png=await renderText(char,loadFont(verifyAssets()['NotoSans-Regular.ttf']),{size:42,padding:4});const r=await sharp(png).greyscale().raw().toBuffer({resolveWithObject:true});return {gray:r.data,w:r.info.width,h:r.info.height};}
 const w=42,h=54,gray=Buffer.alloc(w*h,255);for(let y=0;y<7;y++)for(let x=0;x<5;x++)if(grids[char][y][x]==='1')for(let yy=0;yy<6;yy++)for(let xx=0;xx<6;xx++){let left=5+x*6+xx,top=5+y*6+yy;gray[top*w+left]=0;if(type==='serif'&&(y===0||y===6)&&yy<2){gray[top*w+Math.max(0,left-2)]=0;gray[top*w+Math.min(w-1,left+2)]=0;}}return {gray,w,h};}
export async function forwardScene(spec){
 const size=800,radius=330,text='FHRKML',labels=new Uint8Array(size*size),height=Buffer.alloc(size*size,255),planned=Array(6).fill(0),letterAngles=[];
 for(let j=0;j<text.length;j++){const s=await stencil(text[j],spec.font),angle=spec.angle+(j-(text.length-1)/2)*.17;letterAngles.push(angle);const tangent=[-Math.sin(angle),Math.cos(angle)],inward=[-Math.cos(angle),-Math.sin(angle)];const seen=new Set();
  for(let y=0;y<s.h;y++)for(let x=0;x<s.w;x++)if(s.gray[y*s.w+x]<170){if(spec.missing&&j===2&&x>s.w*.4&&x<s.w*.6)continue;if(spec.worn&&(x*11+y*7+j)%9===0)continue;const lx=x-s.w/2,ly=y-s.h/2,xx=Math.round(400+radius*spec.radial*Math.cos(angle)+lx*tangent[0]+ly*inward[0]),yy=Math.round(400+radius*spec.radial*Math.sin(angle)+lx*tangent[1]+ly*inward[1]);for(let dy=0;dy<2;dy++)for(let dx=0;dx<2;dx++){const px=xx+dx,py=yy+dy;if(px<0||py<0||px>=size||py>=size)continue;const i=py*size+px;seen.add(i);if(Math.hypot(px-400,py-400)<=radius){labels[i]=j+1;height[i]=0;}}}planned[j]=seen.size;
 }
 const gray=Buffer.alloc(size*size,30),support=new Uint8Array(size*size);for(let y=1;y<size-1;y++)for(let x=1;x<size-1;x++){const i=y*size+x;if(Math.hypot(x-400,y-400)>radius)continue;if(!spec.light){gray[i]=height[i]===0?25:235;support[i]=labels[i];}else{const base=150+35*x/size,g=.32*((height[i+1]-height[i-1])*spec.light[0]+(height[i+size]-height[i-size])*spec.light[1]);gray[i]=Math.max(0,Math.min(255,Math.round(base+g)));if(Math.abs(g)>=10)support[i]=labels[i]||labels[i-1]||labels[i+1]||labels[i-size]||labels[i+size];}}
 return {png:await sharp(gray,{raw:{width:size,height:size,channels:1}}).png().toBuffer(),gray,support,labels,width:size,height:size,letterAngles,planned,truth:{generator:'independent_forward_stencils/1',spec,letters:[...text],letter_angles:letterAngles,intended_pixels:planned,source_is_synthetic:true,not_provided_to_recognizer:true,not_an_independent_expert_blind_test:true}};
}
