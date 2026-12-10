import {makePhoto,provenance} from './fixtures.mjs';import {readSynthetic,validateReading} from './reader.mjs';import {BLOCKED,LIMITS,digest,sha256,exact,photoList,fixedPhoto,requestID} from './policy.mjs';
export class SyntheticService{
 constructor(store,{reader=readSynthetic}={}){this.store=store;this.reader=reader;this.active=new Set();this.busy=false;}
 async create(q){exact(q,['request_id','photo_ids','purpose']);requestID(q.request_id);photoList(q.photo_ids);if(q.purpose!=='preliminary_visual_observation')throw Error('purpose_invalid');const payload=digest(q);
  for(const id of this.store.ids()){const s=this.store.load(id).state;if(s.creation.request_id===q.request_id){if(s.creation.payload_sha256!==payload)throw Error('idempotency_conflict');return this.review(id);}}
  const sources=[],images=new Map();for(const id of q.photo_ids){const p=await makePhoto(id);sources.push({...provenance(p),original_file:id+'.bin'});images.set(id,p.bytes);}
  const h=digest(q.request_id).slice(0,32),case_id='CASE-'+h.slice(0,8)+'-'+h.slice(8,12)+'-'+h.slice(12,16)+'-'+h.slice(16,20)+'-'+h.slice(20),state={schema:'synthetic-preliminary-case/2',case_id,revision:0,creation:{request_id:q.request_id,payload_sha256:payload},sources,anchor_object:sources[0].object_fixture,initial_ids:q.photo_ids,readings:[],failures:[],operations:[],supplement_request:null,supplement_used:false,case_status:'saved_unprocessed',...BLOCKED};
  try{this.store.create(state,images);}catch(e){if(e.message!=='exclusive_directory_required')throw e;const prior=this.store.load(case_id).state;if(prior.creation.payload_sha256!==payload)throw Error('idempotency_conflict');}return this.review(state.case_id);
 }
 evidence(state){
  const quarantined=state.sources.filter(s=>s.object_fixture!==state.anchor_object).map(s=>({photo_id:s.id,reason:'different_forward_generator_object'})),valid=state.sources.filter(s=>!quarantined.some(q=>q.photo_id===s.id));
  const parents=valid.map((_,i)=>i),find=i=>parents[i]===i?i:(parents[i]=find(parents[i]));const duplicates=[];
  for(let i=0;i<valid.length;i++)for(let j=0;j<i;j++){const a=valid[i],b=valid[j],reason=a.original_sha256===b.original_sha256?'same_bytes':a.pixels_sha256===b.pixels_sha256?'same_decoded_pixels':a.source_group===b.source_group||a.derived_from===b.id||b.derived_from===a.id?'same_source_derivation':null;if(reason){parents[find(i)]=find(j);duplicates.push({photo_ids:[b.id,a.id],reason});}}
  const groups=new Map(valid.map((s,i)=>[s.id,find(i)])),proposals=[],conflicts=[];
  for(const r of state.readings){if(!groups.has(r.photo_id))continue;
   const join=words=>words.filter(w=>typeof w.text==='string').sort((a,b)=>a.box.y-b.box.y||a.box.x-b.box.x).map(w=>w.text).join(' ');
   for(const [method,words]of [['tesseract-primary',r.passes[0]?.words??[]],['tesseract-opponent',r.passes[1]?.words??[]],['procedural-geometry',r.geometry.words]]){const literal=join(words);proposals.push({photo_id:r.photo_id,source_group:groups.get(r.photo_id),method,literal:literal||null,status:'unverified_literal',coverage:r.processing_status==='COMPLETE_DECLARED_PATCH'?'complete_declared_patch_only':'partial',original_sha256:r.source.original_sha256,crop_sha256:r.crop.sha256,regions:words.map(w=>w.original_region??[(r.crop.region.left+w.box.x)/800,(r.crop.region.top+w.box.y)/800,w.box.width/800,w.box.height/800]),independent_photograph:method==='tesseract-primary',usable_for_gap_assessment:method==='tesseract-primary'&&r.passes[0]?.coverage_complete===true&&words.length>0&&words.every(w=>w.score>=80)});}
  }
  // Known same synthetic patch only. Future real-view registration is NOT
  // claimed. Different literals, even a lone minority, remain permanent.
  const clear=proposals.filter(p=>p.usable_for_gap_assessment),values=[...new Set(clear.map(p=>p.literal))];if(values.length>1)conflicts.push({code:'cross_photo_literal_disagreement',values,policy:'no_majority_vote'});
  for(const id of valid.map(p=>p.id)){const p=proposals.filter(p=>p.photo_id===id&&p.literal!==null);if(new Set(p.map(v=>v.literal)).size>1)conflicts.push({code:'same_photo_algorithm_disagreement',photo_id:id,values:[...new Set(p.map(v=>v.literal))],independent_photographs:1});}
  const missing=[];if(!clear.length)missing.push('readable_central_fragment');if(!clear.some(p=>/\d/.test(p.literal)))missing.push('readable_number_fragment');
  return {quarantined,duplicates,synthetic_source_groups:new Set(groups.values()).size,real_source_independence:'NOT_ESTABLISHED',proposals,conflicts,missing,global_coverage:'unknown',semantic_confirmation:false};
 }
 verifySources(s){for(const p of s.sources)if(sha256(this.store.photo(s.case_id,p.id))!==p.original_sha256)throw Error('stored_image_integrity_failed');}
 review(id){const loaded=this.store.load(id),s=loaded.state;this.verifySources(s);const evidence=this.evidence(s),running=s.operations.find(o=>o.status==='running');const status=running?(this.active.has(id)?'processing':'saved_interrupted_no_automatic_retry'):/security|technical/.test(s.case_status)?s.case_status:s.supplement_used&&(evidence.missing.length||evidence.conflicts.length)?'saved_unresolved':s.supplement_request&&!s.supplement_used?'waiting_one_supplement':s.case_status;
  const out={schema:s.schema,case_id:id,revision:s.revision,head_sha256:loaded.head_sha256,case_status:status,photos:s.sources,operations:s.operations,failures:s.failures,supplement_request:s.supplement_used?null:s.supplement_request,supplement_used:s.supplement_used,evidence,reading_summaries:s.readings.map(r=>({photo_id:r.photo_id,processing_status:r.processing_status,ocr_error:r.ocr_error,geometry_status:r.geometry.status,geometry_reason:r.geometry.reason,raw_result_sha256:digest(r)})),retention:'all_originals_readings_and_append_only_history_preserved',synthetic_only:true,...BLOCKED};if(Buffer.byteLength(JSON.stringify(out))>LIMITS.response_bytes)throw Error('response_limit');return out;
 }
 async process(id,q,{supplement=false}={}){
  exact(q,supplement?['request_id','expected_revision','photo_id']:['request_id','expected_revision','photo_ids']);requestID(q.request_id);if(!Number.isInteger(q.expected_revision)||q.expected_revision<1)throw Error('revision_invalid');if(supplement)fixedPhoto(q.photo_id);else photoList(q.photo_ids);
  let s=this.store.load(id).state;const hash=digest({kind:supplement?'supplement':'initial',q}),prior=s.operations.find(o=>o.request_id===q.request_id);if(prior){if(prior.payload_sha256!==hash)throw Error('idempotency_conflict');return this.review(id);}
  if(s.revision!==q.expected_revision)throw Error('revision_conflict');if(this.busy)throw Error('processing_busy');if(s.operations.some(o=>o.status==='running'))throw Error('interrupted_operation_requires_review');
  if(supplement){if(!s.supplement_request||s.supplement_used)throw Error('supplement_not_allowed');if(s.sources.some(p=>p.id===q.photo_id))throw Error('new_supplement_required');}
  else if(s.operations.length||digest(q.photo_ids)!==digest(s.initial_ids))throw Error('single_initial_operation_required');
  this.verifySources(s);this.busy=true;this.active.add(id);
  try{
   s.operations.push({request_id:q.request_id,payload_sha256:hash,status:'running',kind:supplement?'supplement':'initial',photo_ids:supplement?[q.photo_id]:q.photo_ids});s.case_status='processing';s=this.store.append(id,s,s.revision);
   if(supplement){const p=await makePhoto(q.photo_id),source={...provenance(p),original_file:q.photo_id+'.bin'};this.store.addPhoto(id,source,p.bytes);s.sources.push(source);s.supplement_used=true;if(s.sources.length>6)throw Error('retained_photo_limit');}
   const op=s.operations.at(-1),ids=op.photo_ids;let securityFailure=false;
   for(const photo_id of ids){const source=s.sources.find(p=>p.id===photo_id);if(source.object_fixture!==s.anchor_object){s.failures.push({photo_id,error:'foreign_synthetic_object_quarantined',...BLOCKED});s=this.store.append(id,s,s.revision);continue;}
    try{const photo=await makePhoto(photo_id);if(digest(provenance(photo))!==digest((({original_file,...p})=>p)(source)))throw Error('stored_source_integrity_failed');if(!photo.bytes.equals(this.store.photo(id,photo_id)))throw Error('stored_image_integrity_failed');const result=await validateReading(await this.reader(photo_id),photo);s.readings.push(result);}
    catch(e){const error=/^[a-z_]+$/.test(e.message)?e.message:'synthetic_processing_failed';s.failures.push({photo_id,error,...BLOCKED});if(/integrity|invalid|forged|unlock|network/.test(error))securityFailure=true;}
    s=this.store.append(id,s,s.revision);if(securityFailure)break;
   }
   const evidence=this.evidence(s),technicalFailure=s.failures.length>0||s.readings.some(r=>r.processing_status==='PARTIAL');s.operations.at(-1).status=securityFailure?'security_stopped':s.failures.some(f=>ids.includes(f.photo_id))?'failed_preserved':'completed';s.case_status=securityFailure?'saved_security_review':technicalFailure?'saved_technical_review':'saved_for_review';
   if(!supplement&&!securityFailure&&!technicalFailure&&!evidence.quarantined.length&&(evidence.missing.length||evidence.conflicts.length))s.supplement_request={count:1,reason:evidence.conflicts.length?'literal_contradiction':evidence.missing[0],expected_literal:null,instruction:!evidence.conflicts.length&&evidence.missing[0]==='readable_number_fragment'?'Pridajte jeden ostrý detail oblasti s číslicami aj s okolím. Použite rozptýlené svetlo bez blesku.':'Pridajte jeden ostrý detail nejasnej oblasti aj s okolím. Použite rozptýlené svetlo bez blesku.',automatic_requests_remaining:1};
   s=this.store.append(id,s,s.revision);return this.review(id);
  }finally{this.active.delete(id);this.busy=false;}
 }
 // Raw result/original retrieval requires the same token/origin checks as API.
 raw(id,photo_id){fixedPhoto(photo_id);const s=this.store.load(id).state;return s.readings.find(r=>r.photo_id===photo_id)??null;}
 original(id,photo_id){fixedPhoto(photo_id);const s=this.store.load(id).state,p=s.sources.find(p=>p.id===photo_id);if(!p)return null;const b=this.store.photo(id,photo_id);if(sha256(b)!==p.original_sha256)throw Error('stored_image_integrity_failed');return {bytes:b,sha256:p.original_sha256};}
}
