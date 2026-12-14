// Generator B: analytic signed-distance line dies and an independently shaded
// elliptical silhouette. No font mask, placement code or oracle from family A.
import {cameraPair} from './camera.mjs';
const segments=[[-.9,.8,-.9,-.8],[-.9,-.8,-.1,0],[-.1,0,.7,-.8],[-.1,0,.7,.8],[-.1,0,-.9,.8]];
function distance(x,y,s){const[a,b,c,d]=s,t=Math.max(0,Math.min(1,((x-a)*(c-a)+(y-b)*(d-b))/((c-a)**2+(d-b)**2)));return Math.hypot(x-a-t*(c-a),y-b-t*(d-b));}
export async function struck(c){
 const w=400,h=c.split==='development'?336:368,cx=c.condition==='partial'?w-20:w/2+(c.seed%27)-13,cy=h/2+(c.seed%11)-5,rx=90+c.seed%15,ry=c.condition==='tilted'?rx*.76:rx,theta=c.seed*.019;
 const withDie=Buffer.alloc(w*h),withoutDie=Buffer.alloc(w*h);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x,u=(x+.5-cx)/rx,v=(y+.5-cy)/ry,q=Math.hypot(u,v),angle=Math.atan2(v,u);let inside=q<1;
  if(c.condition==='edge')inside=Math.abs(x-cx)<140&&Math.abs(y-cy)<11;if(c.condition==='detail')inside=q<2.8;if(c.condition==='washer'&&q<.3)inside=false;
  let background=42+6*Math.cos(x*.17-y*.13);if(c.condition==='carpet')background+=26*Math.sin(x*.93)*Math.cos(y*1.21);if(c.condition==='wood')background+=17*Math.cos(y*.26+3*Math.sin(x*.03));
  if(!inside){withDie[i]=withoutDie[i]=Math.round(background);continue;}
  const ring=Math.exp(-Math.pow(((q-.97)/.009),2))*-35,inner=c.condition==='double_rim'?-45*Math.exp(-Math.pow(((q-.91)/.008),2)):0,decoration=c.condition==='ornament'?20*Math.cos(q*92):0;
  let die=0;if(q>.54&&q<.85){const localAngle=((angle+theta+Math.PI*4)%(Math.PI/6))/(Math.PI/6)*2-1,localRadius=(q-.70)/.13,dist=Math.min(...segments.map(s=>distance(localAngle,localRadius,s)));die=Math.exp(-Math.pow((dist/.10),2));}
  if(q<.35)die=Math.max(die,Math.exp(-Math.pow(((Math.abs(u*1.7+v)-.06)/.018),2))*.7);if(c.condition==='wear')die*=.25+.75*Math.max(0,Math.sin(x*.19+y*.23));
  const lx=Math.cos(theta),ly=Math.sin(theta),metal=172+55*(u*lx+v*ly)*(c.condition==='side_light'?1:.25),glare=c.condition==='glare'?65*Math.exp(-((u+.3)**2+(v-.2)**2)/.08):0,b=metal+ring+inner+decoration+glare+(c.condition==='low_contrast'?-100:0);
  withoutDie[i]=Math.max(0,Math.min(255,Math.round(b)));withDie[i]=Math.max(0,Math.min(255,Math.round(b+(c.condition==='blank'?0:die*(-40+25*Math.sin(angle+theta))))));
 }
 const f=await cameraPair(withDie,withoutDie,w,h,c.condition);return {...f,oracle:{circle:{x:cx,y:cy,radius:(rx+ry)/2},positive_full_disk:!['edge','detail','partial','washer','button','tilted'].includes(c.condition),text_literal:null,visible_support:f.support,generator:'analytic_struck_die',condition:c.condition}};
}
