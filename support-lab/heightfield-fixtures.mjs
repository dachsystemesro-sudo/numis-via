// Generator A: actual font masks -> finite-difference metal height field.
// Generator outputs are oracle-only; the worker receives pixels, never labels.
import sharp from 'sharp';import {verifyAssets} from '../offline-recognition/asset-integrity.mjs';import {cameraPair} from './camera.mjs';
export async function heightfield(c){
 const w=c.split==='development'?384:416,h=320,cx=c.condition==='partial'?26:w/2+(c.seed%21)-10,cy=158+(c.seed%17)-8,r=88+c.seed%19;
 const a=verifyAssets(),text=['KQ8','MX4','ZR7'][c.seed%3],mask=Buffer.alloc(w*h),glyph=await sharp({text:{text,font:'Noto Sans 24',fontfile:a['NotoSans-Regular.ttf'],rgba:true}}).extractChannel(3).raw().toBuffer({resolveWithObject:true});
 for(let n=0;n<10;n++){const angle=n*Math.PI/5+c.seed*.02,x=Math.round(cx+Math.cos(angle)*r*.72-glyph.info.width/2),y=Math.round(cy+Math.sin(angle)*r*.72-glyph.info.height/2);for(let j=0;j<glyph.info.height;j++)for(let i=0;i<glyph.info.width;i++){const xx=x+i,yy=y+j;if(xx>0&&xx<w-1&&yy>0&&yy<h-1&&Math.hypot(xx-cx,yy-cy)<r*.96)mask[yy*w+xx]=Math.max(mask[yy*w+xx],glyph.data[j*glyph.info.width+i]);}}
 // Irregular non-font symbols and dots are not replaced with OCR answers.
 for(let y=-15;y<=15;y++)for(let x=-25;x<=25;x++)if((Math.abs(x*2-y)<2||Math.abs(x+y*2)<2||x*x+y*y<5)){const xx=Math.round(cx+x),yy=Math.round(cy+y);if(xx>1&&xx<w-1&&yy>1&&yy<h-1)mask[yy*w+xx]=220;}
 const height=Float32Array.from(mask,v=>v/255),out=Buffer.alloc(w*h),plain=Buffer.alloc(w*h),theta=(c.seed%360)*Math.PI/180;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x,dx=x-cx,dy=y-cy,d=Math.hypot(dx,dy),q=d/r;let inside=d<r;
  if(c.condition==='edge')inside=Math.abs(dx)<135&&Math.abs(dy)<12;if(c.condition==='detail')inside=d<250;if(c.condition==='washer'&&q<.25)inside=false;
  const noise=(((x*193+y*73+c.seed)%67)/67-.5)*8,background=c.condition==='carpet'?45+22*Math.sin(x*1.3+y*.17)*Math.cos(y*.91):c.condition==='wood'?45+15*Math.sin(y*.2+Math.sin(x*.02)):35;
  if(!inside){out[i]=plain[i]=Math.round(background+noise);continue;}
  const side=c.condition==='side_light'?.65:.25,base=165+side*dx/r*70+(c.condition==='low_contrast'?-95:0),rim=Math.abs(q-.965)<.012?-28:0,second=c.condition==='double_rim'&&Math.abs(q-.90)<.015?-35:0,decor=c.condition==='ornament'?25*Math.sin(q*65):0,glare=c.condition==='glare'?75*Math.exp(-((dx-30)**2+(dy+15)**2)/1500):0;
  const wear=c.condition==='wear'&&Math.sin(x*.77+y*.53)>.3?.1:1,gradX=(height[i+1]??0)-(height[i-1]??0),gradY=(height[i+w]??0)-(height[i-w]??0),effect=(height[i]*-36+50*(gradX*Math.cos(theta)+gradY*Math.sin(theta)))*wear;
  const b=base+rim+second+decor+glare+noise;plain[i]=Math.max(0,Math.min(255,Math.round(b)));out[i]=Math.max(0,Math.min(255,Math.round(b+(c.condition==='blank'?0:effect))));
 }
 const f=await cameraPair(out,plain,w,h,c.condition);return {...f,oracle:{circle:{x:cx,y:cy,radius:r},positive_full_disk:!['edge','detail','partial','washer','button'].includes(c.condition),text_literal:text,visible_support:f.support,generator:'heightfield_font',condition:c.condition}};
}
