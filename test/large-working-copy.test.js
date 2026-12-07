import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import sharp from 'sharp';
import {decodePhoto} from '../scripts/specimen-intake.mjs';
import {initCollection,addPhotos,readCoin} from '../scripts/private-collection.mjs';
import {createRoot,writeNew,readPrivate,sha256,buildNative} from '../scripts/collection-storage.mjs';
import {backupAndRestore,collectionSnapshot} from '../scripts/station-backup.mjs';
import {PhotoStation} from '../scripts/photo-station.mjs';
import {folderSource} from '../scripts/station-device.mjs';

const MiB=1024*1024;
// Generated noise only. No user photograph is loaded, copied, or used as a fixture.
async function syntheticJPEG(seed=0x1234abcd){
 const width=4608,height=3456,rgb=Buffer.alloc(width*height*3);
 for(let i=0;i<rgb.length;i++){seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;rgb[i]=seed&255;}
 return sharp(rgb,{raw:{width,height,channels:3}}).jpeg({quality:70,chromaSubsampling:'4:2:0'}).toBuffer();
}
test('high-resolution JPEG retains a lossless working PNG above 12 MiB through archive and restore',async()=>{
 const parent=fs.mkdtempSync(path.join(os.tmpdir(),'nv-lg-')),root=path.join(parent,'c'),logs=path.join(parent,'s'),target=path.join(parent,'D2');initCollection(root);createRoot(logs);fs.mkdirSync(target);
 const bytes=await syntheticJPEG();assert.ok(bytes.length<10*MiB);const source=path.join(parent,'SYNTHETIC-large.jpg');fs.writeFileSync(source,bytes);const before=fs.statSync(source),expected=await decodePhoto(bytes,'SYNTHETIC-large.jpg');assert.ok(expected.working.length>12*MiB);assert.ok(expected.working.length<110*MiB);
 const result=await addPhotos(root,[source]),{card}=readCoin(root,result.coin_id),image=card.images[0];assert.equal(card.identity,null);assert.equal(card.valuation_allowed,false);assert.equal(image.width,4608);assert.equal(image.height,3456);assert.deepEqual(readPrivate(root,image.original,10*MiB),bytes);assert.equal(sha256(readPrivate(root,image.working,110*MiB)),expected.working_sha256);assert.equal(image.pixel_sha256,expected.pixel_sha256);
 // Only disk topology is simulated; OS ACLs, writes, reads, hashes, archive API
 // and restore validation are real. No test accesses the user's external disk.
 const volume=p=>({valid:true,filesystem:'NTFS',disks:[p===target||p.startsWith(target+path.sep)?1:0],free_bytes:2*1024*MiB});
 const receipt=backupAndRestore(root,logs,target,{volume});assert.equal(receipt.restore_verified,true);assert.equal(collectionSnapshot(root).fingerprint,collectionSnapshot(receipt.restore).fingerprint);const restored=readCoin(receipt.restore,result.coin_id).card;assert.equal(sha256(readPrivate(receipt.restore,restored.images[0].working,110*MiB)),expected.working_sha256);assert.deepEqual(readPrivate(receipt.restore,restored.images[0].original,10*MiB),bytes);
 assert.equal(fs.statSync(source).mtimeMs,before.mtimeMs);assert.equal(fs.statSync(source).ctimeMs,before.ctimeMs);assert.equal(sha256(fs.readFileSync(source)),sha256(bytes));
 fs.appendFileSync(path.join(receipt.backup,image.working),'SYNTHETIC TAMPER');assert.throws(()=>readCoin(receipt.backup,result.coin_id),/asset_integrity/);assert.equal(readCoin(root,result.coin_id).card_sha256,result.card_sha256);
});
test('large multi-photo batch still fails closed and preserves pending intent without partial coin or automatic retry',async()=>{
 const parent=fs.mkdtempSync(path.join(os.tmpdir(),'nv-batch-')),root=path.join(parent,'c'),stationRoot=path.join(parent,'s'),source=path.join(parent,'source');initCollection(root);fs.mkdirSync(source);const names=[];
 for(let i=1;i<=3;i++){const name='SYNTHETIC-'+i+'.jpg',b=await syntheticJPEG(100+i);assert.ok(b.length<10*MiB);fs.writeFileSync(path.join(source,name),b);names.push(name);}
 const station=new PhotoStation(stationRoot,root);await station.connect(folderSource(source));await station.start();await station.existingFolderPhotos(names);await station.end();const ids=station.view().session.photos.map(p=>p.id);
 await assert.rejects(station.commit(ids,true),/batch_resource_limit/);assert.equal(station.view().session.status,'import_pending');assert.deepEqual(fs.readdirSync(path.join(root,'coins')),[]);assert.equal(station.view().session.photos.length,3);for(const p of station.state.session.photos)assert.equal(sha256(readPrivate(stationRoot,p.original,10*MiB)),p.sha256);
 const recovered=new PhotoStation(stationRoot,root);assert.equal(recovered.view().session.status,'import_pending');await assert.rejects(recovered.start(),/source_required|resolve_current_session_first/);assert.deepEqual(fs.readdirSync(path.join(root,'coins')),[]);
});
test('binary native transfer preserves arbitrary bytes and refuses overwrites',{skip:process.platform!=='win32'},()=>{
 const parent=fs.mkdtempSync(path.join(os.tmpdir(),'nv-bin-')),root=path.join(parent,'p');createRoot(root);const bytes=Buffer.from([0,255,254,13,10,128,0]);writeNew(root,'SYNTHETIC.bin',bytes);assert.deepEqual(readPrivate(root,'SYNTHETIC.bin'),bytes);assert.throws(()=>writeNew(root,'SYNTHETIC.bin','overwrite'));assert.deepEqual(readPrivate(root,'SYNTHETIC.bin'),bytes);
});
test('native binary framing rejects short, excess and oversized payloads before creating any file',{skip:process.platform!=='win32'},()=>{
 const parent=fs.mkdtempSync(path.join(os.tmpdir(),'nv-frame-')),root=path.join(parent,'p');createRoot(root);const exe=buildNative();
 for(const [i,length,input,error] of [[1,'4',Buffer.alloc(3),'payload_length_mismatch'],[2,'4',Buffer.alloc(5),'payload_length_mismatch'],[3,String(110*MiB+1),Buffer.alloc(1),'payload_limit'],[4,'0',Buffer.alloc(0),'payload_limit']]){
  const file=path.join(root,'SYNTHETIC-'+i+'.bin'),r=spawnSync(exe,['write-new-binary',file,length],{input,encoding:'utf8',windowsHide:true,timeout:30000});assert.equal(r.status,1);assert.equal(JSON.parse(r.stdout).error,error);assert.equal(fs.existsSync(file),false);
 }
});
