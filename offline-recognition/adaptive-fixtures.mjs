import sharp from 'sharp';
import {verifyAssets} from './asset-integrity.mjs';
import {loadFont,renderText} from './font-render.mjs';
// Original procedural grid typefaces, not a copied font or specimen legend.
const glyphs={H:['10001','10001','10001','11111','10001','10001','10001'],I:['11111','00100','00100','00100','00100','00100','11111'],K:['10001','10010','10100','11000','10100','10010','10001'],L:['10000','10000','10000','10000','10000','10000','11111'],M:['10001','11011','10101','10101','10001','10001','10001'],T:['11111','00100','00100','00100','00100','00100','00100'],X:['10001','10001','01010','00100','01010','10001','10001'],Y:['10001','10001','01010','00100','00100','00100','00100']};
export const ADAPTIVE_CASES=[
 {id:'sans-seam-zero',font:'noto-sans',angle:0,radial:.78,light:null},
 {id:'grid-seam-pi',font:'grid-sans',angle:Math.PI,radial:.68,light:null},
 {id:'serif-wear',font:'grid-serif',angle:.7,radial:.84,light:null,worn:true},
 {id:'relief-left',font:'grid-sans',angle:0,radial:.78,light:[1,0]},
 {id:'relief-right',font:'grid-serif',angle:Math.PI,radial:.78,light:[-1,0]},
 {id:'relief-diagonal',font:'noto-sans',angle:1,radial:.78,light:[.7,.7]},
 {id:'incomplete',font:'grid-sans',angle:0,radial:.78,light:null,incomplete:true}
];
async function textRaster(text,font){
 if(font==='noto-sans'){const png=await renderText(text,loadFont(verifyAssets()['NotoSans-Regular.ttf']),{size:42,padding:4});return sharp(png).greyscale().raw().toBuffer({resolveWithObject:true});}
 const scale=7,width=text.length*6*scale+8,height=57,data=Buffer.alloc(width*height,255);
 for(const [j,char] of [...text].entries())for(let y=0;y<7;y++)for(let x=0;x<5;x++)if(glyphs[char][y][x]==='1')for(let yy=0;yy<scale;yy++){const left=4+j*6*scale+x*scale;data.fill(0,(4+y*scale+yy)*width+left,(4+y*scale+yy)*width+left+scale-1);if(font==='grid-serif'&&(y===0||y===6)&&yy<2)data.fill(0,(4+y*scale+yy)*width+Math.max(0,left-2),(4+y*scale+yy)*width+left+scale+1);}
 return {data,info:{width,height}};
}
export async function makeAdaptiveFixture(id){
 const spec=ADAPTIVE_CASES.find(c=>c.id===id);if(!spec)throw Error('fixture_not_allowed');
 let seed=0x75ac91;const alphabet=Object.keys(glyphs),text=Array.from({length:8},()=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return alphabet[(seed>>>0)%alphabet.length];}).join('');
 const size=800,radius=330,fullWidth=Math.ceil(2*Math.PI*radius*spec.radial),bandHeight=Math.ceil(radius*.22),t=await textRaster(text,spec.font),strip=Buffer.alloc(fullWidth*bandHeight,255);
 for(let y=0;y<t.info.height;y++)for(let x=0;x<t.info.width;x++){let v=t.data[y*t.info.width+x];if(spec.worn&&(x*17+y*13)%11===0)v=Math.max(v,190);if(spec.incomplete&&x>t.info.width*.4&&x<t.info.width*.55)v=255;const xx=((Math.floor(spec.angle/(2*Math.PI)*fullWidth-t.info.width/2)+x)%fullWidth+fullWidth)%fullWidth,yy=Math.floor((bandHeight-t.info.height)/2)+y;if(yy>=0&&yy<bandHeight)strip[yy*fullWidth+xx]=v;}
 const gray=Buffer.alloc(size*size,30);for(let y=0;y<size;y++)for(let x=0;x<size;x++){const dx=x-size/2,dy=y-size/2,r=Math.hypot(dx,dy);if(r>radius)continue;const angle=(Math.atan2(dy,dx)+Math.PI*2)%(Math.PI*2),u=angle/(Math.PI*2),v=(spec.radial+.11-r/radius)/.22;gray[y*size+x]=v>=0&&v<1?strip[Math.floor(v*bandHeight)*fullWidth+Math.min(fullWidth-1,Math.floor(u*fullWidth))]:255;}
 if(spec.light){const out=Buffer.from(gray);for(let y=1;y<size-1;y++)for(let x=1;x<size-1;x++){const i=y*size+x;if(Math.hypot(x-size/2,y-size/2)>=radius-2)continue;const gradient=(gray[i+1]-gray[i-1])*spec.light[0]+(gray[i+size]-gray[i-size])*spec.light[1];out[i]=Math.max(0,Math.min(255,Math.round(155+30*x/size+.3*gradient)));}return sharp(out,{raw:{width:size,height:size,channels:1}}).png().toBuffer();}
 return sharp(gray,{raw:{width:size,height:size,channels:1}}).png().toBuffer();
}
