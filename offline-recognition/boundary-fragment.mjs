import {sha256} from './asset-integrity.mjs';
const hash=v=>sha256(Buffer.from(JSON.stringify(v)));
const TAU=2*Math.PI,angle=(x,y)=>(Math.atan2(y,x)+TAU)%TAU;
export const FRAGMENT_LIMITS=Object.freeze({records:1,pixels:4});

function angularArc(values){
 const a=[...values].sort((a,b)=>a-b);let gap=-1,index=0;
 for(let i=0;i<a.length;i++){const next=i+1<a.length?a[i+1]:a[0]+TAU;if(next-a[i]>gap){gap=next-a[i];index=i;}}
 const start=a[(index+1)%a.length],span=Math.max(0,TAU-gap);
 return {start,span,wraps_zero:start+span>=TAU};
}
// Diagnostic geometry only. All samples are ACTUAL foreground pixels from
// the blocking component; neither a text label nor a semantic class enters.
export function boundaryFragment({gray,w,h,mask,inner,outer,componentIndex,indices,localMean,inputSHA}){
 if(!Array.isArray(indices)||indices.length<1||indices.length>4)throw Error('boundary_fragment_limit');
 const cx=mask.center[0]*w,cy=mask.center[1]*h,rx=mask.radii[0]*w,ry=mask.radii[1]*h;
 const samples=indices.map(i=>{
  const x=i%w,y=Math.floor(i/w),dx=(x+.5-cx)/rx,dy=(y+.5-cy)/ry,r=Math.hypot(dx,dy),a=angle(dx,dy),mean=localMean(x,y),signed=gray[i]-mean;
  const radialPixelScale=Math.hypot(rx*Math.cos(a),ry*Math.sin(a));
  return {x,y,intensity:gray[i],local_mean:mean,residual_signed:signed,residual_absolute:Math.abs(signed),radius:r,angle:a,distance_to_inner:r-inner,distance_to_outer:outer-r,distance_to_inner_pixels:(r-inner)*radialPixelScale,distance_to_outer_pixels:(outer-r)*radialPixelScale};
 }).sort((a,b)=>a.y-b.y||a.x-b.x);
 const minX=Math.min(...samples.map(s=>s.x)),maxX=Math.max(...samples.map(s=>s.x)),minY=Math.min(...samples.map(s=>s.y)),maxY=Math.max(...samples.map(s=>s.y));
 const centroid=samples.reduce((a,s)=>[a[0]+(s.x+.5)/samples.length,a[1]+(s.y+.5)/samples.length],[0,0]);
 const dx=(centroid[0]-cx)/rx,dy=(centroid[1]-cy)/ry,radial=[Math.min(...samples.map(s=>s.radius)),Math.max(...samples.map(s=>s.radius))];
 const body={schema:'small-boundary-fragment/1',input_gray_sha256:inputSHA,coordinate_space:'unmasked_coin_roi_pixel_centres',component_index:componentIndex,pixel_count:samples.length,box_pixels:[minX,minY,maxX-minX+1,maxY-minY+1],region:[minX/w,minY/h,(maxX-minX+1)/w,(maxY-minY+1)/h],centroid_pixels:centroid,centroid_normalized:[centroid[0]/w,centroid[1]/h],centroid_radius:Math.hypot(dx,dy),centroid_angle:angle(dx,dy),radial_interval:radial,angular_interval:angularArc(samples.map(s=>s.angle)),crosses_inner:radial[0]<inner,crosses_outer:radial[1]>outer,contrast:{threshold:8,min_absolute:Math.min(...samples.map(s=>s.residual_absolute)),max_absolute:Math.max(...samples.map(s=>s.residual_absolute)),sum_absolute:samples.reduce((n,s)=>n+s.residual_absolute,0),polarity:samples.every(s=>s.residual_signed<0)?'dark':samples.every(s=>s.residual_signed>0)?'light':'mixed'},samples,semantic_kind:'unknown',text:null};
 return {...body,sha256:hash(body)};
}

export function validateBoundaryFragment(f,{raster,mask,initial_band,input_gray_sha256}){
 if(!f||f.schema!=='small-boundary-fragment/1'||f.input_gray_sha256!==input_gray_sha256||f.semantic_kind!=='unknown'||f.text!==null||!Array.isArray(f.samples)||f.samples.length<1||f.samples.length>4||f.samples.length!==f.pixel_count||!Number.isInteger(f.component_index)||f.component_index<1||f.component_index>3000)throw Error('boundary_fragment_integrity_failed');
 const seen=new Set(),w=raster.width,h=raster.height;
 for(const s of f.samples){if(!Number.isInteger(s.x)||!Number.isInteger(s.y)||s.x<0||s.x>=w||s.y<0||s.y>=h||!Number.isInteger(s.intensity)||s.intensity<0||s.intensity>255||!Number.isFinite(s.local_mean)||s.local_mean<0||s.local_mean>255||Math.abs(s.intensity-s.local_mean)<8||seen.has(s.y*w+s.x))throw Error('boundary_fragment_integrity_failed');seen.add(s.y*w+s.x);}
 // Reconstruct every redundant coordinate, signed distance and contrast
 // measurement from the bounded samples; reject even rehashed inconsistencies.
 const gray=Object.create(null),means=new Map();for(const s of f.samples){gray[s.y*w+s.x]=s.intensity;means.set(s.y*w+s.x,s.local_mean);}
 const expected=boundaryFragment({gray,w,h,mask,inner:initial_band[0],outer:initial_band[1],componentIndex:f.component_index,indices:[...seen],localMean:(x,y)=>means.get(y*w+x),inputSHA:input_gray_sha256});
 if(JSON.stringify(expected)!==JSON.stringify(f))throw Error('boundary_fragment_integrity_failed');return true;
}
