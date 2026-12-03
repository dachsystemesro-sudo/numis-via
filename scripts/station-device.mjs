import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {REPO,noLinks,sha256,checkSource} from './collection-storage.mjs';
const deviceSession=randomUUID();

export function buildDevice(){
 if(process.platform!=='win32')throw Error('windows_required');
 const source=path.join(REPO,'native/PhotoStationDevice.cs'),hash=sha256(fs.readFileSync(source));
 const dir=path.join(REPO,'.local-runtime');noLinks(dir);fs.mkdirSync(dir,{recursive:true});noLinks(dir);
 const exe=path.join(dir,'device-'+hash.slice(0,16)+'-'+deviceSession+'.exe'),manifest=exe+'.json';
 if(fs.existsSync(exe)||fs.existsSync(manifest)){
  noLinks(exe);noLinks(manifest);const m=JSON.parse(fs.readFileSync(manifest));
  if(m.source_sha256!==hash||m.executable_sha256!==sha256(fs.readFileSync(exe)))throw Error('device_helper_integrity');return exe;
 }
 const compiler=path.join(process.env.SystemRoot,'Microsoft.NET/Framework64/v4.0.30319/csc.exe'),temp=path.join(dir,'build-device-'+randomUUID()+'.exe');
 const r=spawnSync(compiler,['/nologo','/target:exe','/platform:x64','/optimize+','/r:System.Windows.Forms.dll','/r:System.Web.Extensions.dll','/r:System.Management.dll','/out:'+temp,source],{encoding:'utf8',windowsHide:true,timeout:30000});
 if(r.error||r.status!==0)throw Error('device_build_failed');fs.copyFileSync(temp,exe,fs.constants.COPYFILE_EXCL);
 fs.writeFileSync(manifest,JSON.stringify({source_sha256:hash,executable_sha256:sha256(fs.readFileSync(exe)),authenticode_signed:false}),{flag:'wx'});return exe;
}
export function deviceCall(command,input={},target){
 const dialog=command.startsWith('choose-');
 const r=spawnSync(buildDevice(),[command,...(target?[target]:[])],{input:JSON.stringify(input),encoding:'utf8',windowsHide:!dialog,timeout:dialog?undefined:45000,maxBuffer:18*1024*1024});
 let data;try{data=JSON.parse(r.stdout);}catch{}
 if(r.error||r.status!==0||data?.valid!==true)throw Error(/^[a-z0-9_]+$/.test(data?.error)?data.error:'device_operation_failed');return data;
}
export function verifyRead(r){
 const b=Buffer.from(r.data??'','base64');
 if(r.valid!==true||!b.length||b.length>10*1024*1024||b.length!==r.bytes||b.length!==r.metadata?.size||sha256(b)!==r.sha256||r.sha256!==r.second_read_sha256)throw Error('transfer_integrity_failed');return b;
}
export function samsungSource(){
 const d=deviceCall('devices').devices;if(d.length!==1)throw Error('select_exactly_one_samsung');const device=d[0];
 return {kind:'wpd',key:device.device_key,async inventory(){const r=deviceCall('inventory',{device_id:device.device_id});return r.photos.map(p=>({...p,id:p.object_id}));},async read(p){const r=deviceCall('read',{device_id:device.device_id,object_id:p.id});
  if(JSON.stringify(r.metadata)!==JSON.stringify(Object.fromEntries(Object.entries(p).filter(([k])=>k!=='id'))))throw Error('source_changed_since_inventory');return {bytes:verifyRead(r),verification:r.verification};}};
}
export function folderSource(directory){
 const folder=path.resolve(directory);noLinks(folder);if(!fs.statSync(folder).isDirectory())throw Error('folder_required');
 return {kind:'folder',key:sha256(Buffer.from(folder)),async inventory(){const entries=fs.readdirSync(folder);if(entries.length>20000)throw Error('folder_inventory_limit');return entries.filter(n=>/\.(jpe?g|png|webp)$/i.test(n)).map(name=>{const p=path.join(folder,name);noLinks(p);const s=fs.statSync(p);if(!s.isFile())throw Error('source_type_invalid');return {id:name,name,size:s.size,modified:s.mtimeMs,created:s.ctimeMs};});},async read(p){const filename=path.join(folder,p.id);if(path.basename(p.id)!==p.id)throw Error('source_path_invalid');const a=checkSource(filename),b=checkSource(filename);if(a.mtime!==p.modified||a.ctime!==p.created||sha256(a.bytes)!==sha256(b.bytes)||a.mtime!==b.mtime||a.ctime!==b.ctime)throw Error('source_changed_during_transfer');return {bytes:a.bytes,verification:'two_stable_local_reads'};}};
}
