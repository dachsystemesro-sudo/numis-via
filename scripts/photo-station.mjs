import fs from 'node:fs';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import sharp from 'sharp';
import {createRoot,checkPrivate,mkdirNew,writeNew,readPrivate,sha256,inside,outsideCode} from './collection-storage.mjs';
import {addPhotos,openCollection,collectionIndex,readCoin} from './private-collection.mjs';
import {coinView,coinPreview,reviseStationCoin,inspectPending} from './station-collection.mjs';
import {prepareLocalCoinPrint} from './local-coinprint.mjs';
import {decodePhoto} from './specimen-intake.mjs';
import {collectionSnapshot,backupAndRestore,assertSecondDisk} from './station-backup.mjs';
import {deviceCall} from './station-device.mjs';
import {inspectTarget,prepareTarget,verifyTarget,syntheticRestoreTest,verifySyntheticTest,boundVolume} from './station-backup-policy.mjs';

const json=x=>Buffer.from(JSON.stringify(x,null,2)+'\n');
const signature=p=>sha256(json(p));
const need=(v,code)=>{if(!v)throw Error(code);};
export class PhotoStation {
 constructor(root,collection){
  this.root=outsideCode(root);this.collection=path.resolve(collection);openCollection(this.collection);this.source=null;this.busy=false;this.volume=p=>deviceCall('volume',{},p);
  if(!fs.existsSync(this.root)){createRoot(this.root);mkdirNew(this.root,'events');mkdirNew(this.root,'sessions');this.state={revision:0,previous:null,session:null,trial_used:false,grant:null,collection:this.collection};this.save('created');}
  else{checkPrivate(this.root,{root:true});const events=fs.readdirSync(path.join(this.root,'events')).sort();need(events.length>0&&events.length<10000,'station_history_invalid');let previous=null,index=1;
   for(const name of events){need(name===String(index).padStart(6,'0')+'.json','station_history_gap');const bytes=readPrivate(this.root,'events/'+name);const event=JSON.parse(bytes);need(event.revision===index&&event.previous===previous&&event.collection===this.collection,'station_history_invalid');this.state=event;previous=sha256(bytes);index++;}
   this.head=previous;if(this.state.session?.status==='capturing'){this.state.session.status='review';this.state.session.warning='restart_requires_manual_review';this.save('restart_paused');}
  }
 }
 save(reason){try{this.state.revision++;this.state.previous=this.head??null;this.state.reason=reason;this.state.recorded_at=new Date().toISOString();const b=json(this.state);need(b.length<=2*1024*1024,'station_event_limit');writeNew(this.root,'events/'+String(this.state.revision).padStart(6,'0')+'.json',b);this.head=sha256(b);}catch(e){this.faulted=true;throw e;}}
 async exclusive(fn){need(!this.faulted,'station_persistence_failed_restart_required');need(!this.state.metadata_pending,'resolve_uncertain_metadata_first');need(!this.busy,'station_busy');this.busy=true;try{return await fn();}finally{this.busy=false;}}
 async connect(source){return this.exclusive(async()=>{need(!this.state.session||['committed','quarantined'].includes(this.state.session.status),'resolve_current_session_first');await source.inventory();this.source=source;return this.view();});}
 async start({coin_id=null,card_sha256=null,confirmed=false}={}){return this.exclusive(async()=>{
  need(coin_id===null||typeof coin_id==='string'&&coin_id.length>0,'coin_id_invalid');
  need(!this.state.metadata_pending,'resolve_uncertain_metadata_first');
  need(!this.state.backup_config?.pending_coin_id,'backup_pending_retry_required');
  need(this.source,'source_required');need(!this.state.session||['committed','quarantined'].includes(this.state.session.status),'resolve_current_session_first');
  if(coin_id){need(confirmed===true,'existing_coin_confirmation_required');need(readCoin(this.collection,coin_id).card_sha256===card_sha256,'coin_revision_changed_review_required');}
  else need(card_sha256===null,'unexpected_coin_revision');
  const inventory=await this.source.inventory();this.validateInventory(inventory);const id=randomUUID();mkdirNew(this.root,'sessions/'+id);
  this.state.session={id,status:'capturing',target_coin_id:coin_id,target_card_sha256:card_sha256,source_key:this.source.key,source_kind:this.source.kind,baseline:Object.fromEntries(inventory.map(p=>[p.id,signature(p)])),photos:[],warning:'all_photos_require_same_coin_confirmation'};this.save(coin_id?'existing_coin_session':'new_coin');return this.view();
 });}
 validateInventory(items){need(Array.isArray(items)&&items.length<=5000&&json(items).length<=512*1024&&items.every(p=>typeof p.id==='string'&&p.id.length<1024)&&new Set(items.map(p=>p.id)).size===items.length,'inventory_invalid');}
 async capture(p){const s=this.state.session;need(s.photos.length<30,'session_photo_limit');const ext=path.extname(p.name??'').toLowerCase();need(['.jpg','.jpeg','.png','.webp'].includes(ext),'photo_format_invalid');
  const transfer=await this.source.read(p),b=transfer.bytes;need(Buffer.isBuffer(b)&&b.length===p.size&&b.length<=10*1024*1024,'transfer_size_mismatch');const hash=sha256(b);need(!s.photos.some(p=>p.sha256===hash),'duplicate_photo_bytes');
  const decoded=await decodePhoto(b,'photo'+ext);need(!s.photos.some(p=>p.pixel_sha256===decoded.pixel_sha256),'duplicate_photo_pixels');
  const id=randomUUID(),original='sessions/'+s.id+'/'+id+ext,preview='sessions/'+s.id+'/'+id+'.preview.jpg';
  writeNew(this.root,original,b);need(sha256(readPrivate(this.root,original,10*1024*1024))===hash,'stage_integrity_failed');
  const thumbnail=await sharp(decoded.working).resize({width:800,height:800,fit:'inside',withoutEnlargement:true}).jpeg().toBuffer();writeNew(this.root,preview,thumbnail);
  s.photos.push({id,original,preview,preview_sha256:sha256(thumbnail),sha256:hash,pixel_sha256:decoded.pixel_sha256,name:path.basename(p.name),bytes:b.length,verification:transfer.verification});s.baseline[p.id]=signature(p);this.save('candidate_verified');
 }
 async scan(){const s=this.state.session;need(s?.status==='capturing'&&this.source?.key===s.source_key,'capture_source_required');const inventory=await this.source.inventory();this.validateInventory(inventory);
  // Deletion, edit, disconnect or device reset invalidates timing attribution.
  const map=new Map(inventory.map(p=>[p.id,p]));for(const [id,sig] of Object.entries(s.baseline))need(map.has(id)&&signature(map.get(id))===sig,'source_inventory_changed_review_required');
  for(const p of inventory)if(!Object.hasOwn(s.baseline,p.id))await this.capture(p);
 }
 async poll(){return this.exclusive(async()=>{if(this.state.session?.status!=='capturing')return this.view();try{await this.scan();}catch(e){this.state.session.status='review';this.state.session.warning=/^[a-z0-9_]+$/.test(e.message)?e.message:'source_failed_review_required';this.save('capture_paused');}return this.view();});}
 async end(){return this.exclusive(async()=>{need(this.state.session?.status==='capturing','capture_not_open');try{await this.scan();}catch(e){this.state.session.warning=/^[a-z0-9_]+$/.test(e.message)?e.message:'source_failed_review_required';}this.state.session.status='review';this.save('capture_ended');return this.view();});}
 async quarantine(){return this.exclusive(async()=>{need(this.state.session&&['review','capturing'].includes(this.state.session.status),'no_resolvable_session');this.state.session.status='quarantined';this.save('user_quarantined_no_deletion');return this.view();});}
 async existingFolderPhotos(ids){return this.exclusive(async()=>{
  need(this.state.session?.status==='capturing'&&this.source?.kind==='folder','folder_capture_required');const inventory=await this.source.inventory();this.validateInventory(inventory);
  need(Array.isArray(ids)&&ids.length>0&&ids.length<=30&&new Set(ids).size===ids.length&&ids.every(id=>inventory.some(p=>p.id===id)),'selection_invalid');
  try{for(const id of ids)await this.capture(inventory.find(p=>p.id===id));}catch(e){this.state.session.status='review';this.state.session.warning='manual_transfer_failed_review_required';this.save('manual_capture_paused');throw e;}return this.view();
 });}
 async suggestBackupTarget(parent){return this.exclusive(async()=>{need(!this.state.backup_config?.pending_coin_id,'backup_pending_retry_required');const observed=inspectTarget(this.collection,this.root,parent,this.volume);this.state.backup_candidate={parent:observed.parent};this.state.grant=null;this.save('backup_candidate_readonly_prepared');return this.inspectBackup(parent);});}
 inspectBackup(parent=this.state.backup_candidate?.parent??this.state.backup_config?.parent){need(parent,'backup_target_not_selected');const {identity,...summary}=inspectTarget(this.collection,this.root,parent,this.volume);return summary;}
 async configureBackup(parent,expected,confirmed){return this.exclusive(async()=>{need(!this.state.backup_config?.pending_coin_id,'backup_pending_retry_required');need(this.state.session?.status!=='import_pending','resolve_uncertain_import_first');this.state.backup_config=prepareTarget(this.collection,this.root,parent,expected,confirmed,this.volume);this.state.grant=null;this.save('backup_target_bound_not_approved');return this.view();});}
 async testBackup(options){return this.exclusive(async()=>{const c=this.state.backup_config;need(c,'backup_target_not_configured');need(c.approved!==true,'test_before_real_backup_approval');const result=await syntheticRestoreTest(this.collection,this.root,c,this.volume,options);c.synthetic_test=result;this.save('synthetic_restore_verified');return result;});}
 backupApprovalPlan(){const c=this.state.backup_config;verifyTarget(this.collection,this.root,c,this.volume);verifySyntheticTest(this.root,c);const snapshot=collectionSnapshot(this.collection),index=collectionIndex(this.collection),collection_id=openCollection(this.collection).header.collection_id;
  return {target:c.parent,model:c.model,capacity:c.capacity,coins:index.counts.archived,photos:index.coins.reduce((n,c)=>n+c.photos,0),files:snapshot.files.length,bytes:snapshot.files.reduce((n,f)=>n+f.bytes,0),automatic_after_each_coin:true,identity:null,valuation_allowed:false,plan_sha256:sha256(json({collection_id,target:c.identity_sha256,source:snapshot.fingerprint}))};}
 async approveBackup(confirmed,expectedPlan){return this.exclusive(async()=>{need(confirmed===true,'first_collection_backup_confirmation_required');const plan=this.backupApprovalPlan();need(plan.plan_sha256===expectedPlan,'backup_approval_plan_changed');const c=this.state.backup_config;c.approved=true;c.automatic=true;c.approved_at=new Date().toISOString();c.collection_id=openCollection(this.collection).header.collection_id;this.save('user_approved_first_collection_and_automatic_backups');return this.runConfiguredBackup();});}
 runConfiguredBackup(coin_id=null){
  const c=this.state.backup_config;need(c?.approved===true&&c.automatic===true&&c.collection_id===openCollection(this.collection).header.collection_id,'first_collection_backup_confirmation_required');
  this.state.grant=null;c.pending_coin_id=coin_id??c.pending_coin_id??'manual';c.last_backup={status:'running',started_at:new Date().toISOString()};this.save('configured_backup_pending');
  try{verifyTarget(this.collection,this.root,c,this.volume);verifySyntheticTest(this.root,c);const receipt=backupAndRestore(this.collection,this.root,c.parent,{volume:boundVolume(c,this.volume)});verifyTarget(this.collection,this.root,c,this.volume);
   c.last_backup={status:'verified',recorded_at:new Date().toISOString(),receipt};c.pending_coin_id=null;this.state.grant={receipt,remaining:5,expected:receipt.source_fingerprint};this.save('configured_backup_restore_verified');return {status:'verified',files:receipt.files,restore_verified:true,remaining:5};
  }catch(e){if(this.faulted)throw e;const error=/^[a-z0-9_]+$/.test(e.message)?e.message:'configured_backup_failed';c.last_backup={status:'failed',error,recorded_at:new Date().toISOString()};this.save('configured_backup_failed_blocks_import');return {status:'failed',error,restore_verified:false,next_import_blocked:true};}
 }
 async backup(parent){return this.exclusive(async()=>{need(!this.state.metadata_pending,'resolve_uncertain_metadata_first');need(this.state.session?.status!=='import_pending','resolve_uncertain_import_first');need(!parent||parent===this.state.backup_config?.parent,'configured_backup_target_required');return this.runConfiguredBackup();});}
 async commit(ids,confirmed){return this.exclusive(async()=>{
  need(!this.state.metadata_pending,'resolve_uncertain_metadata_first');
  const s=this.state.session;need(s?.status==='review','review_required');need(confirmed===true,'same_coin_confirmation_required');need(Array.isArray(ids)&&ids.length>0&&new Set(ids).size===ids.length&&ids.every(id=>s.photos.some(p=>p.id===id)),'selection_invalid');
  if(s.target_coin_id)need(readCoin(this.collection,s.target_coin_id).card_sha256===s.target_card_sha256,'coin_revision_changed_review_required');
  const snapshot=collectionSnapshot(this.collection);const grant=this.state.grant,firstTrial=!this.state.trial_used;
  need(!this.state.backup_config?.pending_coin_id,'backup_pending_retry_required');
  if(this.state.trial_used){need(this.state.backup_config?.approved===true&&this.state.backup_config?.synthetic_test?.passed===true&&grant?.remaining>0&&grant.expected===snapshot.fingerprint,'second_disk_backup_restore_required');
   const r=grant.receipt;need(r.restore_verified===true&&sha256(readPrivate(r.manifest_root,'manifest.json'))===r.manifest_sha256,'backup_receipt_invalid');const target=this.volume(r.backup);assertSecondDisk(this.volume(this.collection),target);assertSecondDisk(this.volume(this.root),target);
   need(JSON.stringify(target.disks)===JSON.stringify(r.targetVolume.disks),'backup_volume_changed');const backup=collectionSnapshot(r.backup,{audit:false}),restore=collectionSnapshot(r.restore,{audit:false});need(backup.fingerprint===r.source_fingerprint&&restore.fingerprint===r.source_fingerprint,'backup_or_restore_changed');}
  const selected=s.photos.filter(p=>ids.includes(p.id));for(const p of selected)need(sha256(readPrivate(this.root,p.original,10*1024*1024))===p.sha256,'stage_integrity_failed');
  // Durable intent precedes archive writes. Any exception/crash leaves a hard
  // stop rather than retrying or attributing partial data to another session.
  s.status='import_pending';s.selected=ids;s.archive_before_sha256=snapshot.fingerprint;this.save('import_intent');
  const result=await addPhotos(this.collection,selected.map(p=>inside(this.root,p.original)),{coin_id:s.target_coin_id??null});
  const after=collectionSnapshot(this.collection,{audit:false}),prefix='coins/'+result.coin_id;
  const oldFiles=new Map(snapshot.files.map(p=>[p.path,p.sha256]));
  need(snapshot.dirs.every(d=>after.dirs.includes(d))&&snapshot.files.every(f=>after.files.some(a=>a.path===f.path&&a.sha256===f.sha256))&&after.dirs.filter(d=>!snapshot.dirs.includes(d)).every(d=>d===prefix||d.startsWith(prefix+'/'))&&after.files.filter(f=>!oldFiles.has(f.path)).every(f=>f.path.startsWith(prefix+'/')),'concurrent_collection_change_review_required');
  s.status='committed';s.coin_id=result.coin_id;this.state.trial_used=true;if(firstTrial)this.state.grant=null;else if(grant){grant.remaining--;grant.expected=after.fingerprint;}
  // Persist the backup obligation together with the successful archive commit.
  // A crash cannot silently turn a saved but unbacked coin into success.
  const config=this.state.backup_config;if(config?.approved&&config.automatic)config.pending_coin_id=result.coin_id;
  this.save('archive_committed');const backup=config?.approved&&config.automatic?this.runConfiguredBackup(result.coin_id):{status:'awaiting_first_backup_approval'};return {...result,backup,identity:null,valuation_allowed:false};
 });}
 collectionView(){return collectionIndex(this.collection);}
 coin(id){return coinView(this.collection,id);}
 coinPreview(id,photoId){return coinPreview(this.collection,id,photoId);}
 async reviseCoin(body){return this.exclusive(async()=>reviseStationCoin(this,body));}
 async analyzeCoin(id,expected){return this.exclusive(()=>prepareLocalCoinPrint(this.collection,id,expected));}
 pending(){return inspectPending(this);}
 preview(id){const p=this.state.session?.photos.find(p=>p.id===id);need(p,'photo_not_found');const b=readPrivate(this.root,p.preview,2*1024*1024);need(sha256(b)===p.preview_sha256,'preview_integrity_failed');return b;}
 view(){const s=this.state.session,c=this.state.backup_config;return {metadata_pending:!!this.state.metadata_pending,session:s?{id:s.id,status:s.status,warning:s.warning,coin_id:s.coin_id,target_coin_id:s.target_coin_id??null,photos:s.photos.map(({id,name,sha256,verification})=>({id,name,sha256,verification}))}:null,source:this.source?{kind:this.source.kind}:null,trial_used:this.state.trial_used,bulk_permit_remaining:this.state.grant?.remaining??0,backup:c?{candidate:this.state.backup_candidate?.parent,target:c.parent,model:c.model,capacity:c.capacity,configured:true,test_passed:c.synthetic_test?.passed===true,approved:c.approved,automatic:c.automatic,status:c.last_backup?.status??'not_started',error:c.last_backup?.error,pending:!!c.pending_coin_id}: {candidate:this.state.backup_candidate?.parent,configured:false,approved:false,automatic:false,status:'not_configured'},identity:null,valuation_allowed:false};}
}
