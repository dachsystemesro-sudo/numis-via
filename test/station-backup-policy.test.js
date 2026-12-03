import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import {diskIdentity,identityHash,prepareTarget,verifyTarget,inspectTarget} from '../scripts/station-backup-policy.mjs';
import {PhotoStation} from '../scripts/photo-station.mjs';
import {initCollection,collectionIndex} from '../scripts/private-collection.mjs';
import {collectionSnapshot} from '../scripts/station-backup.mjs';
import {folderSource} from '../scripts/station-device.mjs';

const fakeDisk=(n=1)=>({valid:true,filesystem:'NTFS',volume_guid:'\\\\?\\Volume{12345678-1234-1234-1234-123456789ab'+n+'}\\',volume_serial:'1234567'+n,capacity:500000000000,free_bytes:300000000000,label:'SYNTHETIC',disks:[n],physical:[{number:n,model:'SYNTHETIC DISK',serial:'SYNTHETIC-'+n,pnp_id:'SYNTHETIC-PNP-'+n,size:500000000000}]});
function fixture(){const parent=fs.mkdtempSync(path.join(os.tmpdir(),'nv-bp-')),collection=path.join(parent,'c'),root=path.join(parent,'s'),target=path.join(parent,'D2');initCollection(collection);const station=new PhotoStation(root,collection);const volume=p=>p===target||p.startsWith(target+path.sep)?fakeDisk(1):fakeDisk(0);station.volume=volume;return {parent,collection,root,target,station,volume};}
test('binding uses volume GUID and physical serial, not transient disk number',()=>{const a=fakeDisk(),b=structuredClone(a);b.disks=[7];b.physical[0].number=7;assert.equal(identityHash(a),identityHash(b));for(const patch of [v=>v.physical[0].serial='OTHER',v=>v.volume_serial='87654321',v=>v.capacity--]){const changed=structuredClone(a);patch(changed);assert.notEqual(identityHash(a),identityHash(changed));}for(const patch of [v=>v.physical=[],v=>v.physical[0].serial='',v=>v.disks=[1,2],v=>v.volume_guid='not-a-guid']){const invalid=structuredClone(a);patch(invalid);assert.throws(()=>diskIdentity(invalid));}});
test('target requires explicit disk confirmation and rejects substitution before creation',()=>{const f=fixture(),i=inspectTarget(f.collection,f.root,f.target,f.volume);assert.throws(()=>prepareTarget(f.collection,f.root,f.target,i.identity_sha256,false,f.volume),/disk_confirmation/);assert.equal(fs.existsSync(f.target),false);assert.throws(()=>prepareTarget(f.collection,f.root,f.target,'0'.repeat(64),true,f.volume),/backup_disk_changed/);assert.equal(fs.existsSync(f.target),false);const c=prepareTarget(f.collection,f.root,f.target,i.identity_sha256,true,f.volume);assert.equal(c.approved,false);assert.equal(c.automatic,false);const changed=p=>{const v=f.volume(p);if(p===f.target)v.physical[0].serial='CHANGED';return v;};assert.throws(()=>verifyTarget(f.collection,f.root,c,changed),/backup_disk_changed/);});
test('existing public folder and personal files are never repaired or overwritten',()=>{const f=fixture();fs.mkdirSync(f.target,{mode:0o755});const personal=path.join(f.target,'PERSONAL-SYNTHETIC.txt');fs.writeFileSync(personal,'KEEP');const before=fs.statSync(f.target).mode;assert.throws(()=>prepareTarget(f.collection,f.root,f.target,identityHash(fakeDisk()),true,f.volume));assert.equal(fs.readFileSync(personal,'utf8'),'KEEP');assert.equal(fs.statSync(f.target).mode,before);assert.equal(fs.existsSync(path.join(f.target,'target.json')),false);});
test('synthetic restore gates first collection approval; automatic backup succeeds and unplug blocks next import',async()=>{
 const f=fixture(),s=f.station,before=collectionSnapshot(f.collection).fingerprint;const i=await s.suggestBackupTarget(f.target);await s.configureBackup(f.target,i.identity_sha256,true);
 await assert.rejects(s.backup(),/first_collection_backup_confirmation_required/);assert.throws(()=>s.backupApprovalPlan(),/synthetic_restore_required/);
 const result=await s.testBackup({localParent:os.tmpdir()});assert.equal(result.passed,true);assert.equal(result.photos,2);assert.equal(collectionSnapshot(f.collection).fingerprint,before);assert.equal(s.view().backup.approved,false);
 const plan=s.backupApprovalPlan();await assert.rejects(s.approveBackup(false,plan.plan_sha256),/first_collection_backup_confirmation_required/);await assert.rejects(s.approveBackup(true,'wrong'),/backup_approval_plan_changed/);
 const initial=await s.approveBackup(true,plan.plan_sha256);assert.equal(initial.restore_verified,true);assert.equal(s.view().backup.automatic,true);
 const dir=path.join(f.parent,'source');fs.mkdirSync(dir);const src=folderSource(dir);await s.connect(src);
 async function capture(i){await s.start();const name='SYNTHETIC-'+i+'.png';fs.writeFileSync(path.join(dir,name),await sharp({create:{width:512,height:512,channels:3,background:{r:i*30,g:100,b:130}}}).png().toBuffer());await s.poll();await s.end();return s.view().session.photos.map(p=>p.id);}
 const first=await s.commit(await capture(1),true);assert.equal(first.backup.status,'verified');assert.equal(collectionIndex(s.state.backup_config.last_backup.receipt.restore).counts.archived,1);
 const secondIds=await capture(2);let offline=false;const originalVolume=s.volume;s.volume=p=>{if(offline&&(p===f.target||p.startsWith(f.target+path.sep)))throw Error('disk_not_connected');return originalVolume(p);};
 const save=s.save.bind(s);s.save=reason=>{save(reason);if(reason==='archive_committed')offline=true;};
 const second=await s.commit(secondIds,true);assert.equal(second.backup.status,'failed');assert.equal(second.backup.error,'disk_not_connected');assert.equal(collectionIndex(f.collection).counts.archived,2);assert.equal(s.view().session.status,'committed');assert.equal(s.view().backup.pending,true);await assert.rejects(s.start(),/backup_pending_retry_required/);assert.equal((await s.backup()).status,'failed');
 const recovered=new PhotoStation(f.root,f.collection);assert.equal(recovered.view().backup.pending,true);await assert.rejects(recovered.start(),/backup_pending_retry_required/);
});
