// Library only: importing this module never discovers, reads or processes inputs.
import fs from 'node:fs';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {readPrivate,writeNew,createRoot,mkdirNew,checkPrivate,noLinks,native,sha256} from '../scripts/collection-storage.mjs';
import {readBatch} from './reader.mjs';
import {fingerprint} from './pixel-fingerprint.mjs';
import {runLifecycle,inspectJournal} from './blind-lifecycle.mjs';
import {LIMITS,validateSourceApproval} from './blind-package.mjs';
import {validateReceipt} from './compatible-package.mjs';
import {verifyAssets,verifyProviderFiles} from '../offline-recognition/asset-integrity.mjs';

export const PLAN=Object.freeze({purpose:'single_blind_diagnostic_batch',photos:3,automatic_retry:false,maximum_image_jobs:3,maximum_per_image_seconds:60,pixel_check_seconds:30,zip_limit_bytes:LIMITS.zip,manifest_profiles:['numis-blind-input/1','numis-via-blind-photo-test/1 with separately approved pixel receipt'],official_sides_inferred:false,physical_membership_verified:false,private_outputs_only:true,identity:null,valuation_allowed:false,passport_issuance_allowed:false,decision:'BLOCKED'});
const approvalId=id=>/^APPROVAL-[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(id??'');
const reservations=()=>path.join(process.env.LOCALAPPDATA,'NUMIS-VIA-BlindApprovalReservations');
const recordName=id=>'diagnostic-attempt-'+id+'.json';
function storeFor(root) {
  return {write:(n,b)=>writeNew(root,n,b),read:n=>readPrivate(root,n,110*1024*1024),exists:n=>{checkPrivate(root,{root:true});noLinks(path.join(root,n));return fs.existsSync(path.join(root,n));},eventNames:()=>{checkPrivate(path.join(root,'events'),{root:true});return fs.readdirSync(path.join(root,'events'));}};
}
function sourceReader(sourcePath) {
  if(typeof sourcePath!=='string'||!/^C:\\/i.test(sourcePath)||!path.win32.isAbsolute(sourcePath)||path.extname(sourcePath).toLowerCase()!=='.zip')throw Error('approved_c_source_zip_required');
  return ()=>{
    noLinks(sourcePath);native('check-source',sourcePath);const fd=fs.openSync(sourcePath,'r');
    try {
      const before=fs.fstatSync(fd);
      if(!before.isFile()||before.nlink!==1||before.size<22||before.size>LIMITS.zip)throw Error('source_zip_size_or_type');
      const bytes=Buffer.alloc(before.size+1);let used=0,n;
      do{n=fs.readSync(fd,bytes,used,bytes.length-used,null);used+=n;}while(n&&used<bytes.length);
      const after=fs.fstatSync(fd);
      if(used!==before.size||after.size!==before.size||after.mtimeMs!==before.mtimeMs||after.ctimeMs!==before.ctimeMs)throw Error('source_zip_changed_during_read');
      return bytes.subarray(0,used);
    } finally {fs.closeSync(fd);}
  };
}
export async function executeApproved(approval,sourcePath) {
  if(!approval||approval.explicit_user_approval!==true||approval.purpose!==PLAN.purpose||!approvalId(approval.id))throw Error('fresh_explicit_approval_required');
  validateSourceApproval(approval.source_zip);
  const cwd=fileURLToPath(new URL('../',import.meta.url)),commit=execFileSync('git',['rev-parse','HEAD'],{cwd,encoding:'utf8'}).trim(),self=sha256(fs.readFileSync(fileURLToPath(import.meta.url)));
  if(approval.engine_commit!==commit||approval.controller_sha256!==self||execFileSync('git',['status','--porcelain'],{cwd,encoding:'utf8'}).trim())throw Error('approved_toolchain_mismatch');
  if(approval.compatibility)validateReceipt(approval.compatibility,approval.source_zip,{commit,checker_sha256:sha256(fs.readFileSync(new URL('./compatibility-check.mjs',import.meta.url)))});
  if(process.platform!=='win32'||!/^C:\\/i.test(process.env.LOCALAPPDATA??''))throw Error('private_c_windows_required');
  // Reserve before assets, path checks or any source read. Flush is supplied
  // by the unchanged native writeNew implementation (FileStream.Flush(true)).
  const reservation=reservations();
  if(!fs.existsSync(reservation))createRoot(reservation);else checkPrivate(reservation,{root:true});
  const runName='NUMIS-VIA-BlindDiagnostic-'+randomUUID(),output=path.join(process.env.LOCALAPPDATA,runName);
  writeNew(reservation,recordName(approval.id),Buffer.from(JSON.stringify({schema:'blind-reservation/2',run_name:runName,approval,status:'RESERVED_NO_RETRY',...PLAN})));
  // A crash before creating the run root is still discoverable via reservation.
  try {
    createRoot(output);for(const n of ['input','results','events','export'])mkdirNew(output,n);
    const store=storeFor(output);
    verifyAssets();verifyProviderFiles();
    const result=await runLifecycle({store,readSource:sourceReader(sourcePath),approval,fingerprint,infer:readBatch});
    return {output,result,viewer:path.join(output,'index.html'),technical_export:path.join(output,'export')};
  } catch(e) {
    const code=/^[a-z_]{1,80}$/.test(e?.message)?e.message:'diagnostic_failed';
    // Independent immutable outcome also covers initialization failures before
    // the run journal exists. If storage itself fails, reservation stays open.
    try {writeNew(reservation,recordName(approval.id)+'.failure.json',Buffer.from(JSON.stringify({status:'FAILED_BLOCKED',error:code,automatic_retry:false})));} catch {}
    e.output=output;throw e;
  }
}
export function inspectAttempt(id) {
  if(process.platform!=='win32'||!approvalId(id))throw Error('attempt_id_required');
  const reservation=JSON.parse(readPrivate(reservations(),recordName(id)));
  if(!/^NUMIS-VIA-BlindDiagnostic-[a-f0-9-]{36}$/.test(reservation.run_name))throw Error('reservation_integrity');
  const root=path.join(process.env.LOCALAPPDATA,reservation.run_name);noLinks(root);
  if(!fs.existsSync(root)||!fs.existsSync(path.join(root,'events'))||!fs.readdirSync(path.join(root,'events')).length){
    const failure=recordName(id)+'.failure.json';
    if(fs.existsSync(path.join(reservations(),failure))){const f=JSON.parse(readPrivate(reservations(),failure));if(f.status!=='FAILED_BLOCKED')throw Error('failure_record_integrity');return {...f,...PLAN};}
    return {status:'INCOMPLETE_NO_RETRY',last_stage:'RESERVED',...PLAN};
  }
  return inspectJournal(storeFor(root));
}
// Approval is a trusted local operator record, NOT a signature or public API.
// A terminal-less journal means interrupted OR still running; never auto-resume.
