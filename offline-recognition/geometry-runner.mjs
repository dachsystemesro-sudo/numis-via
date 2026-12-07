import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {MAX_GEOMETRY_PIXELS} from './geometry.mjs';

export const GEOMETRY_BUDGET=Object.freeze({timeout_ms:5000,old_space_mb:64,semi_space_mb:8,input_bytes:4*1024*1024,output_bytes:1024*1024,stderr_bytes:64*1024});
const job=fileURLToPath(new URL('./geometry-job.mjs',import.meta.url));
const incomplete=reason=>({status:'incomplete',reason,words:[],symbols:[],outbound_transport_attempts:null});
const regionOK=r=>Array.isArray(r)&&r.length===4&&r.every(Number.isFinite)&&r.every(v=>v>=0&&v<=1)&&r[2]>0&&r[3]>0&&r[0]+r[2]<=1.0000001&&r[1]+r[3]<=1.0000001;
function validResult(value,width,height){
 if(!value||!['complete','incomplete','failed'].includes(value.status)||!Array.isArray(value.words)||!Array.isArray(value.symbols)||value.words.length>128||value.symbols.length>200)return false;
 if(value.status!=='complete')return value.words.length===0&&value.symbols.length===0;
 return value.reason===null&&value.outbound_transport_attempts===0&&value.words.every(w=>
  (w.text===null||typeof w.text==='string'&&/^[A-Z0-9]{1,32}$/.test(w.text))&&regionOK(w.region)&&w.box&&['x','y','width','height'].every(k=>Number.isInteger(w.box[k]))&&w.box.x>=0&&w.box.y>=0&&w.box.width>0&&w.box.height>0&&w.box.x+w.box.width<=width&&w.box.y+w.box.height<=height)&&value.symbols.every(s=>regionOK(s.region)&&s.semantic_identity===null&&s.status==='unverified_geometry');
}
// jobPath/budgetMs are internal test seams, never fields in the image/HTTP API.
export function runGeometry(gray,width,height,{jobPath=job,budgetMs=GEOMETRY_BUDGET.timeout_ms}={}){
 if(!Buffer.isBuffer(gray)||!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||width>1600||height>1600||gray.length!==width*height||gray.length>MAX_GEOMETRY_PIXELS)throw Error('geometry_image_limit');
 if(!Number.isInteger(budgetMs)||budgetMs<1||budgetMs>GEOMETRY_BUDGET.timeout_ms)throw Error('geometry_budget_invalid');
 return new Promise((resolve,reject)=>{
  const child=spawn(process.execPath,['--max-old-space-size='+GEOMETRY_BUDGET.old_space_mb,'--max-semi-space-size='+GEOMETRY_BUDGET.semi_space_mb,jobPath,String(Date.now()+budgetMs)],{windowsHide:true,stdio:['pipe','pipe','pipe']});
  let output='',stderrBytes=0,outputBytes=0,finished=false;
  const finish=(value,error)=>{if(finished)return;finished=true;clearTimeout(timer);if(error)reject(error);else resolve({...value,resource_limits:GEOMETRY_BUDGET});};
  // Wait for close after killing so no optional process survives the request.
  let stoppedReason=null;
  const stop=reason=>{if(finished||stoppedReason)return;stoppedReason=reason;child.kill();};
  const timer=setTimeout(()=>stop('geometry_timeout'),budgetMs);
  child.on('error',()=>finish(incomplete('geometry_worker_start_failed')));child.stdin.on('error',()=>{});
  child.stdout.on('data',data=>{outputBytes+=data.length;if(outputBytes>GEOMETRY_BUDGET.output_bytes)stop('geometry_output_limit');else output+=data;});
  child.stderr.on('data',data=>{stderrBytes+=data.length;if(stderrBytes>GEOMETRY_BUDGET.stderr_bytes)stop('geometry_stderr_limit');});
  child.on('close',code=>{
   if(finished)return;if(stoppedReason)return finish(incomplete(stoppedReason));
   let value;try{value=JSON.parse(output);}catch{return finish(incomplete('geometry_worker_exit'));}
   if(value?.fatal===true||value?.outbound_transport_attempts>0)return finish(null,Error(/^[a-z_]+$/.test(value.reason)?value.reason:'geometry_integrity_failed'));
   if(!validResult(value,width,height)||code!==0&&value.status==='complete')return finish(incomplete('geometry_protocol_invalid'));
   if(value.status!=='complete')return finish({...incomplete(/^[a-z_]+$/.test(value.reason)?value.reason:'geometry_algorithm_failed'),status:value.status,stages:value.stages,outbound_transport_attempts:value.outbound_transport_attempts??null});
   finish(value);
  });
  child.stdin.end(JSON.stringify({width,height,gray_base64:gray.toString('base64')}));
 });
}
