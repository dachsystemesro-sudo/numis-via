import sharp from 'sharp';
import {readCoin,listCollection,validateCoinPatch,reviseCoin} from './private-collection.mjs';
import {captureCoverage,CAPTURE_VIEWS} from './collection-capture.mjs';
import {readPrivate,sha256} from './collection-storage.mjs';
import {WORKING_PHOTO_BYTES} from './collection-resource-limits.mjs';
const need=(v,e)=>{if(!v)throw Error(e);};

export function coinView(collection,id){
 const {card,card_sha256}=readCoin(collection,id);
 // Only identifier-bound asset routes are served; disk paths are unnecessary.
 return {coin_id:id,card_sha256,revision:card.revision,title:card.title,notes:card.notes,identification_status:card.identification_status,
  identity_proposal:card.identity_proposal,identity:null,valuation_allowed:false,passport:card.passport,
  provenance:card.provenance,rights:card.rights,measurements:card.measurements,
  evidence_documents:card.evidence_documents.map(({id,kind,sha256})=>({id,kind,sha256})),
  photos:card.images.map(({id,source_filename,original_sha256,working_sha256,pixel_sha256,width,height,roles,captured_at,readability})=>({id,name:source_filename,original_sha256,working_sha256,pixel_sha256,width,height,roles,captured_at,readability:readability??'not_reviewed'})),
  coverage:captureCoverage(card),capture_views:CAPTURE_VIEWS,asset_integrity_verified:true};
}
export async function coinPreview(collection,id,photoId){
 const {card}=readCoin(collection,id,{verifyAssets:false}),image=card.images.find(p=>p.id===photoId);need(image,'coin_photo_not_found');
 const bytes=readPrivate(collection,image.working,WORKING_PHOTO_BYTES);need(sha256(bytes)===image.working_sha256,'asset_integrity_failed');
 return sharp(bytes,{failOn:'warning',limitInputPixels:25000000}).resize({width:800,height:800,fit:'inside',withoutEnlargement:true}).jpeg().toBuffer();
}
export function reviseStationCoin(station,{coin_id,card_sha256,confirmed,patch}){
 need(confirmed===true,'card_revision_confirmation_required');
 need(!station.state.metadata_pending,'resolve_uncertain_metadata_first');
 need(!station.state.backup_config?.pending_coin_id,'backup_pending_retry_required');
 need(!station.state.session||['committed','quarantined'].includes(station.state.session.status),'resolve_current_session_first');
 const old=readCoin(station.collection,coin_id);need(old.card_sha256===card_sha256,'coin_revision_changed_review_required');
 validateCoinPatch(old.card,patch); // Reject invalid fields before recording intent.
 station.state.metadata_pending={coin_id,previous_card_sha256:card_sha256,patch_sha256:sha256(Buffer.from(JSON.stringify(patch)))};
 station.save('metadata_intent');
 const result=reviseCoin(station.collection,coin_id,patch);
 station.state.metadata_pending=null;
 const c=station.state.backup_config;if(c?.approved&&c.automatic)c.pending_coin_id=coin_id;
 station.save('metadata_committed');
 return {...result,backup:c?.approved&&c.automatic?station.runConfiguredBackup(coin_id):{status:'awaiting_first_backup_approval'}};
}
export function inspectPending(station){
 const s=station.state.session,pending=s?.status==='import_pending'||!!station.state.metadata_pending;
 const data=listCollection(station.collection,{verifyAssets:true}),selected=new Set((s?.selected??[]).map(id=>s.photos.find(p=>p.id===id)?.sha256).filter(Boolean));
 return {pending,kind:station.state.metadata_pending?'metadata':s?.status==='import_pending'?'import':null,
  session_id:s?.id??null,target_coin_id:s?.target_coin_id??null,selected_photos:selected.size,
  archive_matches:pending?data.coins.map(({card,card_sha256})=>({coin_id:card.coin_id,card_sha256,revision:card.revision,matching_photos:card.images.filter(p=>selected.has(p.original_sha256)).length})).filter(c=>c.matching_photos||c.coin_id===station.state.metadata_pending?.coin_id):[],
  incomplete_coin_ids:data.incomplete,automatic_retry:false,history_preserved:true,operator_review_required:pending};
}
