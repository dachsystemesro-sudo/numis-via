import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';import {createHash,randomUUID} from 'node:crypto';
import {makeContext} from '../offline-recognition/coin-region.mjs';
import {runLocalization} from '../offline-recognition/localization-runner.mjs';import {verifyCoinBoundary,validateCoinBoundary} from '../offline-recognition/boundary-verification.mjs';import {selectRadialBand} from '../offline-recognition/polar-planning.mjs';import {cases,makeFixture} from './fixtures.mjs';import {explainBoundary} from './diagnostics.mjs';
const baselineJob=fileURLToPath(new URL('./baseline-job.mjs',import.meta.url));
const job=fileURLToPath(new URL('./job.mjs',import.meta.url)),hash=b=>createHash('sha256').update(b).digest('hex');
export async function analyzeRaster(f,newAlgorithm){
 const before=hash(f.gray),context=await makeContext(f.bytes),start=performance.now(),l=await runLocalization(context.gray,context.width,context.height,{jobPath:newAlgorithm?job:baselineJob}),elapsed_ms=performance.now()-start;
 let boundary=null,band=null,diagnostic=null;
 if(l.status==='localized'){
  const c=l.circle,mask={center:[c.x/f.width,c.y/f.height],radii:[c.radius/f.width,c.radius/f.height]};
  boundary=verifyCoinBoundary(f.gray,f.width,f.height,mask);validateCoinBoundary(boundary);diagnostic=explainBoundary(boundary);
  band=selectRadialBand(f.gray,f.width,f.height,mask,f.gray);
 }
 if(hash(f.gray)!==before)throw Error('synthetic_original_modified');
 return {context:{width:context.width,height:context.height,gray_sha256:context.gray_sha256},localization:l,boundary,band,diagnostic,elapsed_ms,original_gray_sha256:before,ocr_calls:0,geometry_reading_calls:0,identity:null,valuation_allowed:false,passport_issuance_allowed:false,decision:'BLOCKED'};
}
export function score(r,f){
 const l=r.localization,c=l.circle,o=f.oracle,match=!!c&&Math.hypot(c.x-o.circle.x,c.y-o.circle.y)<=Math.max(3,o.circle.radius*.03)&&Math.abs(c.radius-o.circle.radius)<=Math.max(3,o.circle.radius*.03);
 const located=l.status==='localized',boundary=r.boundary?.status==='consistent';let total=0,included=0,all=0;
 for(let i=0;i<o.glyph_support.length;i++)if(o.glyph_support[i]){all++;const oracleRadius=Math.hypot((i%f.width+.5-o.circle.x)/o.circle.radius,(Math.floor(i/f.width)+.5-o.circle.y)/o.circle.radius);if(oracleRadius<.45)continue;total++;if(c&&r.band?.status==='selected'){const radius=Math.hypot((i%f.width+.5-c.x)/c.radius,(Math.floor(i/f.width)+.5-c.y)/c.radius);if(radius>=r.band.inner&&radius<=r.band.outer)included++;}}
 return {positive_full_disk:o.positive_full_disk,localized:located,correct_localization:located&&o.positive_full_disk&&match,false_localization:located&&(!o.positive_full_disk||!match),boundary_consistent:boundary,incorrect_boundary_acceptance:boundary&&(!o.positive_full_disk||!match),radial_selected:r.band?.status==='selected',all_visible_stroke_pixels:all,annular_glyph_support_pixels:total,included_glyph_support_pixels:included,glyph_coverage_fraction:r.band?.status==='selected'&&total?included/total:null,unmeasured_candidates:(l.stats?.unmeasured_peaks??0)>0,safe_rejection:!o.positive_full_disk&&!located,reading_permitted:false,semantic_acceptance:false,reading_accuracy:null,reading_accuracy_reason:'no_text_reader_activated_in_this_experiment',elapsed_ms:r.elapsed_ms,worker_max_rss_kib:l.worker_resources?.max_rss_kib??null,worker_cpu_us:l.worker_resources?l.worker_resources.cpu_microseconds.user+l.worker_resources.cpu_microseconds.system:null,coarse_checks:l.stats?.coarse_circle_checks??l.stats?.circle_checks??0,refinement_checks:l.stats?.refinement_checks??(l.stats?.circle_checks??0)-(l.stats?.coarse_circle_checks??l.stats?.circle_checks??0),reason:l.reason??(r.boundary?.blocking_reasons?.length?r.boundary.blocking_reasons.join(','):null)??r.band?.reason??null};
}
export function aggregate(records){
 const one=rows=>({count:rows.length,positive_full_disks:rows.filter(r=>r.metrics.positive_full_disk).length,localized:rows.filter(r=>r.metrics.localized).length,correct_localization:rows.filter(r=>r.metrics.correct_localization).length,false_localization:rows.filter(r=>r.metrics.false_localization).length,boundary_consistent:rows.filter(r=>r.metrics.boundary_consistent).length,incorrect_boundary_acceptance:rows.filter(r=>r.metrics.incorrect_boundary_acceptance).length,radial_selected:rows.filter(r=>r.metrics.radial_selected).length,full_glyph_coverage_selected:rows.filter(r=>r.metrics.glyph_coverage_fraction===1).length,safe_rejections:rows.filter(r=>r.metrics.safe_rejection).length,unmeasured_candidate_cases:rows.filter(r=>r.metrics.unmeasured_candidates).length,mean_ms:rows.reduce((n,r)=>n+r.metrics.elapsed_ms,0)/Math.max(1,rows.length),max_ms:Math.max(0,...rows.map(r=>r.metrics.elapsed_ms)),max_coarse_checks:Math.max(0,...rows.map(r=>r.metrics.coarse_checks)),max_refinement_checks:Math.max(0,...rows.map(r=>r.metrics.refinement_checks)),max_worker_rss_kib:Math.max(0,...rows.map(r=>r.metrics.worker_max_rss_kib??0)),mean_worker_cpu_us:rows.reduce((n,r)=>n+(r.metrics.worker_cpu_us??0),0)/Math.max(1,rows.length),semantic_acceptances:0,ocr_calls:0,literal_accuracy:null,reasons:rows.reduce((a,r)=>{const s=r.metrics.reason??'none';a[s]=(a[s]??0)+1;return a;},{})});
 const groups={};for(const r of records){const key=r.split+'/'+r.algorithm;(groups[key]??=[]).push(r);}return Object.fromEntries(Object.entries(groups).map(([k,rs])=>[k,{...one(rs),by_condition:Object.fromEntries([...new Set(rs.map(r=>r.condition))].map(c=>[c,one(rs.filter(r=>r.condition===c))]))}]));
}
export async function evaluate(split,dir){
 if(!['development','holdout'].includes(split)||fs.existsSync(dir))throw Error('new_synthetic_output_required');fs.mkdirSync(dir,{recursive:true});
 const records=[];
 for(const c of cases(split)){
  const f=await makeFixture(c);fs.writeFileSync(path.join(dir,c.id+'.png'),f.bytes,{flag:'wx'});
  for(const algorithm of ['baseline','ranked']){
   const r=await analyzeRaster(f,algorithm==='ranked'),metrics=score(r,f),record={id:c.id,condition:c.condition,split,algorithm,metrics,source_sha256:hash(f.bytes),source_gray_sha256:hash(f.gray)};records.push(record);
   fs.writeFileSync(path.join(dir,c.id+'-'+algorithm+'.json'),JSON.stringify(r),{flag:'wx'});
  }
  if(records.length%24===0)console.log(JSON.stringify({split,synthetic_cases:records.length/2,total:cases(split).length}));
 }
 const report={schema:'synthetic-localization-comparison/1',source:'new_generated_synthetic_only',base_commit:'b07477afe46b4f50f7d95bbe1c8ed8d80511e39d',split,case_plan_sha256:hash(Buffer.from(JSON.stringify(cases(split)))),records,summary:aggregate(records),real_accuracy:'UNMEASURED',identity:null,valuation_allowed:false,passport_issuance_allowed:false,decision:'BLOCKED'};
 fs.writeFileSync(path.join(dir,'evaluation.json'),JSON.stringify(report,null,2),{flag:'wx'});return report;
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const split=process.argv[2];if(!['development','holdout'].includes(split))throw Error('split_required');
 const dir=path.resolve('.local-runtime','localization-'+split+'-'+randomUUID());const r=await evaluate(split,dir);fs.writeFileSync('.local-runtime/localization-final-'+split+'-pointer.json',JSON.stringify({root:dir}),{flag:'wx'});console.log(JSON.stringify(Object.fromEntries(Object.entries(r.summary).map(([k,v])=>[k,{...v,by_condition:undefined}]))));
}
