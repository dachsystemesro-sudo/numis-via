import sharp from 'sharp';
import {readCoin} from './private-collection.mjs';
import {readPrivate,sha256} from './collection-storage.mjs';
import {WORKING_PHOTO_BYTES} from './collection-resource-limits.mjs';
import {captureCoverage} from './collection-capture.mjs';
import {referenceState} from './reference-source-audit.mjs';
import {reviewPilotReference} from '../api/pilot-reference.js';
import registry from '../data/pilot/sources.json' with {type:'json'};

export const COINPRINT_FIELDS=['denomination','country_text','date','main_motif','coat_of_arms','mint_mark','engraver_mark','micro_symbols','geometry','edge'];
const need=(v,e)=>{if(!v)throw Error(e);};
const norm=x=>String(x).normalize('NFC').replace(/\s+/g,' ').trim();
const at=(x,p)=>p.split('.').reduce((v,k)=>v?.[k],x);
const flags={identity:null,valuation_allowed:false,passport_issued:false,ready_for_issue:false};

function boundObservation(o,card){
 const image=card.images.find(p=>p.id===o?.image_id),r=o?.region;
 return image&&o.original_sha256===image.original_sha256&&o.working_sha256===image.working_sha256&&
  typeof o.value==='string'&&o.value.trim().length>0&&o.value.length<=1000&&!/[?\uFFFD]/.test(o.value)&&
  typeof o.visible_evidence==='string'&&o.visible_evidence.trim().length>0&&o.visible_evidence.length<=2000&&
  Array.isArray(r)&&r.length===4&&r.every(Number.isFinite)&&r[0]>=0&&r[1]>=0&&r[2]>0&&r[3]>0&&r[0]+r[2]<=1&&r[1]+r[3]<=1;
}

// Test/provider boundary only. The HTTP API never accepts passes, verdicts,
// independence labels or reference replacements from the browser.
// Even complete synthetic agreement has no authority to confirm a specimen.
export function compareLocalEvidence(card,{passes=[],verifier=null,references=referenceState()}={}){
 need(Array.isArray(passes)&&passes.length<=8,'observation_passes_invalid');
 const ids=new Set(),groups=new Set();
 for(const p of passes){need(typeof p.id==='string'&&!ids.has(p.id)&&typeof p.independence_group==='string'&&p.independence_group.trim()&&Array.isArray(p.observations)&&p.observations.length<=COINPRINT_FIELDS.length,'observation_pass_invalid');ids.add(p.id);groups.add(p.independence_group);
  need(new Set(p.observations.map(o=>o.field)).size===p.observations.length&&p.observations.every(o=>COINPRINT_FIELDS.includes(o.field)),'observation_field_invalid');}
 const features=COINPRINT_FIELDS.map(field=>{
  const observations=passes.map(p=>({pass_id:p.id,independence_group:p.independence_group,observation:p.observations.find(o=>o.field===field)}));
  const valid=observations.filter(o=>boundObservation(o.observation,card));
  const values=[...new Set(valid.map(o=>norm(o.observation.value)))];
  const supportedGroups=new Set(valid.map(o=>o.independence_group));
  const opposing=verifier?.observations?.filter(o=>o.field===field)??[];
  const separate=verifier&&typeof verifier.id==='string'&&!ids.has(verifier.id)&&typeof verifier.independence_group==='string'&&verifier.independence_group.trim()&&!groups.has(verifier.independence_group);
  const opposition=opposing.length===1&&boundObservation(opposing[0],card)?opposing[0]:null;
  const contradictory=values.length>1||opposition&&values.length&&norm(opposition.value)!==values[0];
  const agreed=values.length===1&&supportedGroups.size>=2&&separate&&opposition&&norm(opposition.value)===values[0]&&valid.length===passes.length;
  return {field,value:agreed?values[0]:null,status:contradictory?'conflict':agreed?'corroborated_observation':'unverified',
   observations:valid.map(o=>({pass_id:o.pass_id,independence_group:o.independence_group,...o.observation})),opponent:opposition,
   blockers:[...(contradictory?['critical_contradiction']:[]),...(!agreed?['independent_observation_and_opponent_required']:[])]};
 });
 const candidates=references.pilot.records.map(record=>{
  const matrix=references.matrix.variants.find(v=>v.catalogue_id===record.catalogue_id);
  const comparisons=features.map(f=>{const expected=at(record,f.field),reference_status=matrix?.fields[f.field]?.status??'UNVERIFIED';
   return {field:f.field,observed:f.value,expected_unverified:expected??null,reference_status,
    result:f.status==='conflict'?'observation_conflict':f.value===null?'missing_observation':expected==null?'missing_reference_value':norm(expected)===f.value?'provisional_match':'contradiction'};});
  const reference_review=reviewPilotReference(record,registry);
  return {catalogue_id:record.catalogue_id,label:record.label,reference_complete:reference_review.valid,reference_errors:reference_review.errors,reference_conflicts:Object.entries(matrix?.fields??{}).filter(([,c])=>c.status==='CONFLICT').map(([field])=>field),
   comparisons,contradictions:comparisons.filter(c=>['contradiction','observation_conflict'].includes(c.result)).map(c=>c.field),
   missing:comparisons.filter(c=>['missing_observation','missing_reference_value'].includes(c.result)).map(c=>c.field),eligible_for_confirmation:false};
 });
 return {features,candidates,independent_primary_groups:groups.size,opponent_present:!!verifier,reference_summary:{complete_variants:candidates.filter(c=>c.reference_complete).length,total_variants:candidates.length,counts:references.matrix.counts,review_sha256:references.review_sha256,history_head_sha256:references.history_head_sha256,checked_at:references.checked_at},...flags};
}

