import {sha256} from '../offline-recognition/asset-integrity.mjs';
// Separate central-patch coverage, never an override of annular coverage.
// All residual components, including single pixels, are scanned and retained
// in the membership raster until eligibility is decided. No semantic filtering.
export function centralSupport(gray,w,h,mask){
 if(!Buffer.isBuffer(gray)||gray.length!==w*h||w>1600||h>1600||w<24||h<24)throw Error('patch_image_limit');
 const cx=mask.center[0]*w,cy=mask.center[1]*h,rx=mask.radii[0]*w,ry=mask.radii[1]*h,stride=w+1,integral=new Float64Array((w+1)*(h+1)),bits=new Uint8Array(w*h),labels=new Int32Array(w*h),queue=new Int32Array(w*h),components=[];
 for(let y=0;y<h;y++){let row=0;for(let x=0;x<w;x++){row+=gray[y*w+x];integral[(y+1)*stride+x+1]=integral[y*stride+x+1]+row;}}
 const radius=(x,y)=>Math.hypot((x+.5-cx)/rx,(y+.5-cy)/ry);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){const a=Math.max(0,x-5),b=Math.max(0,y-5),c=Math.min(w,x+6),d=Math.min(h,y+6),mean=(integral[d*stride+c]-integral[b*stride+c]-integral[d*stride+a]+integral[b*stride+a])/((c-a)*(d-b));if(Math.abs(gray[y*w+x]-mean)>=8)bits[y*w+x]=1;}
 let overflow=false;for(let start=0;start<bits.length;start++){if(!bits[start]||labels[start])continue;if(components.length===3000){overflow=true;break;}const id=components.length+1;let read=0,end=1,l=w,t=h,r=0,b=0,maxR=0;queue[0]=start;labels[start]=id;while(read<end){const i=queue[read++],x=i%w,y=Math.floor(i/w);l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y);maxR=Math.max(maxR,radius(x,y));for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const xx=x+dx,yy=y+dy;if(xx<0||yy<0||xx>=w||yy>=h)continue;const j=yy*w+xx;if(bits[j]&&!labels[j]){labels[j]=id;queue[end++]=j;}}}components.push({id,box:[l,t,r-l+1,b-t+1],pixels:end,max_radius:maxR,central:maxR<.8});}
 const central=components.filter(c=>c.central),base={schema:'central-support-coverage/1',input_gray_sha256:sha256(gray),residual_sha256:sha256(bits),components:components.slice(0,128),total_components:components.length,diagnostics_truncated:components.length>128,scan_complete:!overflow,safe_outer:.97,global_coverage:'unknown',annular_coverage_overridden:false,eligible:false,box:null};
 if(overflow)return {...base,reason:'patch_component_limit'};if(!central.length)return {...base,reason:'central_support_not_found'};
 const l=Math.max(0,Math.min(...central.map(c=>c.box[0]))-8),t=Math.max(0,Math.min(...central.map(c=>c.box[1]))-8),r=Math.min(w,Math.max(...central.map(c=>c.box[0]+c.box[2]))+8),b=Math.min(h,Math.max(...central.map(c=>c.box[1]+c.box[3]))+8),selected=new Set(central.map(c=>c.id));
 if([[l,t],[r-1,t],[l,b-1],[r-1,b-1]].some(([x,y])=>radius(x,y)>.97))return {...base,reason:'patch_outside_safe_disk'};
 for(let y=t;y<b;y++)for(let x=l;x<r;x++)if(bits[y*w+x]&&!selected.has(labels[y*w+x]))return {...base,reason:'patch_intersects_unresolved_support'};
 return {...base,eligible:true,box:[l,t,r-l,b-t],reason:null,included_components:central.length,all_patch_residual_support_included:true};
}
