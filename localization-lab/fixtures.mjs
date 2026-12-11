// Independent analytic raster generator. Neither localizer imports this module.
// Oracle masks and parameters are held by the evaluator, never sent to workers.
import sharp from 'sharp';
export const CONDITIONS=Object.freeze(['plain','carpet','wood','table','vertical','shadow','glare','relief','competing_rings','weak_boundary','occluded','clipped','edge','detail','two_disks','no_coin','circle_decoy','small','large','rotated','phone','dim_phone','rim_glyph','blank_disk']);
export function cases(split){if(!['development','holdout'].includes(split))throw Error('split_required');return CONDITIONS.flatMap((condition,i)=>[0,1,2].map(j=>({id:split+'-'+condition+'-'+j,condition,seed:(split==='development'?17011:89071)+i*137+j*7919,split})));}
const clamp=v=>Math.max(0,Math.min(255,Math.round(v)));
export async function makeFixture(c){
 if(!cases(c.split).some(x=>x.id===c.id&&x.seed===c.seed))throw Error('closed_synthetic_case_required');
 const textured=['carpet','table','vertical'].includes(c.condition),w=textured?640:c.split==='holdout'?416:384,h=textured?480:c.split==='holdout'?352:320,k=c.seed%3,angle=(c.seed%359)*Math.PI/180,cx=c.condition==='clipped'?22:w/2+(c.seed%19)-9,cy=h/2+(c.seed%13)-6,r=c.condition==='small'?34:c.condition==='large'?136:Math.floor(Math.min(w,h)*.29)+k*9;
 const g=Buffer.alloc(w*h),support=Buffer.alloc(w*h),negative=['edge','detail','two_disks','no_coin','circle_decoy','clipped','occluded'].includes(c.condition),a=Math.cos(angle),b=Math.sin(angle);
 let state=c.seed>>>0;const rand=()=>{state=(1664525*state+1013904223)>>>0;return state/4294967296;};
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const i=y*w+x,dx=x-cx,dy=y-cy,d=Math.hypot(dx,dy),theta=Math.atan2(dy,dx),rr=d/r,xx=dx*a+dy*b,yy=-dx*b+dy*a;
  let bg=36;
  if(['carpet','phone','dim_phone'].includes(c.condition))bg+=24*Math.sin(x*1.1+y*.31)+19*Math.cos(y*1.37-x*.27)+rand()*28;
  if(c.condition==='wood')bg+=18*Math.sin(y*.19+Math.sin(x*.025)*2)+7*Math.cos(y*.6);
  if(c.condition==='table')bg+=((x%13<3||y%17<2)?35:0)+rand()*9;
  if(c.condition==='vertical')bg+=Math.abs(x-(cx+r+7))<3?175:rand()*14;
  if(c.condition==='shadow')bg+=x/w*55;
  let inside=d<r;
  if(c.condition==='detail')inside=Math.hypot(x-185,y-165)<260;
  if(c.condition==='edge')inside=Math.abs(xx)<135&&Math.abs(yy)<10;
  if(c.condition==='two_disks')inside=Math.hypot(x-96,y-160)<65||Math.hypot(x-286,y-160)<65;
  if(c.condition==='no_coin')inside=false;
  let value=inside?(c.condition==='weak_boundary'?62:181):bg;
  if(inside&&c.condition==='shadow')value*=.45+.55*x/w;
  if(inside&&c.condition==='glare')value+=65*Math.exp(-((xx-35)**2+(yy+20)**2)/1500);
  if(inside&&c.condition!=='blank_disk'&&c.condition!=='circle_decoy'){
   // Generic irregular raised strokes, not an expected word or coin identity.
   const stroke=(rr>.66&&rr<.80&&Math.sin(theta*23+angle)>.65)||(Math.abs(xx)<35&&Math.abs(yy)<28&&((Math.floor((xx+40)/8)+Math.floor((yy+30)/9))%3===0));
   if(stroke){value+=c.condition==='relief'?20:-65;support[i]=1;}
   if(c.condition==='relief'&&rr>.65&&rr<.81&&Math.sin(theta*23+angle)>.5&&Math.sin(theta*23+angle)<.65)value-=18;
   if(c.condition==='competing_rings'&&((rr>.972&&rr<.988)||(rr>.92&&rr<.94)))value=45;
   if(c.condition==='rim_glyph'&&rr>.93&&rr<.987&&Math.sin(theta*17)>.75){value=50;support[i]=1;}
  }
  if(c.condition==='occluded'&&x>cx+20&&y<cy+20)value=bg;
  if(c.condition==='no_coin')value=40+25*Math.sin(x*.43)*Math.cos(y*.27)+rand()*30;
  if(['phone','dim_phone'].includes(c.condition)){value+=rand()*14-7;if(c.condition==='dim_phone')value*=.35;}
  g[i]=clamp(value);
 }
 let encoder=sharp(g,{raw:{width:w,height:h,channels:1}});
 if(['phone','dim_phone'].includes(c.condition))encoder=encoder.blur(1.4);
 const bytes=await encoder.png().toBuffer(),gray=await sharp(bytes).greyscale().raw().toBuffer();
 return {bytes,gray,width:w,height:h,oracle:{positive_full_disk:!negative,circle:{x:cx,y:cy,radius:r},glyph_support:support,has_glyphs:support.some(x=>x!==0),semantic_coin:!negative,requires_rejection:negative,condition:c.condition,expected_text:null}};
}
