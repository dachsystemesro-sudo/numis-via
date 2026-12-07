import fs from 'node:fs';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {checkPrivate,createRoot,mkdirNew,readPrivate,writeNew,sha256,outsideCode} from './collection-storage.mjs';
import {listCollection,openCollection} from './private-collection.mjs';
import {deviceCall} from './station-device.mjs';
import {PRIVATE_FILE_BYTES} from './collection-resource-limits.mjs';

export function collectionSnapshot(root,{audit=true}={}){
 openCollection(root);if(audit&&listCollection(root,{verifyAssets:true}).incomplete.length)throw Error('incomplete_collection_blocks_backup');
 const dirs=[],files=[];let total=0;
 function walk(rel=''){const full=rel?path.join(root,rel):root;checkPrivate(full,{root:true});for(const name of fs.readdirSync(full).sort()){
  if(name.includes('\\')||name.includes(':'))throw Error('backup_name_invalid');const r=rel?rel+'/'+name:name,p=path.join(root,r),s=fs.lstatSync(p);
  if(s.isDirectory()){dirs.push(r);walk(r);}else{if(!s.isFile()||s.nlink!==1)throw Error('backup_type_or_link_invalid');const b=readPrivate(root,r,PRIVATE_FILE_BYTES);total+=b.length;if(total>4*1024*1024*1024||files.length>=10000)throw Error('backup_resource_limit');files.push({path:r,bytes:b.length,sha256:sha256(b)});}
 }}walk();return {dirs,files,fingerprint:sha256(Buffer.from(JSON.stringify({dirs,files})))};
}
export function assertSecondDisk(a,b){
 if(a.valid!==true||b.valid!==true||a.filesystem!=='NTFS'||b.filesystem!=='NTFS'||!a.disks?.length||!b.disks?.length||a.disks.some(x=>b.disks.includes(x)))throw Error('independent_ntfs_disk_required');
}
function copySnapshot(source,target,snapshot,{created=false}={}){
 if(!created)createRoot(target);for(const d of snapshot.dirs)mkdirNew(target,d);
 for(const f of snapshot.files){const b=readPrivate(source,f.path,PRIVATE_FILE_BYTES);if(sha256(b)!==f.sha256)throw Error('backup_source_changed');writeNew(target,f.path,b);if(sha256(readPrivate(target,f.path,PRIVATE_FILE_BYTES))!==f.sha256)throw Error('backup_copy_mismatch');}
 const actual=collectionSnapshot(target);if(actual.fingerprint!==snapshot.fingerprint)throw Error('backup_verification_failed');
}
// Volume and copy operations are injectable only for SYNTHETIC tests. The UI
// never accepts a volume identity, receipt, path-to-restore, or bypass flag.
export function backupAndRestore(collection,station,parent,{volume=p=>deviceCall('volume',{},p)}={}){
 outsideCode(parent);const originalVolume=volume(collection),stageVolume=volume(station),targetVolume=volume(parent);
 assertSecondDisk(originalVolume,targetVolume);assertSecondDisk(stageVolume,targetVolume);
 const snapshot=collectionSnapshot(collection),id=randomUUID(),backupRoot=path.join(parent,'NVB-'+id),backup=path.join(backupRoot,'archive'),restore=path.join(path.dirname(station),'NVR-'+id);
 const required=snapshot.files.reduce((sum,f)=>sum+f.bytes,0)+256*1024*1024;
 if(targetVolume.free_bytes!==undefined&&targetVolume.free_bytes<required||stageVolume.free_bytes!==undefined&&stageVolume.free_bytes<required)throw Error('backup_or_restore_space_insufficient');
 if(process.platform==='win32'&&snapshot.files.some(f=>path.join(backup,f.path).length>240||path.join(restore,f.path).length>240))throw Error('backup_path_too_long_choose_shorter_parent');
 createRoot(backupRoot);mkdirNew(backupRoot,'archive');copySnapshot(collection,backup,snapshot,{created:true});
 const manifest=Buffer.from(JSON.stringify({schema_version:'station-backup-manifest/1',...snapshot},null,2));writeNew(backupRoot,'manifest.json',manifest);
 if(collectionSnapshot(collection).fingerprint!==snapshot.fingerprint)throw Error('collection_changed_during_backup');
 copySnapshot(backup,restore,snapshot);
 if(collectionSnapshot(backup).fingerprint!==snapshot.fingerprint||collectionSnapshot(collection).fingerprint!==snapshot.fingerprint)throw Error('backup_changed_during_restore');
 const receipt={schema_version:'station-backup/1',created_at:new Date().toISOString(),backup,restore,manifest_root:backupRoot,manifest_sha256:sha256(manifest),source_fingerprint:snapshot.fingerprint,files:snapshot.files.length,originalVolume,targetVolume,restore_verified:true};
 writeNew(station,'backup-'+id+'.json',JSON.stringify(receipt,null,2));return receipt;
}
