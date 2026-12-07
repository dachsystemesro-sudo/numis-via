import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {referenceState} from '../scripts/reference-source-audit.mjs';
// Isolated child: bounded time, input, output and JS heap. No file/URL input API.
export function analyzePhoto(bytes){
 if(!Buffer.isBuffer(bytes))return Promise.reject(Error('image_bytes_required'));
 if(!bytes.length||bytes.length>10*1024*1024)return Promise.reject(Error('image_byte_limit'));
 return new Promise((resolve,reject)=>{
  const child=spawn(process.execPath,['--max-old-space-size=384',fileURLToPath(new URL('./recognize-job.mjs',import.meta.url))],{windowsHide:true,stdio:['pipe','pipe','pipe']});
  let output='',errors='',done=false;
  const finish=(error,result)=>{if(done)return;done=true;clearTimeout(timer);if(error){child.kill();reject(error);}else resolve(result);};
  const timer=setTimeout(()=>finish(Error('offline_analysis_timeout')),60000);
  child.on('error',()=>finish(Error('offline_worker_start_failed')));
  child.stdin.on('error',()=>{});
  child.stdout.on('data',data=>{output+=data;if(output.length>3*1024*1024)finish(Error('offline_output_limit'));});
  child.stderr.on('data',data=>{errors+=data;if(errors.length>64*1024)finish(Error('offline_stderr_limit'));});
  child.on('close',code=>{if(done)return;try{
   const value=JSON.parse(output);if(code!==0||!value.ok)throw Error(/^[a-z_]+$/.test(value.error)?value.error:'offline_worker_failed');
   const r=value.result;if(r.identity!==null||r.valuation_allowed!==false||r.passport_issuance_allowed!==false||r.decision!=='BLOCKED'||r.accuracy?.status!=='NOT_MEASURED')throw Error('offline_fail_closed_violation');
   if(!['COMPLETE','PARTIAL'].includes(r.processing_status)||r.processing_status==='PARTIAL'&&(r.observations.year.value!==null||r.observations.denomination.value!==null||r.observations.text.some(w=>w.corroborated)||r.evidence_accounting.algorithm_count!==1))throw Error('offline_partial_result_violation');
   const refs=referenceState();
   r.references={checked_at:refs.checked_at,review_sha256:refs.review_sha256,history_head_sha256:refs.history_head_sha256,counts:refs.matrix.counts,complete_variants:0,
    variants:refs.matrix.variants.map(v=>{const target=refs.pilot.records.find(p=>p.catalogue_id===v.catalogue_id);return {id:v.catalogue_id,status:'UNVERIFIED',visible_literal_mismatches:[...(r.observations.year.value&&r.observations.year.value!==target.date?['year']:[]),...(r.observations.denomination.value&&r.observations.denomination.value!==target.denomination?['denomination']:[])],conflicting_fields:Object.entries(v.fields).filter(([,c])=>c.status==='CONFLICT').map(([f])=>f),missing_exact_fields:Object.keys(v.fields).filter(f=>v.fields[f].exact_variant_status!=='VERIFIED')};})};
   finish(null,r);
  }catch(e){finish(Error(/^[a-z_]+$/.test(e.message)?e.message:'offline_worker_failed'));}});
  child.stdin.end(JSON.stringify({image_base64:bytes.toString('base64')}));
 });
}
