// Experimental derivative of the b07477 gradient detector. Production remains unchanged.
// Bounded, image-only circle proposal and radial verification. This localizes
// a disk-shaped region, not a coin identity, authenticity or denomination.
export const LOCALIZER_LIMITS=Object.freeze({max_dimension:640,max_pixels:409600,max_edge_samples:20000,max_proposals:64,max_checks:2048,max_refinement_checks:1000,min_radius:18,angles:96});
const TAU=Math.PI*2;
const rays=Array.from({length:LOCALIZER_LIMITS.angles},(_,i)=>[Math.cos(TAU*i/LOCALIZER_LIMITS.angles),Math.sin(TAU*i/LOCALIZER_LIMITS.angles)]);
export function rankedGradient(gray,width,height,{coarseBudget=2048,refinementBudget=1000}={}){
 const L=LOCALIZER_LIMITS;
 if(!Number.isInteger(coarseBudget)||coarseBudget<1||coarseBudget>L.max_checks||!Number.isInteger(refinementBudget)||refinementBudget<0||refinementBudget>L.max_refinement_checks)throw Error('localization_budget_invalid');
 if(!(gray instanceof Uint8Array)||!Number.isInteger(width)||!Number.isInteger(height)||width<24||height<24||width>L.max_dimension||height>L.max_dimension||gray.length!==width*height||gray.length>L.max_pixels)throw Error('localization_image_limit');
 const stats={edge_points:0,sampled_edges:0,circle_checks:0,proposals:0},none=reason=>({status:'uncertain',reason,circle:null,candidates:[],stats,semantic_identity:null});
 // Central differences after the caller's fixed blur. Each 2x2 cell supplies
 // its strongest gradient; deterministic spatial thinning bounds voting.
 const gx=new Float32Array(gray.length),gy=new Float32Array(gray.length),mag=new Float32Array(gray.length),edges=[];
 for(let y=1;y<height-1;y++)for(let x=1;x<width-1;x++){const i=y*width+x,a=gray[i+1]-gray[i-1],b=gray[i+width]-gray[i-width],m=Math.hypot(a,b);gx[i]=a;gy[i]=b;mag[i]=m;}
 for(let y=2;y<height-2;y+=2)for(let x=2;x<width-2;x+=2){let best=y*width+x;for(const d of [1,width,width+1])if(mag[y*width+x+d]>mag[best])best=y*width+x+d;if(mag[best]>=12)edges.push(best);}
 stats.edge_points=edges.length;if(edges.length<40)return none('coin_boundary_not_found');
 const stride=Math.max(1,Math.ceil(edges.length/L.max_edge_samples)),samples=[];for(let i=0;i<edges.length;i+=stride)samples.push(edges[i]);stats.sampled_edges=samples.length;
 const cell=4,cw=Math.ceil(width/cell),ch=Math.ceil(height/cell),votes=new Uint16Array(cw*ch),proposals=[];
 const minR=L.min_radius,maxR=Math.ceil(Math.min(width,height)*.65),step=3;
 function sample(x,y){x=Math.round(x);y=Math.round(y);return x<0||y<0||x>=width||y>=height?null:gray[y*width+x];}
 function measure(cx,cy,r){
  stats.circle_checks++;let visible=0,hits=0,positive=0,negative=0,contrast=0;const sectors=new Uint8Array(12),sectorVisible=new Uint8Array(12),band=Math.max(3,r*.035),search=2;
  for(let n=0;n<rays.length;n++){const [dx,dy]=rays[n],inner=sample(cx+(r-band)*dx,cy+(r-band)*dy),outer=sample(cx+(r+band)*dx,cy+(r+band)*dy),sector=Math.floor(n*12/rays.length);if(inner===null||outer===null)continue;visible++;sectorVisible[sector]++;
   const diff=inner-outer;if(Math.abs(diff)<18)continue;let aligned=false;
   for(let delta=-search;delta<=search;delta++){const x=Math.round(cx+(r+delta)*dx),y=Math.round(cy+(r+delta)*dy);if(x<1||y<1||x>=width-1||y>=height-1)continue;const i=y*width+x;if(mag[i]>=12&&Math.abs(gx[i]*dx+gy[i]*dy)/mag[i]>=.80){aligned=true;break;}}
   if(aligned){hits++;sectors[sector]++;contrast+=Math.abs(diff);if(diff>0)positive++;else negative++;}
  }
  const support=visible?hits/visible:0,polarity=hits?Math.max(positive,negative)/hits:0,minSector=Math.min(...Array.from(sectors,(n,i)=>sectorVisible[i]?n/sectorVisible[i]:0));
  const clipped=cx-r-3<0||cy-r-3<0||cx+r+3>=width||cy+r+3>=height;
  const inside=[],outside=[];for(let i=0;i<rays.length;i+=6){const [dx,dy]=rays[i];for(const fraction of [.25,.5]){const v=sample(cx+r*fraction*dx,cy+r*fraction*dy);if(v!==null)inside.push(v);}const v=sample(cx+(r+band)*dx,cy+(r+band)*dy);if(v!==null)outside.push(v);}
  const median=a=>a.length?a.sort((a,b)=>a-b)[Math.floor(a.length/2)]:0,difference=median(inside)-median(outside),diskContrast=Math.sign(difference)===(positive>=negative?1:-1)?Math.abs(difference):0;
  return {x:cx,y:cy,radius:r,support,polarity,min_sector_support:minSector,mean_contrast:hits?contrast/hits:0,disk_contrast:diskContrast,visible_fraction:visible/rays.length,clipped,score:support*polarity};
 }
 let exhausted=false; const radii=[];for(let r=minR;r<=maxR;r+=step)radii.push(r); const quotas=radii.map((_,i)=>Math.floor(coarseBudget/radii.length)+(i<coarseBudget%radii.length?1:0)); stats.radii_total=radii.length;stats.radii_examined=0;stats.unmeasured_peaks=0;stats.omitted_peak_envelope=null;
 for(const [ri,r] of radii.entries()){
  stats.radii_examined++; const bestPeaks=[]; const quota=quotas[ri];
  votes.fill(0);
  for(const i of samples){const x=i%width,y=Math.floor(i/width),dx=gx[i]/mag[i]*r,dy=gy[i]/mag[i]*r;for(const sign of [-1,1]){const xx=Math.floor((x+sign*dx)/cell),yy=Math.floor((y+sign*dy)/cell);if(xx>=0&&yy>=0&&xx<cw&&yy<ch)votes[yy*cw+xx]++;}}
  const threshold=Math.max(8,Math.floor(r*.20/stride));
  peaks:for(let y=0;y<ch;y++)for(let x=0;x<cw;x++){const v=votes[y*cw+x];if(v<threshold)continue;let peak=true;for(let yy=Math.max(0,y-1);yy<=Math.min(ch-1,y+1);yy++)for(let xx=Math.max(0,x-1);xx<=Math.min(cw-1,x+1);xx++)if(votes[yy*cw+xx]>v)peak=false;if(!peak)continue;
   const peakRecord={x:x*cell+cell/2,y:y*cell+cell/2,radius:r,votes:v};
   bestPeaks.push(peakRecord);bestPeaks.sort((a,b)=>b.votes-a.votes||a.y-b.y||a.x-b.x);
   if(bestPeaks.length>quota){const d=bestPeaks.pop();stats.unmeasured_peaks++;const e=stats.omitted_peak_envelope;stats.omitted_peak_envelope=e?[Math.min(e[0],d.x),Math.min(e[1],d.y),Math.max(e[2],d.x),Math.max(e[3],d.y),Math.min(e[4],r),Math.max(e[5],r)]:[d.x,d.y,d.x,d.y,r,r];}

  }
  for(const q of bestPeaks){const p=measure(q.x,q.y,r);if(p.support>=.65&&p.polarity>=.85&&p.visible_fraction>=.5){if(proposals.length===L.max_proposals){exhausted=true;continue;}proposals.push(p);}}
 }
 stats.retained_hypotheses=proposals.map(p=>({x:p.x,y:p.y,radius:p.radius,support:p.support,polarity:p.polarity,score:p.score,clipped:p.clipped}));stats.proposals=proposals.length;stats.peak_order='votes_descending_with_fair_radius_quotas';stats.search_coverage_complete=stats.unmeasured_peaks===0&&!exhausted;if(exhausted)return {...none('localization_search_limit'),candidates:proposals.slice(0,8),diagnostic_coverage:'candidate_overflow_unknown'};
 // Nonmaximum suppression merges only near-identical rim proposals. Distinct
 // disks, even nested ones, remain candidates and prevent a unique selection.
 proposals.sort((a,b)=>b.score-a.score);const groups=[];
 for(const p of proposals)if(!groups.some(q=>Math.hypot(q.x-p.x,q.y-p.y)<Math.max(6,p.radius*.08)&&Math.abs(q.radius-p.radius)<Math.max(6,p.radius*.08)))groups.push(p);
 if(groups.length>8)return none('multiple_disk_candidates');
 stats.coarse_circle_checks=stats.circle_checks;const refined=[];
 if(groups.length*125>refinementBudget)return none('localization_search_limit');
 for(const p of groups){let best=p;for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++)for(let dr=-2;dr<=2;dr++){const q=measure(p.x+dx,p.y+dy,p.radius+dr);if(q.score>best.score||q.score===best.score&&q.mean_contrast>best.mean_contrast)best=q;}refined.push(best);}
 const plausible=refined.filter(p=>p.support>=.83&&p.polarity>=.90&&p.mean_contrast>=24&&p.disk_contrast>=24&&(p.clipped||p.min_sector_support>=.5));
 const diagnostics=plausible.slice(0,8).map(p=>{const left=Math.max(0,p.x-p.radius),top=Math.max(0,p.y-p.radius),right=Math.min(width,p.x+p.radius),bottom=Math.min(height,p.y+p.radius);return {...p,region:[left/width,top/height,(right-left)/width,(bottom-top)/height]};});
 if(plausible.length&&plausible.every(p=>p.clipped))return {...none('coin_boundary_clipped'),candidates:diagnostics};
 if(plausible.length!==1)return {...none(plausible.length?'multiple_disk_candidates':'coin_boundary_not_found'),candidates:diagnostics};
 const p=plausible[0];if(p.clipped||p.visible_fraction<1)return {...none('coin_boundary_clipped'),candidates:diagnostics};
 if(p.support<.94||p.min_sector_support<.75)return {...none('coin_boundary_incomplete'),candidates:diagnostics};
 return {status:'localized',reason:null,circle:{x:p.x,y:p.y,radius:p.radius},candidates:diagnostics,stats,semantic_identity:null,method:'gradient_center_votes_and_radial_contrast',confidence_interpretation:'heuristic_not_calibrated_probability'};
}
