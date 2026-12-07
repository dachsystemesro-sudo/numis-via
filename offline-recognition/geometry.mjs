// Non-learned image measurements. These are not semantic coin references.
export function thresholdImage(data,width,height){
 const histogram=new Uint32Array(256);let sum=0;for(const value of data){histogram[value]++;sum+=value;}let best=-1,threshold=127,n0=0,s0=0;
 for(let t=0;t<255;t++){n0+=histogram[t];s0+=t*histogram[t];const n1=data.length-n0;if(!n0||!n1)continue;const score=n0*n1*(s0/n0-(sum-s0)/n1)**2;if(score>best){best=score;threshold=t;}}
 const border=[];for(let x=0;x<width;x++){border.push(data[x],data[(height-1)*width+x]);}for(let y=0;y<height;y++)border.push(data[y*width],data[y*width+width-1]);const light=border.reduce((n,v)=>n+(v>threshold),0)>=border.length/2;
 return {bits:Uint8Array.from(data,v=>light?Number(v<=threshold):Number(v>threshold)),threshold,polarity:light?'dark_on_light':'light_on_dark'};
}
export const MAX_GEOMETRY_PIXELS=1600*1600;
export const MAX_COMPONENT_CANDIDATES=3000;
export function collectComponents(bits,width,height,{limit=MAX_COMPONENT_CANDIDATES,accept=()=>true}={}){
 if(!(bits instanceof Uint8Array)||!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||width>1600||height>1600||width*height>MAX_GEOMETRY_PIXELS||bits.length!==width*height)throw Error('geometry_image_limit');
 if(!Number.isInteger(limit)||limit<1||limit>MAX_COMPONENT_CANDIDATES||typeof accept!=='function')throw Error('geometry_budget_invalid');
 const visited=new Uint8Array(bits.length),queue=new Int32Array(bits.length),out=[];
 const stats={raw_components:0,discarded_components:0,candidates_seen:0,retained_candidates:0,visited_foreground_pixels:0,scan_complete:false,candidate_limit:limit};
 for(let start=0;start<bits.length;start++){if(!bits[start]||visited[start])continue;let read=0,end=1,area=0,minX=width,maxX=0,minY=height,maxY=0,sx=0,sy=0;queue[0]=start;visited[start]=1;
  while(read<end){const i=queue[read++],x=i%width,y=Math.floor(i/width);area++;sx+=x;sy+=y;minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);
   for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const xx=x+dx,yy=y+dy;if(xx<0||xx>=width||yy<0||yy>=height)continue;const j=yy*width+xx;if(bits[j]&&!visited[j]){visited[j]=1;queue[end++]=j;}}}
  stats.raw_components++;stats.visited_foreground_pixels+=area;
  if(area<5){stats.discarded_components++;continue;}
  const component={x:minX,y:minY,width:maxX-minX+1,height:maxY-minY+1,area,centroid:[sx/area,sy/area]};
  // Count the same glyph/shape candidates callers actually use. Tiny noise is
  // scanned within the pixel budget but never stored or charged as a candidate.
  if(!accept(component)){stats.discarded_components++;continue;}
  stats.candidates_seen++;
  if(out.length===limit)return {status:'incomplete',reason:'image_component_limit',items:out,stats};
  out.push(component);stats.retained_candidates=out.length;
 }stats.scan_complete=true;return {status:'complete',reason:null,items:out,stats};
}
export function components(bits,width,height,options){
 const result=collectComponents(bits,width,height,options);if(result.status!=='complete')throw Error(result.reason);return result.items;
}
export function normalizedGlyph(bits,width,height,box={x:0,y:0,width,height}){
 let minX=box.x+box.width,maxX=-1,minY=box.y+box.height,maxY=-1;
 for(let y=box.y;y<box.y+box.height;y++)for(let x=box.x;x<box.x+box.width;x++)if(bits[y*width+x]){minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);}
 const result=new Uint8Array(32*40);if(maxX<minX)return result;const w=maxX-minX+1,h=maxY-minY+1,scale=Math.min(28/w,36/h),dw=Math.max(1,Math.round(w*scale)),dh=Math.max(1,Math.round(h*scale)),ox=Math.floor((32-dw)/2),oy=Math.floor((40-dh)/2);
 for(let y=0;y<dh;y++)for(let x=0;x<dw;x++)result[(y+oy)*32+x+ox]=bits[(minY+Math.min(h-1,Math.floor(y/scale)))*width+minX+Math.min(w-1,Math.floor(x/scale))];return result;
}
export function glyphSimilarity(a,b){let intersection=0,union=0;for(let i=0;i<a.length;i++){intersection+=a[i]&&b[i];union+=a[i]||b[i];}return union?intersection/union:0;}
export function imageQuality(data,width,height){
 let sum=0,sum2=0,lap=0,count=0;for(const v of data){sum+=v;sum2+=v*v;}
 for(let y=1;y<height-1;y++)for(let x=1;x<width-1;x++){const i=y*width+x,v=data[i-1]+data[i+1]+data[i-width]+data[i+width]-4*data[i];lap+=v*v;count++;}
 const contrast=Math.sqrt(Math.max(0,sum2/data.length-(sum/data.length)**2)),sharpness=lap/Math.max(1,count);
 return {contrast,laplacian_energy:sharpness,usable:contrast>=15&&sharpness>=30,thresholds_are_unvalidated_for_coins:true};
}
export function inspectShapes(bits,width,height){
 const scan=collectComponents(bits,width,height,{accept:c=>c.width>=8&&c.height>=8&&c.area<width*height*.08});
 if(scan.status!=='complete')return {status:scan.status,reason:scan.reason,symbols:[],segmentation:scan.stats};
 if(scan.items.length>200)return {status:'incomplete',reason:'image_shape_output_limit',symbols:[],segmentation:scan.stats};
 const symbols=scan.items.map(c=>{const fill=c.area/(c.width*c.height),aspect=c.width/c.height;let label='unclassified_component';
  if(aspect>.8&&aspect<1.2&&fill>.22&&fill<.42){
   const radii=[];for(let a=0;a<120;a++){const angle=a*Math.PI/60;let radius=0;for(let r=1;r<Math.max(c.width,c.height);r+=.5){const x=Math.round(c.centroid[0]+Math.cos(angle)*r),y=Math.round(c.centroid[1]+Math.sin(angle)*r);if(x<c.x||x>=c.x+c.width||y<c.y||y>=c.y+c.height)break;if(bits[y*width+x])radius=r;}radii.push(radius);}
   let peaks=0;for(let i=0;i<120;i++)if(radii[i]>radii[(i+117)%120]&&radii[i]>=radii[(i+3)%120]&&radii[i]>Math.min(c.width,c.height)*.3)peaks++;
   if(peaks>=5&&peaks<=10)label='star_like_geometry';
  }
  return {region:[c.x/width,c.y/height,c.width/width,c.height/height],shape:label,fill_ratio:fill,semantic_identity:null,status:'unverified_geometry'};
 });return {status:'complete',reason:null,symbols,segmentation:scan.stats};
}
export function shapeCandidates(bits,width,height){
 const result=inspectShapes(bits,width,height);if(result.status!=='complete')throw Error(result.reason);return result.symbols;
}
