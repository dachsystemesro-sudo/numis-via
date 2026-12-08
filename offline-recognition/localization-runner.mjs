import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {LOCALIZER_LIMITS} from './coin-localizer.mjs';
export const LOCALIZATION_BUDGET=Object.freeze({timeout_ms:3000,old_space_mb:64,semi_space_mb:8,input_bytes:600000,output_bytes:65536,stderr_bytes:65536});
const job=fileURLToPath(new URL('./localization-job.mjs',import.meta.url));
const uncertain=reason=>({status:'uncertain',reason,circle:null,candidates:[],outbound_transport_attempts:null});
export function runLocalization(gray,width,height,{jobPath=job,budgetMs=LOCALIZATION_BUDGET.timeout_ms}={}){
 if(!Buffer.isBuffer(gray)||!Number.isInteger(width)||!Number.isInteger(height)||width<24||height<24||width>640||height>640||gray.length!==width*height||gray.length>LOCALIZER_LIMITS.max_pixels)throw Error('localization_image_limit');
 if(!Number.isInteger(budgetMs)||budgetMs<1||budgetMs>3000)throw Error('localization_budget_invalid');
 return new Promise((resolve,reject)=>{
  const child=spawn(process.execPath,['--max-old-space-size=64','--max-semi-space-size=8',jobPath,String(Date.now()+budgetMs)],{windowsHide:true,stdio:['pipe','pipe','pipe']});
  let output='',out=0,err=0,done=false,stopped=null;
  const finish=(r,e)=>{if(done)return;done=true;clearTimeout(timer);if(e)reject(e);else resolve({...r,resource_limits:LOCALIZATION_BUDGET});};
  const stop=reason=>{if(!done&&!stopped){stopped=reason;child.kill();}};
  const timer=setTimeout(()=>stop('localization_timeout'),budgetMs);
  child.on('error',()=>finish(uncertain('localization_worker_start_failed')));child.stdin.on('error',()=>{});
  child.stdout.on('data',b=>{out+=b.length;if(out>65536)stop('localization_output_limit');else output+=b;});child.stderr.on('data',b=>{err+=b.length;if(err>65536)stop('localization_stderr_limit');});
  child.on('close',code=>{
   if(done)return;if(stopped)return finish(uncertain(stopped));let v;try{v=JSON.parse(output);}catch{return finish(uncertain('localization_worker_exit'));}
   if(v?.fatal||v?.outbound_transport_attempts>0)return finish(null,Error('localization_integrity_failed'));
   if(!v||!['localized','uncertain'].includes(v.status)||!Array.isArray(v.candidates)||v.candidates.length>8||code!==0||v.status==='uncertain'&&v.circle!==null)return finish(uncertain('localization_protocol_invalid'));
   if(v.status==='localized'){
    const c=v.circle,p=v.candidates[0];if(v.reason!==null||v.outbound_transport_attempts!==0||v.semantic_identity!==null||v.candidates.length!==1||!c||![c.x,c.y,c.radius].every(Number.isFinite)||c.radius<18||c.x-c.radius-3<0||c.y-c.radius-3<0||c.x+c.radius+3>=width||c.y+c.radius+3>=height||!p||p.x!==c.x||p.y!==c.y||p.radius!==c.radius||p.clipped!==false||p.support<.94||p.min_sector_support<.75||p.polarity<.9||p.mean_contrast<24||p.disk_contrast<24||p.visible_fraction!==1)return finish(uncertain('localization_protocol_invalid'));
   }
   finish(v);
  });
  child.stdin.end(JSON.stringify({width,height,gray_base64:gray.toString('base64')}));
 });
}
