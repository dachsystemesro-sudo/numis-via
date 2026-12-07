import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import {PhotoStation} from '../scripts/photo-station.mjs';
import {folderSource} from '../scripts/station-device.mjs';
import {createStationServer} from '../scripts/photo-station-server.mjs';
import {initCollection,addPhotos,readCoin,reviseCoin,collectionIndex} from '../scripts/private-collection.mjs';
import {collectionSnapshot} from '../scripts/station-backup.mjs';
import {sha256,readPrivate} from '../scripts/collection-storage.mjs';

function fixture(){const parent=fs.mkdtempSync(path.join(os.tmpdir(),'nv-card-')),collection=path.join(parent,'c'),root=path.join(parent,'s'),source=path.join(parent,'source');initCollection(collection);fs.mkdirSync(source);const station=new PhotoStation(root,collection);return {parent,collection,root,source,station};}
async function photo(f,i){const file=path.join(f.source,'SYNTHETIC-'+i+'.png');fs.writeFileSync(file,await sharp({create:{width:512,height:512,channels:3,background:{r:i*30%255,g:30,b:90}}}).png().toBuffer());return file;}
async function capture(f,options,i){await f.station.connect(folderSource(f.source));await f.station.start(options);await photo(f,i);await f.station.poll();await f.station.end();return f.station.view().session.photos.map(p=>p.id);}
const flags=r=>{assert.equal(r.identity,null);assert.equal(r.valuation_allowed,false);};
test('later session adds to the chosen physical coin with no second ID and keeps old card and original',async()=>{
 const f=fixture(),file=await photo(f,1),beforeSource=fs.statSync(file),original=fs.readFileSync(file),added=await addPhotos(f.collection,[file]),old=readCoin(f.collection,added.coin_id),oldCardFiles=fs.readdirSync(path.join(f.collection,'coins',added.coin_id,'cards'));
 const ids=await capture(f,{coin_id:added.coin_id,card_sha256:old.card_sha256,confirmed:true},2),result=await f.station.commit(ids,true);assert.equal(result.coin_id,added.coin_id);assert.equal(result.new_images,1);const next=readCoin(f.collection,added.coin_id);assert.equal(next.card.revision,2);assert.equal(next.card.images.length,2);assert.equal(next.card.previous_card_sha256,old.card_sha256);assert.equal(collectionIndex(f.collection).counts.archived,1);assert.ok(oldCardFiles.every(n=>fs.existsSync(path.join(f.collection,'coins',added.coin_id,'cards',n))));assert.deepEqual(readPrivate(f.collection,next.card.images[0].original),original);assert.equal(fs.statSync(file).mtimeMs,beforeSource.mtimeMs);assert.equal(fs.statSync(file).ctimeMs,beforeSource.ctimeMs);flags(result);
});
test('existing coin selection requires explicit confirmation and a current revision before staging',async()=>{
 const f=fixture(),added=await addPhotos(f.collection,[await photo(f,3)]),old=readCoin(f.collection,added.coin_id);await f.station.connect(folderSource(f.source));
 await assert.rejects(f.station.start({coin_id:added.coin_id,card_sha256:old.card_sha256}),/existing_coin_confirmation/);
 await assert.rejects(f.station.start({coin_id:added.coin_id,card_sha256:'0'.repeat(64),confirmed:true}),/coin_revision_changed/);assert.equal(f.station.view().session,null);
});
test('a concurrent target revision blocks commit before import intent or new archive files',async()=>{
 const f=fixture(),added=await addPhotos(f.collection,[await photo(f,4)]),old=readCoin(f.collection,added.coin_id),ids=await capture(f,{coin_id:added.coin_id,card_sha256:old.card_sha256,confirmed:true},5);reviseCoin(f.collection,added.coin_id,{notes:'SYNTHETIC concurrent revision'});const before=collectionSnapshot(f.collection).fingerprint;
 await assert.rejects(f.station.commit(ids,true),/coin_revision_changed/);assert.equal(f.station.view().session.status,'review');assert.equal(collectionSnapshot(f.collection).fingerprint,before);
});
test('byte-different re-encodings cannot silently create a second physical specimen',async()=>{
 const f=fixture(),file=await photo(f,6);await addPhotos(f.collection,[file]);const other=path.join(f.source,'SYNTHETIC-reencoded.png');fs.writeFileSync(other,await sharp(fs.readFileSync(file)).png({compressionLevel:0}).toBuffer());assert.notEqual(sha256(fs.readFileSync(file)),sha256(fs.readFileSync(other)));await assert.rejects(addPhotos(f.collection,[other]),/photo_pixels_attached_to_other_coin/);assert.equal(collectionIndex(f.collection).counts.archived,1);
});
test('read-only coin view and previews are identifier-bound, preserve archives, and reject tampering',async()=>{
 const f=fixture(),added=await addPhotos(f.collection,[await photo(f,7)]),before=collectionSnapshot(f.collection).fingerprint,view=f.station.coin(added.coin_id);assert.equal(view.photos.length,1);assert.equal(view.asset_integrity_verified,true);assert.equal(view.photos[0].original,undefined);assert.equal((await sharp(await f.station.coinPreview(added.coin_id,view.photos[0].id)).metadata()).format,'jpeg');assert.equal(collectionSnapshot(f.collection).fingerprint,before);await assert.rejects(f.station.coinPreview(added.coin_id,'../x'),/coin_photo_not_found/);assert.throws(()=>f.station.coin('../x'));
 const card=readCoin(f.collection,added.coin_id).card;fs.appendFileSync(path.join(f.collection,card.images[0].working),'SYNTHETIC TAMPER');await assert.rejects(f.station.coinPreview(added.coin_id,view.photos[0].id),/asset_integrity_failed/);
});
test('revision requires current card and consent, validates measurements, and keeps append-only history',async()=>{
 const f=fixture(),added=await addPhotos(f.collection,[await photo(f,8)]),old=readCoin(f.collection,added.coin_id),body={coin_id:added.coin_id,card_sha256:old.card_sha256,confirmed:true,patch:{photo_annotations:[{id:old.card.images[0].id,roles:['year_detail'],captured_at:'2020-01-01T12:00:00Z',readability:'readable'}]}};
 await assert.rejects(f.station.reviseCoin({...body,confirmed:false}),/card_revision_confirmation/);await assert.rejects(f.station.reviseCoin({...body,card_sha256:'0'.repeat(64)}),/coin_revision_changed/);
 await assert.rejects(f.station.reviseCoin({...body,patch:{measurements:{mass_g:{readings:[-1],uncertainty:0}}}}),/measurements_invalid/);assert.equal(f.station.state.metadata_pending,undefined);
 const result=await f.station.reviseCoin(body);flags(result);const next=readCoin(f.collection,added.coin_id);assert.equal(next.card.images[0].readability,'readable');assert.equal(next.card.revision,2);assert.equal(next.card.previous_card_sha256,old.card_sha256);assert.ok(f.station.coin(added.coin_id).coverage.missing.length<7);assert.equal(f.station.state.metadata_pending,null);
 for(const patch of [{identity:{}},{valuation_allowed:true},{passport:{ready_for_issue:true}}])await assert.rejects(f.station.reviseCoin({...body,card_sha256:next.card_sha256,patch}),/metadata_field_forbidden/);
});
test('pending import inspection does not retry, reset history or invent a committed coin',async()=>{
 const f=fixture(),file=await photo(f,9);await addPhotos(f.collection,[file]);await f.station.connect(folderSource(f.source));await f.station.start();await f.station.existingFolderPhotos(['SYNTHETIC-9.png']);await f.station.end();const ids=f.station.view().session.photos.map(p=>p.id);await assert.rejects(f.station.commit(ids,true),/photo_attached_to_other_coin/);const count=fs.readdirSync(path.join(f.root,'events')).length,before=collectionSnapshot(f.collection).fingerprint,recovered=new PhotoStation(f.root,f.collection),report=recovered.pending();assert.equal(report.pending,true);assert.equal(report.archive_matches.length,1);assert.equal(report.archive_matches[0].matching_photos,1);assert.equal(report.automatic_retry,false);assert.equal(fs.readdirSync(path.join(f.root,'events')).length,count);assert.equal(collectionSnapshot(f.collection).fingerprint,before);await assert.rejects(recovered.commit(ids,true),/review_required/);
});
test('interruption after metadata commit preserves an unresolved intent and blocks writes after restart',async()=>{
 const f=fixture(),added=await addPhotos(f.collection,[await photo(f,10)]),old=readCoin(f.collection,added.coin_id),save=f.station.save.bind(f.station);f.station.save=reason=>{if(reason==='metadata_committed')throw Error('SYNTHETIC_CRASH');save(reason);};
 await assert.rejects(f.station.reviseCoin({coin_id:added.coin_id,card_sha256:old.card_sha256,confirmed:true,patch:{title:'SYNTHETIC saved before crash'}}),/SYNTHETIC_CRASH/);const recovered=new PhotoStation(f.root,f.collection);assert.equal(recovered.view().metadata_pending,true);assert.equal(recovered.pending().archive_matches[0].revision,2);await assert.rejects(recovered.start(),/resolve_uncertain_metadata/);await assert.rejects(recovered.backup(),/resolve_uncertain_metadata/);assert.equal(readCoin(f.collection,added.coin_id).card.revision,2);
});
test('collection routes reject unauthorized reads and cannot accept injected AI passes or arbitrary files',async()=>{
 const f=fixture(),added=await addPhotos(f.collection,[await photo(f,11)]),old=readCoin(f.collection,added.coin_id),app=createStationServer(f.station,{port:47843,token:'SYNTHETIC'});await new Promise(r=>app.server.listen(47843,'127.0.0.1',r));const headers={'X-Station-Token':'SYNTHETIC',Connection:'close'};
 try{for(const route of ['/api/collection','/api/coin?coin_id='+added.coin_id,'/api/pending','/coin-preview/'+added.coin_id+'/'+old.card.images[0].id]){let response=await fetch(app.origin+route,{headers:{Connection:'close'}});assert.equal(response.status,403);await response.arrayBuffer();response=await fetch(app.origin+route,{headers});assert.equal(response.status,200);await response.arrayBuffer();}
 const missingTarget=await fetch(app.origin+'/api/coin-start',{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:'{}'});assert.equal(missingTarget.status,400);assert.equal((await missingTarget.json()).error,'coin_selection_required');assert.equal(f.station.view().session,null);
 const before=collectionSnapshot(f.collection).fingerprint,r=await fetch(app.origin+'/api/coinprint',{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({coin_id:added.coin_id,card_sha256:old.card_sha256,passes:[{forged:true}],identity:{country:'SK'},valuation_allowed:true})});assert.equal(r.status,200);const report=(await r.json()).result;assert.equal(report.recognition.independent_passes,0);assert.equal(report.recognition.external_calls,0);flags(report);assert.equal(collectionSnapshot(f.collection).fingerprint,before);assert.equal((await fetch(app.origin+'/coin-preview/../../collection.json',{headers})).status,400);
 }finally{await new Promise(r=>app.server.close(r));}
});
test('existing-coin append and card revisions retain automatic backup obligations and restore exact revisions',async()=>{
 // Keep the fixture within the unchanged 240-character backup path guard,
 // including the longer temporary profile used by hosted Windows runners.
 const f=fixture(),s=f.station,target=path.join(f.parent,'D2');
 const disk=n=>({valid:true,filesystem:'NTFS',volume_guid:'\\\\?\\Volume{12345678-1234-1234-1234-123456789ab'+n+'}\\',volume_serial:'1234567'+n,capacity:500000000000,free_bytes:300000000000,label:'SYNTHETIC',disks:[n],physical:[{number:n,model:'SYNTHETIC',serial:'SYNTHETIC-'+n,pnp_id:'SYNTHETIC-'+n,size:500000000000}]});
 let offline=false;s.volume=p=>{const second=p===target||p.startsWith(target+path.sep);if(second&&offline)throw Error('synthetic_disk_disconnected');return disk(second?1:0);};
 const info=await s.suggestBackupTarget(target);await s.configureBackup(target,info.identity_sha256,true);await s.testBackup({localParent:os.tmpdir()});const plan=s.backupApprovalPlan();await s.approveBackup(true,plan.plan_sha256);
 const first=await s.commit(await capture(f,{},12),true),old=readCoin(f.collection,first.coin_id);assert.equal(first.backup.status,'verified');
 const appended=await s.commit(await capture(f,{coin_id:first.coin_id,card_sha256:old.card_sha256,confirmed:true},13),true);assert.equal(appended.coin_id,first.coin_id);assert.equal(appended.backup.status,'verified');const receipt=s.state.backup_config.last_backup.receipt;assert.equal(readCoin(receipt.restore,first.coin_id).card.images.length,2);assert.equal(collectionIndex(f.collection).counts.archived,1);
 const current=readCoin(f.collection,first.coin_id),save=s.save.bind(s);s.save=reason=>{save(reason);if(reason==='metadata_committed')offline=true;};
 const changed=await s.reviseCoin({coin_id:first.coin_id,card_sha256:current.card_sha256,confirmed:true,patch:{notes:'SYNTHETIC revision before disk disconnect'}});assert.equal(changed.backup.status,'failed');assert.equal(readCoin(f.collection,first.coin_id).card.revision,3);assert.equal(readCoin(receipt.restore,first.coin_id).card.revision,2);const recovered=new PhotoStation(f.root,f.collection);assert.equal(recovered.view().backup.pending,true);await assert.rejects(recovered.start(),/backup_pending/);
 offline=false;assert.equal((await s.backup()).status,'verified');const latest=s.state.backup_config.last_backup.receipt;assert.equal(readCoin(latest.restore,first.coin_id).card_sha256,readCoin(f.collection,first.coin_id).card_sha256);assert.equal(s.view().backup.pending,false);
});
