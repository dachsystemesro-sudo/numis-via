import{createHash}from'node:crypto';
const hash=b=>createHash('sha256').update(b).digest('hex');
export const PROPOSAL_LIMITS=Object.freeze({pixels:2560000,dimension:1600,components:3000,diagnostic_components:128,proposals:64,ocr_regions:4,residual:8,mean_radius:5});
export function proposeLocal(gray,w,h){
 const L=PROPOSAL_LIMITS;if(!Buffer.isBuffer(gray)||!Number.isInteger(w)||!Number.isInteger(h)||w<24||h<24||w>1600||h>1600||gray.length!==w*h)throw Error('local_raster_limit');
 const stride=w+1,integral=new Float64Array((w+1)*(h+1)),bits=new Uint8Array(gray.length),labels=new Int32Array(gray.length),queue=new Int32Array(gray.length);
 for(let y=0;y<h;y++){let row=0;for(let x=0;x<w;x++){row+=gray[y*w+x];integral[(y+1)*stride+x+1]=integral[y*stride+x+1]+row;}}
 let supportPixels=0;for(let y=0;y<h;y++)for(let x=0;x<w;x++){const a=Math.max(0,x-5),b=Math.max(0,y-5),c=Math.min(w,x+6),d=Math.min(h,y+6),mean=(integral[d*stride+c]-integral[b*stride+c]-integral[d*stride+a]+integral[b*stride+a])/((c-a)*(d-b));if(Math.abs(gray[y*w+x]-mean)>=8){bits[y*w+x]=1;supportPixels++;}}
 const components=[];let scanComplete=true;
 for(let start=0;start<bits.length;start++){
  if(!bits[start]||labels[start])continue;if(components.length===L.components){scanComplete=false;break;}
  const id=components.length+1;queue[0]=start;labels[start]=id;let read=0,end=1,left=w,top=h,right=0,bottom=0;
  while(read<end){const i=queue[read++],x=i%w,y=Math.floor(i/w);left=Math.min(left,x);top=Math.min(top,y);right=Math.max(right,x);bottom=Math.max(bottom,y);for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const xx=x+dx,yy=y+dy;if(xx<0||xx>=w||yy<0||yy>=h)continue;const j=yy*w+xx;if(bits[j]&&!labels[j]){labels[j]=id;queue[end++]=j;}}}
  components.push({id,box:[left,top,right-left+1,bottom-top+1],pixels:end,touches_image_border:left===0||top===0||right===w-1||bottom===h-1,semantic_kind:'UNKNOWN',small_pixels:end<=4?Array.from(queue.subarray(0,end),i=>({x:i%w,y:Math.floor(i/w),value:gray[i]})):null});
 }
 // Size here ranks region hypotheses only. ALL components remain evidence;
 // large rims/lines get separate hypotheses, not a suppressed semantic label.
 const seeds=components.filter(c=>c.box[3]<=Math.min(96,h/4)&&c.box[2]<=w/2),parent=Int32Array.from(seeds,(_,i)=>i),find=i=>{while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i];}return i;};
 for(let i=0;i<seeds.length;i++)for(let j=i+1;j<seeds.length;j++){const a=seeds[i].box,b=seeds[j].box,hh=Math.max(a[3],b[3]),gap=Math.max(0,a[0]-b[0]-b[2],b[0]-a[0]-a[2]);if(Math.abs(a[1]+a[3]/2-b[1]-b[3]/2)<=Math.max(3,hh*.7)&&gap<=Math.max(3,hh*3))parent[find(j)]=find(i);}
 const groups=new Map();for(let i=0;i<seeds.length;i++){const k=find(i);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(seeds[i]);}
 const seedIDs=new Set(seeds.map(c=>c.id)),allGroups=[...groups.values(),...components.filter(c=>!seedIDs.has(c.id)).map(c=>[c])],hypotheses=[];
 for(const cs of allGroups){const x=Math.min(...cs.map(c=>c.box[0])),y=Math.min(...cs.map(c=>c.box[1])),right=Math.max(...cs.map(c=>c.box[0]+c.box[2])),bottom=Math.max(...cs.map(c=>c.box[1]+c.box[3])),width=right-x,height=bottom-y,margin=Math.max(8,Math.ceil(height*.5)),left=Math.max(0,x-margin),top=Math.max(0,y-margin),rr=Math.min(w,right+margin),bb=Math.min(h,bottom+margin),box=[left,top,rr-left,bb-top],intersects=c=>c.box[0]<rr&&c.box[0]+c.box[2]>left&&c.box[1]<bb&&c.box[1]+c.box[3]>top,contained=c=>c.box[0]>=left&&c.box[1]>=top&&c.box[0]+c.box[2]<=rr&&c.box[1]+c.box[3]<=bb;
  hypotheses.push({box,member_ids:cs.map(c=>c.id),score:cs.reduce((n,c)=>n+c.pixels,0)*Math.min(8,width/Math.max(1,height))/(height>h/4?10:1),padding_clipped_at_image_border:left!==x-margin||top!==y-margin||rr!==right+margin||bb!==bottom+margin,support_touches_image_border:cs.some(c=>c.touches_image_border),intersecting_support_clipped:components.some(c=>intersects(c)&&!contained(c)),semantic_extent:'UNKNOWN',eligible_for_synthetic_ocr:box[2]>=8&&box[3]>=8});
 }
 hypotheses.sort((a,b)=>b.score-a.score||a.box[1]-b.box[1]||a.box[0]-b.box[0]);const retained=hypotheses.slice(0,L.proposals),selected=retained.filter(v=>v.eligible_for_synthetic_ocr).slice(0,L.ocr_regions);
 for(const p of selected){const [x,y,width,height]=p.box,ids=new Set();for(let yy=y;yy<y+height;yy++)for(let xx=x;xx<x+width;xx++)if(labels[yy*w+xx])ids.add(labels[yy*w+xx]);p.observed_component_ids=[...ids];p.support_containment_checked=true;p.intersecting_support_clipped=[...ids].some(id=>{const b=components[id-1].box;return b[0]<x||b[1]<y||b[0]+b[2]>x+width||b[1]+b[3]>y+height;});}
 const omitted=components.slice(L.diagnostic_components),bounds=omitted.length?[Math.min(...omitted.map(c=>c.box[0])),Math.min(...omitted.map(c=>c.box[1])),Math.max(...omitted.map(c=>c.box[0]+c.box[2])),Math.max(...omitted.map(c=>c.box[1]+c.box[3]))]:null;
 const body={schema:'pixel-local-proposals/1',input_gray_sha256:hash(gray),raster:{width:w,height:h},limits:L,scan_complete:scanComplete,support_pixels:supportPixels,component_count:components.length,components:components.slice(0,L.diagnostic_components),omitted_components:{count:omitted.length,enclosing_xyxy:bounds,individual_positions_known:!omitted.length,unscanned_support_unknown:!scanComplete},hypotheses:retained,omitted_hypothesis_count:Math.max(0,hypotheses.length-L.proposals),selected,unprocessed_component_count:components.filter(c=>!selected.some(v=>c.box[0]>=v.box[0]&&c.box[1]>=v.box[1]&&c.box[0]+c.box[2]<=v.box[0]+v.box[2]&&c.box[1]+c.box[3]<=v.box[1]+v.box[3])).length,global_coverage:'UNKNOWN',view:'UNKNOWN',semantic_glyph_completeness_verified:false};
 return {...body,sha256:hash(Buffer.from(JSON.stringify(body)))};
}
export function shares(counts,limit=128){if(!Array.isArray(counts)||counts.length>8||counts.some(n=>!Number.isInteger(n)||n<0)||limit!==128)throw Error('local_budget_invalid');const quotas=counts.map(()=>0);let used=0;while(used<limit){let changed=false;for(let i=0;i<counts.length&&used<limit;i++)if(quotas[i]<counts[i]){quotas[i]++;used++;changed=true;}if(!changed)break;}return quotas;}
