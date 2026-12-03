import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {randomUUID} from 'node:crypto';
import sharp from 'sharp';
import {createRoot,checkPrivate,outsideCode,writeNew,readPrivate,sha256} from './collection-storage.mjs';
import {initCollection,addPhotos,addDocument,saveIndex,collectionIndex} from './private-collection.mjs';
import {assertSecondDisk,backupAndRestore,collectionSnapshot} from './station-backup.mjs';

const need=(v,code)=>{if(!v)throw Error(code);};
export function diskIdentity(v){
 need(v.valid===true&&v.filesystem==='NTFS'&&Array.isArray(v.physical)&&v.physical.length===1&&v.disks?.length>0,'unambiguous_ntfs_identity_required');
 const p=v.physical[0];need(v.disks.every(n=>n===p.number)&&typeof v.volume_guid==='string'&&/^\\\\\?\\Volume\{[a-f0-9-]{36}\}\\$/i.test(v.volume_guid)&&/^[a-f0-9]{8}$/i.test(v.volume_serial)&&typeof p.serial==='string'&&p.serial.trim().length>0&&typeof p.pnp_id==='string'&&p.pnp_id.trim().length>0&&Number.isSafeInteger(p.size)&&p.size>0&&Number.isSafeInteger(v.capacity)&&v.capacity>0,'disk_identity_unavailable');
 // Disk numbers and drive letters are transient, not persistent identity.
 return {volume_guid:v.volume_guid.toLowerCase(),volume_serial:v.volume_serial.toLowerCase(),filesystem:v.filesystem,capacity:v.capacity,physical:{model:p.model,serial:p.serial.trim().toUpperCase(),pnp_id:p.pnp_id.trim().toUpperCase(),size:p.size}};
}
export const identityHash=v=>sha256(Buffer.from(JSON.stringify(diskIdentity(v))));
export function inspectTarget(collection,station,parent,volume){
 outsideCode(parent);const target=volume(parent);assertSecondDisk(volume(collection),target);assertSecondDisk(volume(station),target);
 const identity=diskIdentity(target);return {parent:path.resolve(parent),identity,identity_sha256:identityHash(target),label:target.label,model:identity.physical.model,capacity:target.capacity,free_bytes:target.free_bytes};
}
export function prepareTarget(collection,station,parent,expected,confirmed,volume){
 need(confirmed===true,'disk_confirmation_required');const observed=inspectTarget(collection,station,parent,volume);need(observed.identity_sha256===expected,'backup_disk_changed');
 if(!fs.existsSync(observed.parent))createRoot(observed.parent);else checkPrivate(observed.parent,{root:true});
 const markerPath=path.join(observed.parent,'target.json');let marker;
 if(fs.existsSync(markerPath)){marker=readPrivate(observed.parent,'target.json');const m=JSON.parse(marker);need(m.schema_version==='station-backup-target/1'&&m.identity_sha256===expected,'backup_target_marker_mismatch');}
 else {marker=Buffer.from(JSON.stringify({schema_version:'station-backup-target/1',created_at:new Date().toISOString(),identity:observed.identity,identity_sha256:expected},null,2));writeNew(observed.parent,'target.json',marker);}
 return {...observed,marker_sha256:sha256(marker),approved:false,automatic:false,synthetic_test:null,last_backup:null,pending_coin_id:null};
}
export function verifyTarget(collection,station,config,volume){
 need(config?.parent&&config.identity_sha256,'backup_target_not_configured');const observed=inspectTarget(collection,station,config.parent,volume);
 need(observed.identity_sha256===config.identity_sha256,'backup_disk_changed');checkPrivate(config.parent,{root:true});need(sha256(readPrivate(config.parent,'target.json'))===config.marker_sha256,'backup_target_marker_mismatch');return observed;
}
export function boundVolume(config,volume){return p=>{const v=volume(p),relative=path.relative(config.parent,path.resolve(p));if(relative===''||relative!=='..'&&!relative.startsWith('..'+path.sep)&&!path.isAbsolute(relative))need(identityHash(v)===config.identity_sha256,'backup_disk_changed');return v;};}
export async function syntheticRestoreTest(collection,station,config,volume,{localParent=process.env.LOCALAPPDATA??os.tmpdir()}={}){
 verifyTarget(collection,station,config,volume);
 const root=path.join(localParent,'NVT-'+randomUUID().replaceAll('-','').slice(0,16));createRoot(root);
 const source=path.join(root,'collection'),logs=path.join(root,'logs');initCollection(source);createRoot(logs);const files=[];
 for(let i=0;i<2;i++){const bytes=await sharp({create:{width:512,height:512,channels:3,background:{r:40+i*90,g:70,b:130}}}).png().toBuffer(),name='SYNTHETIC-'+i+'.png';writeNew(root,name,bytes);files.push(path.join(root,name));}
 const coin=await addPhotos(source,files);writeNew(root,'SYNTHETIC-document.txt','SYNTHETIC RESTORE TEST ONLY');addDocument(source,coin.coin_id,path.join(root,'SYNTHETIC-document.txt'));saveIndex(source);
 const before=collectionSnapshot(source),receipt=backupAndRestore(source,logs,config.parent,{volume:boundVolume(config,volume)});
 verifyTarget(collection,station,config,volume);const restored=collectionIndex(receipt.restore);need(restored.counts.archived===1&&restored.coins[0].photos===2&&collectionSnapshot(receipt.restore).fingerprint===before.fingerprint,'synthetic_restore_failed');
 const result={schema_version:'station-synthetic-restore/1',synthetic:true,created_at:new Date().toISOString(),target_identity_sha256:config.identity_sha256,photos:2,coins:1,source_fingerprint:before.fingerprint,receipt,identity:null,valuation_allowed:false};
 const name='synthetic-restore-'+randomUUID()+'.json',bytes=Buffer.from(JSON.stringify(result,null,2));writeNew(station,name,bytes);return {file:name,sha256:sha256(bytes),target_identity_sha256:config.identity_sha256,passed:true,photos:2,coins:1};
}
export function verifySyntheticTest(station,config){
 const test=config?.synthetic_test;need(test?.passed===true&&test.target_identity_sha256===config.identity_sha256,'synthetic_restore_required');
 const bytes=readPrivate(station,test.file);need(sha256(bytes)===test.sha256,'synthetic_report_integrity_failed');const result=JSON.parse(bytes);need(result.synthetic===true&&result.target_identity_sha256===config.identity_sha256&&result.receipt?.restore_verified===true,'synthetic_report_invalid');
 need(sha256(readPrivate(result.receipt.manifest_root,'manifest.json'))===result.receipt.manifest_sha256&&collectionSnapshot(result.receipt.backup,{audit:false}).fingerprint===result.source_fingerprint&&collectionSnapshot(result.receipt.restore,{audit:false}).fingerprint===result.source_fingerprint,'synthetic_backup_or_restore_changed');
}
