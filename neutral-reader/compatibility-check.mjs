// Separate library. No OCR/reader/lifecycle imports, input discovery or CLI.
// No writes: caller may separately preserve returned receipt in private storage.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync,spawnSync} from 'node:child_process';
import {noLinks,sha256} from '../scripts/collection-storage.mjs';
import {validateSourceApproval} from './blind-package.mjs';
import {inspectCompatibility,freezeReceipt,sourceEnvelope} from './compatible-package.mjs';
import {fingerprint} from './pixel-fingerprint.mjs';
import {readZipStable} from './source-zip-read.mjs';
export async function checkCompatibility(permission,sourcePath,nativeChecker) {
  if(!permission||permission.explicit_user_approval!==true||permission.purpose!=='read_only_blind_compatibility'||permission.allow_ocr!==false||permission.allow_reservation!==false||permission.allow_pixel_decode!==true)throw Error('read_only_compatibility_approval_required');
  validateSourceApproval(permission.source_zip);
  const cwd=fileURLToPath(new URL('../',import.meta.url)),gitOptions={cwd,encoding:'utf8',env:{...process.env,GIT_OPTIONAL_LOCKS:'0'}},commit=execFileSync('git',['rev-parse','HEAD'],gitOptions).trim(),self=sha256(fs.readFileSync(fileURLToPath(import.meta.url)));
  if(permission.engine_commit!==commit||permission.checker_sha256!==self||execFileSync('git',['status','--porcelain'],gitOptions).trim())throw Error('compatibility_toolchain_mismatch');
  if(process.platform!=='win32')throw Error('windows_required');
  // Already-built unchanged checker only. Never invoke buildNative here.
  if(!nativeChecker||!path.isAbsolute(nativeChecker.path)||path.dirname(nativeChecker.path)!==path.join(cwd,'.local-runtime')||!/^collection-[a-f0-9]{16}-[a-f0-9-]{36}\.exe$/.test(path.basename(nativeChecker.path)))throw Error('prepared_native_checker_required');
  noLinks(nativeChecker.path);
  const sourceHash=sha256(fs.readFileSync(new URL('../native/CollectionStorage.cs',import.meta.url)));
  if(nativeChecker.source_sha256!==sourceHash||sha256(fs.readFileSync(nativeChecker.path))!==nativeChecker.executable_sha256)throw Error('prepared_native_integrity');
  const read=()=>readZipStable(sourcePath,p=>{const r=spawnSync(nativeChecker.path,['check-source',p],{encoding:'utf8',windowsHide:true,timeout:30000,maxBuffer:262144});let v;try{v=JSON.parse(r.stdout);}catch{}if(r.error||r.status!==0||v?.valid!==true)throw Error('source_native_check_failed');});
  const original=read(),result=await inspectCompatibility(original,permission.source_zip,fingerprint);
  // No second decoding, OCR, normalized ZIP, reservation or filesystem output.
  sourceEnvelope(read(),permission.source_zip);
  return freezeReceipt({source:permission.source_zip,source_schema:result.source_schema,manifest:result.manifest,engine_commit:commit,checker_sha256:self});
}