export async function prepareLocalCoinPrint(root,id,expected){
 const {card,card_sha256}=readCoin(root,id);need(expected===card_sha256,'coin_revision_changed_review_required');
 const coverage=captureCoverage(card),evidence=compareLocalEvidence(card),variants=[];
 // This is preparation, not OCR or visual recognition. Derived views of one
 // source are never counted as independent recognition passes.
 if(coverage.collector_capture_complete){for(const image of card.images){
  const input=readPrivate(root,image.working,WORKING_PHOTO_BYTES);need(sha256(input)===image.working_sha256,'asset_integrity_failed');
  for(const name of ['working','grayscale_normalized','grayscale_inverted']){
   let pipeline=sharp(input,{failOn:'warning',limitInputPixels:25000000}).resize({width:1600,height:1600,fit:'inside',withoutEnlargement:true});
   if(name!=='working')pipeline=pipeline.grayscale().normalize();if(name==='grayscale_inverted')pipeline=pipeline.negate({alpha:false});
   const bytes=await pipeline.png().toBuffer(),m=await sharp(bytes).metadata();
   variants.push({image_id:image.id,source_working_sha256:image.working_sha256,variant:name,sha256:sha256(bytes),width:m.width,height:m.height,stored:false,recognition_performed:false});
  }
 }}
 need(readCoin(root,id).card_sha256===card_sha256,'coin_revision_changed_during_analysis');
 const fingerprint=sha256(Buffer.from(JSON.stringify({algorithm:'local-coinprint-preparation/1',card_sha256,reference_head:evidence.reference_summary.history_head_sha256,images:card.images.map(p=>({id:p.id,original:p.original_sha256,pixels:p.pixel_sha256,working:p.working_sha256})),variants,features:evidence.features,measurements:card.measurements,sharp:sharp.versions.sharp,vips:sharp.versions.vips})));
 return {schema_version:'local-coinprint-report/1',status:'BLOCKED',coin_id:id,card_sha256,technical_fingerprint_sha256:fingerprint,generated_at:new Date().toISOString(),coverage,
  preprocessing:variants,recognition:{status:'NOT_CONFIGURED',independent_passes:0,external_calls:0,accuracy:'NOT_MEASURED',note:'Lokálny rozpoznávač nie je pripojený. Nevytvárame odhadnuté znaky ani fiktívne priechody.'},
  ...evidence,measurements:{reported:card.measurements,verified:false,reason:'calibration_and_independent_measurement_review_required'},
  blockers:[...coverage.missing.map(r=>'capture:'+r),'local_recognition_provider_missing','independent_feature_passes_missing','adversarial_verification_missing',
   ...(evidence.reference_summary.complete_variants<9?['complete_pilot_references_missing']:[]),'specimen_and_edge_semantic_review_missing','identity_authorization_not_implemented'],
  persistence:'read_only_no_archive_writes',...flags};
}
