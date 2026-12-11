import {rankedGradient as gradientDisk,LOCALIZER_LIMITS} from './ranked-gradient.mjs';
import {regionDiskProposals} from '../offline-recognition/disk-proposals.mjs';
export {LOCALIZER_LIMITS};
const rays=Array.from({length:96},(_,i)=>[Math.cos(2*Math.PI*i/96),Math.sin(2*Math.PI*i/96)]);
export function localizeDisk(gray,width,height){
 // Reserve 64 of the existing 2048 coarse checks for a text-free region
 // fallback. The successful primary route keeps its original circle exactly.
 const first=gradientDisk(gray,width,height,{coarseBudget:LOCALIZER_LIMITS.max_checks-64});
 if(first.status==='localized'||['multiple_disk_candidates','coin_boundary_clipped'].includes(first.reason))return {...first,proposal_route:'primary_gradient',coverage_interpretation:'heuristic_search_not_identity_proof'};
 const coarseUsed=first.stats.coarse_circle_checks??first.stats.circle_checks,refinementUsed=first.stats.circle_checks-coarseUsed;
 const regions=regionDiskProposals(gray,width,height),stats={...first.stats,primary_reason:first.reason,region_proposals:regions.stats,coarse_circle_checks:coarseUsed,refinement_checks:refinementUsed};
 const none=reason=>({status:'uncertain',reason,circle:null,candidates:first.candidates??[],stats,semantic_identity:null,proposal_route:'multilevel_region_fallback',coverage_interpretation:'heuristic_search_not_identity_proof'});
 if(regions.overflow)return none('localization_search_limit');
 const gx=new Float32Array(gray.length),gy=new Float32Array(gray.length),mag=new Float32Array(gray.length);
 for(let y=1;y<height-1;y++)for(let x=1;x<width-1;x++){const i=y*width+x;gx[i]=gray[i+1]-gray[i-1];gy[i]=gray[i+width]-gray[i-width];mag[i]=Math.hypot(gx[i],gy[i]);}
 const sample=(x,y)=>{x=Math.round(x);y=Math.round(y);return x<0||y<0||x>=width||y>=height?null:gray[y*width+x];};
 function measure(cx,cy,r,refining=false){
  if(refining)stats.refinement_checks++;else stats.coarse_circle_checks++;stats.circle_checks++;
  let visible=0,hits=0,positive=0,negative=0,contrast=0,offsets=0;const sectors=new Uint8Array(12),sectorVisible=new Uint8Array(12),band=Math.max(3,r*.035);
  for(let n=0;n<96;n++){const [dx,dy]=rays[n],inner=sample(cx+(r-band)*dx,cy+(r-band)*dy),outer=sample(cx+(r+band)*dx,cy+(r+band)*dy),s=Math.floor(n/8);if(inner===null||outer===null)continue;visible++;sectorVisible[s]++;const diff=inner-outer;if(Math.abs(diff)<18)continue;let strength=0,offset=2;
   for(let delta=-2;delta<=2;delta++){const x=Math.round(cx+(r+delta)*dx),y=Math.round(cy+(r+delta)*dy);if(x<1||y<1||x>=width-1||y>=height-1)continue;const i=y*width+x;if(mag[i]>=12&&Math.abs(gx[i]*dx+gy[i]*dy)/mag[i]>=.80&&(mag[i]>strength||mag[i]===strength&&Math.abs(delta)<offset)){strength=mag[i];offset=Math.abs(delta);}}
   if(strength){hits++;offsets+=offset;sectors[s]++;contrast+=Math.abs(diff);if(diff>0)positive++;else negative++;}
  }
  const support=visible?hits/visible:0,polarity=hits?Math.max(positive,negative)/hits:0,minSector=Math.min(...Array.from(sectors,(n,i)=>sectorVisible[i]?n/sectorVisible[i]:0));
  const inside=[],outside=[];for(let i=0;i<96;i+=6){const [dx,dy]=rays[i];for(const fraction of [.25,.5]){const v=sample(cx+r*fraction*dx,cy+r*fraction*dy);if(v!==null)inside.push(v);}const v=sample(cx+(r+band)*dx,cy+(r+band)*dy);if(v!==null)outside.push(v);}
  const median=a=>a.length?a.sort((a,b)=>a-b)[Math.floor(a.length/2)]:0,difference=median(inside)-median(outside),diskContrast=Math.sign(difference)===(positive>=negative?1:-1)?Math.abs(difference):0;
  return {x:cx,y:cy,radius:r,support,polarity,min_sector_support:minSector,mean_contrast:hits?contrast/hits:0,edge_alignment_error:hits?offsets/hits:2,disk_contrast:diskContrast,visible_fraction:visible/96,clipped:cx-r-3<0||cy-r-3<0||cx+r+3>=width||cy+r+3>=height,score:support*polarity};
 }
 const proposals=[];
 for(const c of regions.proposals){if(stats.coarse_circle_checks>=LOCALIZER_LIMITS.max_checks)return none('localization_search_limit');const p=measure(Math.round(c.x),Math.round(c.y),Math.round(c.radius));if(p.support>=.65&&p.polarity>=.85&&p.visible_fraction>=.5)proposals.push(p);}
 const groups=[];proposals.sort((a,b)=>b.score-a.score);for(const p of proposals)if(!groups.some(q=>Math.hypot(q.x-p.x,q.y-p.y)<Math.max(6,p.radius*.08)&&Math.abs(q.radius-p.radius)<Math.max(6,p.radius*.08)))groups.push(p);
 if(groups.length>8||stats.refinement_checks+groups.length*125>LOCALIZER_LIMITS.max_refinement_checks)return none('localization_search_limit');
 const refined=groups.map(p=>{let best=p;for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++)for(let dr=-2;dr<=2;dr++){const q=measure(p.x+dx,p.y+dy,p.radius+dr,true);if(q.score>best.score||q.score===best.score&&(q.edge_alignment_error<best.edge_alignment_error||q.edge_alignment_error===best.edge_alignment_error&&q.mean_contrast>best.mean_contrast))best=q;}return best;});
 const plausible=refined.filter(p=>p.support>=.83&&p.polarity>=.9&&p.mean_contrast>=24&&p.disk_contrast>=24&&(p.clipped||p.min_sector_support>=.5));
 if(plausible.length!==1)return none(plausible.length?'multiple_disk_candidates':first.reason);
 const p=plausible[0];if(p.clipped||p.visible_fraction!==1)return none('coin_boundary_clipped');
 if(p.support<.94||p.min_sector_support<.75)return none('coin_boundary_incomplete');
 return {status:'localized',reason:null,circle:{x:p.x,y:p.y,radius:p.radius},candidates:[{...p,region:[(p.x-p.radius)/width,(p.y-p.radius)/height,2*p.radius/width,2*p.radius/height]}],stats,semantic_identity:null,proposal_route:'multilevel_region_fallback',method:'region_proposals_corroborated_by_unchanged_gradient_radial_checks',coverage_interpretation:'heuristic_search_not_identity_proof',confidence_interpretation:'heuristic_not_calibrated_probability'};
}
