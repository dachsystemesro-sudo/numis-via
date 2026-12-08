// Bounded multi-level region proposals. This does not accept a circle: the
// existing gradient / contrast / visibility checks still have to corroborate it.
export const REGION_PROPOSAL_LIMITS=Object.freeze({pixels:640*640,levels:15,passes:30,proposals:64,min_radius:18});
export function regionDiskProposals(gray,w,h){
 const L=REGION_PROPOSAL_LIMITS;
 if(!(gray instanceof Uint8Array)||!Number.isInteger(w)||!Number.isInteger(h)||w<24||h<24||w>640||h>640||gray.length!==w*h)throw Error('localization_image_limit');
 const queue=new Int32Array(gray.length),visited=new Uint8Array(gray.length),proposals=[];let passes=0,components=0,overflow=false;
 for(let threshold=16;threshold<256;threshold+=16)for(const polarity of [1,-1]){
  passes++;visited.fill(0);
  for(let start=0;start<gray.length;start++){
   if(visited[start]||(polarity===1?gray[start]<threshold:gray[start]>=threshold))continue;
   visited[start]=1;queue[0]=start;let read=0,end=1,left=w,right=0,top=h,bottom=0;
   while(read<end){const i=queue[read++],x=i%w,y=Math.floor(i/w);left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
    // Four-connected components, a queue bounded by the raster, no JS objects
    // or unbounded component lists retained for texture islands.
    for(let d=0;d<4;d++){const j=d===0?i-1:d===1?i+1:d===2?i-w:i+w;if(j<0||j>=gray.length||d===0&&x===0||d===1&&x===w-1||visited[j]||(polarity===1?gray[j]<threshold:gray[j]>=threshold))continue;visited[j]=1;queue[end++]=j;}
   }
   components++;const bw=right-left+1,bh=bottom-top+1,r=(bw+bh)/4;
   // Proposal filters only. Cropped and elliptical hypotheses still fall back
   // to the old global detector; none can bypass its acceptance conditions.
   if(r<L.min_radius||left===0||top===0||right===w-1||bottom===h-1||Math.max(bw,bh)/Math.min(bw,bh)>1.12||end/(Math.PI*r*r)<.80||end/(Math.PI*r*r)>1.08)continue;
   const x=(left+right)/2,y=(top+bottom)/2;
   const prior=proposals.find(p=>Math.hypot(p.x-x,p.y-y)<=4&&Math.abs(p.radius-r)<=4);
   if(prior){prior.level_support++;continue;}
   if(proposals.length===L.proposals){overflow=true;continue;}
   proposals.push({x,y,radius:r,level_support:1});
  }
 }
 return {proposals,overflow,stats:{passes,components,retained_proposals:proposals.length},limits:L};
}
