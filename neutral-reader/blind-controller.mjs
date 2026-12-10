// No automatic CLI execution, input discovery or real-image access on import.
import fs from 'node:fs';import path from 'node:path';import {randomUUID} from 'node:crypto';import {fileURLToPath} from 'node:url';import {execFileSync} from 'node:child_process';
import {readPrivate,writeNew,createRoot,mkdirNew,checkPrivate,sha256} from '../scripts/collection-storage.mjs';import {readBatch} from './reader.mjs';
import {verifyAssets,verifyProviderFiles} from '../offline-recognition/asset-integrity.mjs';
export const PLAN=Object.freeze({purpose:'single_blind_diagnostic_batch',photos:3,automatic_retry:false,maximum_image_jobs:3,maximum_per_image_seconds:60,official_sides_inferred:false,physical_membership_verified:false,private_outputs_only:true,identity:null,valuation_allowed:false,passport_issuance_allowed:false,decision:'BLOCKED'});
export async function executeApproved(approval,inputRoot){
 if(!approval||approval.explicit_user_approval!==true||approval.purpose!==PLAN.purpose||!Array.isArray(approval.photos)||approval.photos.length!==3||!/^APPROVAL-[a-f0-9-]{36}$/.test(approval.id??''))throw Error('fresh_explicit_approval_required');
 const cwd=fileURLToPath(new URL('../',import.meta.url)),commit=execFileSync('git',['rev-parse','HEAD'],{cwd,encoding:'utf8'}).trim(),self=sha256(fs.readFileSync(fileURLToPath(import.meta.url)));
 if(approval.engine_commit!==commit||approval.controller_sha256!==self||execFileSync('git',['status','--porcelain'],{cwd,encoding:'utf8'}).trim())throw Error('approved_toolchain_mismatch');verifyAssets();verifyProviderFiles();
 if(process.platform!=='win32'||!/^C:\\/i.test(inputRoot)||!/^NUMIS-VIA-BlindPrep-[a-f0-9-]{36}$/.test(path.basename(inputRoot)))throw Error('approved_private_input_required');checkPrivate(inputRoot,{root:true});
 const names=['foto_01.webp','foto_02.webp','foto_03.webp'];for(const [i,name]of names.entries())if(approval.photos[i]?.file!==name||!/^[a-f0-9]{64}$/.test(approval.photos[i]?.sha256??''))throw Error('approved_manifest_invalid');
 // Exclusive durable reservation in the already private preparation root.
 // A preflight failure also consumes this approval; never delete/reuse it.
 const reservation=path.join(process.env.LOCALAPPDATA,'NUMIS-VIA-BlindApprovalReservations');if(!fs.existsSync(reservation))createRoot(reservation);else checkPrivate(reservation,{root:true});writeNew(reservation,'diagnostic-attempt-'+approval.id+'.json',Buffer.from(JSON.stringify({approval,stage:'reserved_before_reads',...PLAN})));
 const bytes=names.map((name,i)=>{const b=readPrivate(inputRoot,'input/'+name,10485760);if(sha256(b)!==approval.photos[i].sha256)throw Error('input_integrity_failed');return b;});
 const output=createRoot(path.join(process.env.LOCALAPPDATA,'NUMIS-VIA-BlindDiagnostic-'+randomUUID()));mkdirNew(output,'input');mkdirNew(output,'results');
 for(let i=0;i<3;i++)writeNew(output,'input/'+names[i],bytes[i]);writeNew(output,'attempt_started.json',Buffer.from(JSON.stringify({approval,...PLAN})));
 const result=await readBatch(bytes);for(let i=0;i<3;i++){writeNew(output,'results/photo_'+(i+1)+'.json',Buffer.from(JSON.stringify(result.results[i])));if(sha256(readPrivate(inputRoot,'input/'+names[i],10485760))!==approval.photos[i].sha256)throw Error('post_input_integrity_failed');}
 writeNew(output,'results/batch.json',Buffer.from(JSON.stringify(result)));writeNew(output,'completed.json',Buffer.from(JSON.stringify({post_hashes_match:true,automatic_retry:false,...PLAN})));return {output,result};
}
// Approval records are a trusted local-operator gate, NOT a signature or web API.
// This module cannot establish who authored a record. The assistant must obtain
// explicit user approval before calling it. It is not invoked during preparation.
