import sharp from 'sharp';
import {verifyAssets} from './asset-integrity.mjs';
import {loadFont,renderText} from './font-render.mjs';
export const COIN_SCENES=['small-textured','strong-light','low-contrast','multiple-disks','clipped-disk','occluded-rim','no-disk','ellipse','crowded-disk'];
// Every pixel is generated. These are geometric test scenes, never specimens
// or evidence of recognition accuracy on embossed coin photographs.
export async function makeCoinScene(kind,{withText=true}={}){
 if(!COIN_SCENES.includes(kind))throw Error('fixture_not_allowed');
 const width=1200,height=900,gray=Buffer.alloc(width*height);let seed=0x9ca563;
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;gray[y*width+x]=kind==='low-contrast'?80:20+(seed>>>0)%75+((Math.floor(x/9)+Math.floor(y/7))%2)*25;}
 const disks=kind==='multiple-disks'?[{x:350,y:450,r:145},{x:850,y:450,r:125}]:[{x:kind==='clipped-disk'?30:650,y:450,r:kind==='crowded-disk'?365:125}];
 if(kind!=='no-disk')for(const c of disks)for(let y=Math.max(0,c.y-c.r);y<=Math.min(height-1,c.y+c.r);y++)for(let x=Math.max(0,Math.floor(c.x-c.r*(kind==='ellipse'?1.5:1)));x<=Math.min(width-1,Math.ceil(c.x+c.r*(kind==='ellipse'?1.5:1)));x++){
  const dx=(x-c.x)/(kind==='ellipse'?1.5:1),dy=y-c.y;if(dx*dx+dy*dy<=c.r*c.r&&!(kind==='occluded-rim'&&dx>0&&dy<0))gray[y*width+x]=kind==='low-contrast'?90:kind==='strong-light'?Math.round(155+95*(x-(c.x-c.r))/(c.r*2)):245;
 }
 let png=await sharp(gray,{raw:{width,height,channels:1}}).png().toBuffer();
 if(withText&&['small-textured','strong-light'].includes(kind)){
  const text=await renderText('2020\n1 CENT',loadFont(verifyAssets()['NotoSans-Regular.ttf']),{size:50,padding:4,spacing:14}),meta=await sharp(text).metadata();
  png=await sharp(png).composite([{input:text,left:650-Math.floor(meta.width/2),top:450-Math.floor(meta.height/2)}]).png().toBuffer();
 }
 if(withText&&kind==='crowded-disk'){
  const text=await renderText('2020',loadFont(verifyAssets()['NotoSans-Regular.ttf']),{size:19,padding:3}),meta=await sharp(text).metadata(),items=[];
  for(let y=140;y<770;y+=32)for(let x=310;x<990;x+=68)if(Math.hypot(x+meta.width/2-650,y+meta.height/2-450)<310)items.push({input:text,left:x,top:y});
  png=await sharp(png).composite(items).png().toBuffer();
 }
 return png;
}
export async function onSyntheticDisk(png){
 const meta=await sharp(png).metadata(),r=Math.ceil(Math.hypot(meta.width,meta.height)/2)+24,size=2*r+80;
 if(size>1600)throw Error('synthetic_disk_size_limit');
 const disk=Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><rect width="100%" height="100%" fill="#333"/><circle cx="${size/2}" cy="${size/2}" r="${r}" fill="white"/></svg>`);
 return sharp(disk).composite([{input:png,left:Math.floor((size-meta.width)/2),top:Math.floor((size-meta.height)/2)}]).png().toBuffer();
}
