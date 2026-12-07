import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import assets from './assets.json' with {type:'json'};
import {noLinks} from '../scripts/collection-storage.mjs';
const root=fileURLToPath(new URL('../.local-runtime/offline-assets/',import.meta.url));
export const sha256=b=>createHash('sha256').update(b).digest('hex');
export function verifyFileSet(root,entries){
 noLinks(root);
 const result={};for(const item of entries){
  if(typeof item.path!=='string'||path.isAbsolute(item.path)||item.path.includes('\\')||item.path.includes(':')||item.path.split('/').some(s=>!s||s==='.'||s==='..')||!/^[a-f0-9]{64}$/.test(item.sha256))throw Error('offline_manifest_invalid');
  const file=path.join(root,...item.path.split('/'));noLinks(file);const stat=fs.lstatSync(file);
  if(!stat.isFile()||stat.nlink!==1||item.bytes!==undefined&&stat.size!==item.bytes||sha256(fs.readFileSync(file))!==item.sha256)throw Error('offline_file_integrity_failed');result[item.path]=file;
 }return result;
}
export function verifyAssets(){
 try{return verifyFileSet(root,assets.assets.map(a=>({...a,path:a.name})));}catch(e){if(e.code==='ENOENT')throw Error('offline_assets_missing_run_explicit_setup');throw Error('offline_asset_integrity_failed');}
}
export function verifyProviderFiles(){
 const manifest=JSON.parse(fs.readFileSync(new URL('./runtime-integrity.json',import.meta.url)));
 const root=fileURLToPath(new URL('./node_modules/',import.meta.url));
 try{verifyFileSet(root,manifest.files);}catch{throw Error('offline_provider_integrity_failed');}
 return {files:manifest.files.length,manifest_sha256:sha256(Buffer.from(JSON.stringify(manifest)))};
}
