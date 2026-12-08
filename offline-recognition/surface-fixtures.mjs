import sharp from 'sharp';
import {verifyAssets} from './asset-integrity.mjs';
import {loadFont,renderText} from './font-render.mjs';
// Original generated scenes using the pinned OFL font. No specimen images.
export async function makeSurfaceFixture(kind){
 const font=loadFont(verifyAssets()['NotoSans-Regular.ttf']);
 if(kind==='arc'){
  const size=800,radius=330,width=Math.ceil(Math.PI*radius*.96),height=Math.ceil(radius*.36),text=await renderText('REPUBLICA TEST',font,{size:44,padding:10}),m=await sharp(text).metadata();
  const strip=await sharp({create:{width,height,channels:3,background:'white'}}).composite([{input:text,left:Math.floor((width-m.width)/2),top:Math.floor((height-m.height)/2)}]).greyscale().raw().toBuffer(),gray=Buffer.alloc(size*size,30);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
   const dx=x-size/2,dy=y-size/2,r=Math.hypot(dx,dy);if(r>radius)continue;gray[y*size+x]=255;
   const a=Math.atan2(dy,dx),u=a/Math.PI,v=(radius*.96-r)/(radius*.36);if(u>=0&&u<1&&v>=0&&v<1)gray[y*size+x]=strip[Math.floor(v*height)*width+Math.floor(u*width)];
  }
  return sharp(gray,{raw:{width:size,height:size,channels:1}}).png().toBuffer();
 }
 const text=kind==='edge'?'EDGE TEST':kind==='competing'?'1987 2004':kind==='incomplete'?'19?7':'1987';
 const png=await renderText(text,font,{size:70,padding:40});
 if(kind==='plain'||kind==='edge'||kind==='competing'||kind==='incomplete')return png;
 if(!['relief-left','relief-right','relief-top','rotated','blank'].includes(kind))throw Error('fixture_not_allowed');
 if(kind==='blank')return sharp({create:{width:400,height:200,channels:3,background:'#999'}}).png().toBuffer();
 const {data,info}=await sharp(png).greyscale().raw().toBuffer({resolveWithObject:true}),out=Buffer.alloc(data.length);
 for(let y=0;y<info.height;y++)for(let x=0;x<info.width;x++){const i=y*info.width+x,a=data[Math.max(0,i-1)],b=data[Math.min(data.length-1,i+1)],c=data[Math.max(0,i-info.width)],d=data[Math.min(data.length-1,i+info.width)],gradient=kind==='relief-top'?(d-c):(b-a)*(kind==='relief-right'?-1:1);out[i]=Math.round(Math.max(0,Math.min(255,110+55*x/info.width+.35*gradient)));}
 return sharp(out,{raw:{width:info.width,height:info.height,channels:1}}).rotate(kind==='rotated'?90:0).png().toBuffer();
}
