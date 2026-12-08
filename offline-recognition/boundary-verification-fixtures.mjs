import sharp from 'sharp';
export const BOUNDARY_SCENES=Object.freeze(['clean','rough-background','vertical-near','vertical-crossing','rim','glint','damaged-edge','weak-letters','perimeter-sign','low-contrast','no-disk','two-disks']);
// Forward raster truth is frozen BEFORE verification; never passed to it.
export async function makeBoundaryScene(kind,{turns=0,dark=false}={}){
 if(!BOUNDARY_SCENES.includes(kind)||!Number.isInteger(turns)||turns<0||turns>3)throw Error('boundary_fixture_invalid');
 const w=400,h=400,c=200,r=150,gray=Buffer.alloc(w*h);let seed=0x9aca34;const signPixels=[];
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;
  let xx=x,yy=y;for(let t=0;t<turns;t++)[xx,yy]=[w-1-yy,xx];
  const rr=Math.hypot(xx+.5-c,yy+.5-c)/r,a=Math.atan2(yy+.5-c,xx+.5-c);let v=30;
  if(kind==='rough-background'||kind.startsWith('vertical'))v=15+(seed>>>0)%60+((Math.floor(xx/7)+Math.floor(yy/5))%2)*18;
  const disk=kind!=='no-disk'&&rr<=1;
  if(disk)v=kind==='low-contrast'?45:205;
  if(kind==='rim'&&disk&&rr>.92&&rr<.96)v=120;
  if(kind==='glint'&&rr>.94&&rr<=1.015&&Math.abs(a+.7)<.19)v=250;
  if(kind==='damaged-edge'&&rr>.94&&Math.abs(a)<.16)v=30;
  if(kind==='vertical-near'&&xx>=357&&xx<360)v=245;
  if(kind==='vertical-crossing'&&xx>=348&&xx<351)v=245;
  // Faint 2-pixel relief and a tiny real perimeter stroke are kept verbatim.
  if(kind==='weak-letters'&&disk&&yy>=194&&yy<196&&xx>=337&&xx<345){v=189;signPixels.push([x,y]);}
  if(kind==='perimeter-sign'&&xx===346&&yy===200){v=170;signPixels.push([x,y]);}
  if(kind==='two-disks'&&Math.hypot(xx-90,yy-90)<30)v=205;
  gray[y*w+x]=dark?255-v:v;
 }
 const truth={kind,turns,dark,width:w,height:h,circle:{center:[c,c],radius:r},sign_pixels:signPixels,source:'forward_synthetic_only',semantic_label_not_provided_to_verifier:true};
 return {gray,width:w,height:h,mask:{center:[.5,.5],radii:[r/w,r/h]},truth,png:await sharp(gray,{raw:{width:w,height:h,channels:1}}).png().toBuffer()};
}
