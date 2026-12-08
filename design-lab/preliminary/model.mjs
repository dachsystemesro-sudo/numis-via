// SYNTHETIC executable design only. No OCR, filesystem, HTTP or archive adapter.
import {DESIGN_POLICY,digest,sealObservation,validateSyntheticObservation} from './contract.mjs';
export const SCENARIOS=['complete_unverified','missing_decisive','optional_gap','failed_supplement','helpful_supplement','conflict','derived_duplicate','byte_duplicate','pixel_duplicate','wrong_specimen','hash_mismatch','unknown_correspondence','uncertain_literal','resume_after_restart'];
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),clone=v=>structuredClone(v);
const idFor=(name,n)=>{const s=digest([name,n]).slice(0,32);return 'CASE-'+[s.slice(0,8),s.slice(8,12),s.slice(12,16),s.slice(16,20),s.slice(20)].join('-');};
export function syntheticObservation(asset,{id='OBS-'+asset.photo_id,feature='visible_fragment',literal='AB',status='unverified_literal',coverage='complete_declared_region_only',correspondence='synthetic_same_region',method='SYNTHETIC_STUB_A'}={}){
 return sealObservation({schema:'proposed-preliminary-observation/1',observation_id:id,photo_id:asset.photo_id,original_sha256:asset.original_sha256,pixels_sha256:asset.pixels_sha256,source_frame:clone(asset.source_frame),feature,correspondence,method_group:method,literal,status,coverage,region:feature==='number_detail'?[.40,.56,.25,.20]:[.30,.35,.40,.25]});
}
function append(journal,type,payload){const previous=journal.at(-1),event={schema:'synthetic-case-event/1',case_id:journal[0]?.case_id??payload.case_id,revision:journal.length+1,previous_sha256:previous?.sha256??null,type,payload:clone(payload)};journal.push({...event,sha256:digest(event)});}
export function validateJournal(journal,expectedHead){
 if(!Array.isArray(journal)||!journal.length||journal.length>64)throw Error('journal_limit');let prev=null;
 for(const [i,e]of journal.entries()){const {sha256,...body}=e;if(e.schema!=='synthetic-case-event/1'||e.revision!==i+1||e.previous_sha256!==prev||e.case_id!==journal[0].case_id||sha256!==digest(body))throw Error('journal_integrity_failed');prev=sha256;}
 if(expectedHead!==prev)throw Error('journal_anchor_failed');return true;
}
function fold(journal,registry){
 const state={case_id:journal[0].case_id,photo_ids:[],observations:[],supplement_used:false,requested_feature:null,required_features:['visible_fragment'],optional_features:[],optional_unknown_features:[],unknown_features:[],conflicts:[],technical_verified:[],quarantine:[],source_groups:0,case_status:'saved_for_review',identity:null,valuation_allowed:false,passport_issuance_allowed:false,decision:'BLOCKED',ocr_enabled:false,simulation_only:true};
 const obsIds=new Set();for(const e of journal){
  if(e.type==='case_started'){state.required_features=e.payload.required_features;state.optional_features=e.payload.optional_features??[];}
  if(e.type==='photo_attached'){if(!state.photo_ids.includes(e.payload.photo_id))state.photo_ids.push(e.payload.photo_id);}
  if(e.type==='observation_recorded'){if(obsIds.has(e.payload.observation_id))throw Error('duplicate_observation_id');obsIds.add(e.payload.observation_id);state.observations.push(e.payload);}
  if(e.type==='supplement_requested')state.requested_feature=e.payload.feature;
  if(e.type==='supplement_received')state.supplement_used=true;
 }
 if(state.photo_ids.length>DESIGN_POLICY.max_retained_photos)throw Error('retained_photo_limit');
 const good=[];for(const id of state.photo_ids){const a=registry.find(a=>a.photo_id===id);if(!a||a.provenance!=='forward_synthetic_fixture_only'||a.object_fixture!=='A'){state.quarantine.push({photo_id:id,reason:'unverified_or_wrong_synthetic_specimen'});continue;}
  const observations=state.observations.filter(o=>o.photo_id===id);let reason=null;for(const o of observations){try{validateSyntheticObservation(o,a);}catch(e){reason=e.message;break;}}
  if(reason){state.quarantine.push({photo_id:id,reason});continue;}
  if(observations.length>DESIGN_POLICY.max_observations_per_photo)throw Error('observation_limit');state.technical_verified.push({photo_id:id,original_sha256:a.original_sha256,pixels_sha256:a.pixels_sha256,status:'synthetic_manifest_integrity_only'});good.push(a);
 }
 // Union of bytes, decoded pixels, capture provenance and derivation ancestry.
 // A different hash alone can NEVER manufacture a fresh independent source.
 const parents=good.map((_,i)=>i),find=i=>parents[i]===i?i:(parents[i]=find(parents[i]));
 for(let i=0;i<good.length;i++)for(let j=0;j<i;j++)if(good[i].original_sha256===good[j].original_sha256||good[i].pixels_sha256===good[j].pixels_sha256||good[i].source_group===good[j].source_group||good[i].derived_from===good[j].photo_id||good[j].derived_from===good[i].photo_id)parents[find(i)]=find(j);
 state.source_groups=new Set(good.map((_,i)=>find(i))).size;state.source_group_note='Synthetic provenance groups only; real independence NOT_VERIFIED';
 const accepted=new Set(good.map(a=>a.photo_id)),clear=state.observations.filter(o=>accepted.has(o.photo_id)&&o.status==='unverified_literal'&&o.coverage==='complete_declared_region_only'&&o.correspondence==='synthetic_same_region');
 for(const feature of ['visible_fragment','number_detail','edge_texture','shape_fragment']){const values=[...new Set(clear.filter(o=>o.feature===feature).map(o=>o.literal))];if(values.length>1)state.conflicts.push({feature,literals:values,status:'unresolved_no_majority_vote'});if(state.required_features.includes(feature)&&!values.length)state.unknown_features.push(feature);if(state.optional_features.includes(feature)&&!values.length)state.optional_unknown_features.push(feature);}
 // Every literal, including unknown/quarantined alternatives, stays verbatim.
 state.literal_groups=['visible_fragment','number_detail','edge_texture','shape_fragment'].map(feature=>({feature,proposals:state.observations.filter(o=>o.feature===feature).map(o=>({photo_id:o.photo_id,literal:o.literal,status:o.status,usable_for_preliminary_display:clear.includes(o)})),semantic_confirmation:false}));
 state.case_status=state.quarantine.length?'saved_technical_review':state.supplement_used&&(state.unknown_features.length||state.conflicts.length)?'saved_unresolved':state.requested_feature&&!state.supplement_used?'waiting_one_supplement':'saved_for_review';
 return state;
}
function nextRequest(s){
 if(s.supplement_used||s.requested_feature||s.quarantine.length)return null;
 const feature=s.conflicts.find(c=>s.required_features.includes(c.feature))?.feature??s.unknown_features[0];if(!feature)return null;
 return {feature,count:1,expected_literal:null,instruction:feature==='number_detail'?'Pridajte jednu ostrú fotografiu časti s číslicami aj s ich okolím. Použite rozptýlené svetlo bez blesku.':feature==='edge_texture'?'Pridajte jednu ostrú fotografiu hrany mince zboku.':'Pridajte jednu ostrú detailnú fotografiu nejasného znaku aj s jeho okolím.',preserve_existing_photos:true};
}
export function runSyntheticScenario(name,initialCount,registry){
 if(!SCENARIOS.includes(name)||!Number.isInteger(initialCount)||initialCount<1||initialCount>5)throw Error('closed_synthetic_scenario_required');
 const assets=clone(registry);if(!Array.isArray(assets)||assets.length!==10||assets.some(a=>a.provenance!=='forward_synthetic_fixture_only'))throw Error('synthetic_registry_required');
 const keys=['photo_id','original_sha256','pixels_sha256','source_frame','capture_event','source_group','derived_from','object_fixture','declared_view','provenance','independence_in_real_world'];
 if(new Set(assets.map(a=>a.photo_id)).size!==10||assets.some(a=>Object.keys(a).some(k=>!keys.includes(k))||!/^PHOTO-(?:A[1-6]|B1|DERIVED|PIXEL-DUP|BYTE-DUP)$/.test(a.photo_id)||!/^[a-f0-9]{64}$/.test(a.original_sha256)||!/^[a-f0-9]{64}$/.test(a.pixels_sha256)||typeof a.capture_event!=='string'||a.capture_event.length>80||typeof a.source_group!=='string'||a.source_group.length>80||!['A','B'].includes(a.object_fixture)||a.independence_in_real_world!=='NOT_VERIFIED'))throw Error('synthetic_registry_invalid');
 const lookup=id=>assets.find(a=>a.photo_id===id),journal=[],case_id=idFor(name,initialCount),needsNumber=['missing_decisive','failed_supplement','helpful_supplement','resume_after_restart'].includes(name);
 append(journal,'case_started',{case_id,required_features:needsNumber?['visible_fragment','number_detail']:['visible_fragment'],optional_features:name==='optional_gap'?['edge_texture']:[],initial_photo_count:initialCount,contract:'synthetic-design-only'});
 const ids=Array.from({length:initialCount},(_,i)=>'PHOTO-A'+(i+1));
 if(initialCount>1&&['derived_duplicate','byte_duplicate','pixel_duplicate'].includes(name))ids[initialCount-1]=name==='derived_duplicate'?'PHOTO-DERIVED':name==='byte_duplicate'?'PHOTO-BYTE-DUP':'PHOTO-PIXEL-DUP';
 if(name==='wrong_specimen')ids[initialCount-1]='PHOTO-B1';
 for(const [i,id]of ids.entries()){
  append(journal,'photo_attached',{photo_id:id,origin:'forward_fixture'});const a=lookup(id);let o=syntheticObservation(a,{feature:i===3?'edge_texture':'visible_fragment',literal:i===3?'parallel_marks':'AB'});
  if(name==='uncertain_literal'&&i===0)o=syntheticObservation(a,{literal:'A?',status:'uncertain',coverage:'partial'});
  if(name==='unknown_correspondence')o=syntheticObservation(a,{correspondence:'unverified'});
  if(name==='hash_mismatch'&&i===ids.length-1)o={...o,original_sha256:'0'.repeat(64)};
  append(journal,'observation_recorded',o);
 }
 if(name==='conflict')append(journal,'observation_recorded',syntheticObservation(lookup(ids[0]),{id:'OBS-CONFLICT',literal:'AC',method:'SYNTHETIC_STUB_B'}));
 const beforeRequest=fold(journal,assets),request=nextRequest(beforeRequest);
 if(request)append(journal,'supplement_requested',request);
 const initial=fold(journal,assets),initialHead=journal.at(-1).sha256;validateJournal(journal,initialHead);
 if(['failed_supplement','helpful_supplement','resume_after_restart'].includes(name)){
  append(journal,'supplement_received',{photo_id:'PHOTO-A6',attempt:1});append(journal,'photo_attached',{photo_id:'PHOTO-A6',origin:'new_synthetic_exposure'});
  append(journal,'observation_recorded',syntheticObservation(lookup('PHOTO-A6'),{id:'OBS-SUPPLEMENT',feature:'number_detail',literal:name==='helpful_supplement'?'37':null,status:name==='helpful_supplement'?'unverified_literal':'unreadable',coverage:name==='helpful_supplement'?'complete_declared_region_only':'unknown'}));
 }
 if(name==='conflict'){
  append(journal,'supplement_received',{photo_id:'PHOTO-A6',attempt:1});append(journal,'photo_attached',{photo_id:'PHOTO-A6',origin:'new_synthetic_exposure'});append(journal,'observation_recorded',syntheticObservation(lookup('PHOTO-A6'),{id:'OBS-SUPPLEMENT',literal:'AB'}));
 }
 const receipt={case_id,revision:journal.length,head_sha256:journal.at(-1).sha256};validateJournal(journal,receipt.head_sha256);const restored=JSON.parse(JSON.stringify(journal));validateJournal(restored,receipt.head_sha256);const final=fold(restored,assets);
 if(!same(final,fold(journal,assets)))throw Error('synthetic_resume_mismatch');
 return {schema:'synthetic-preliminary-case/1',name,initial_count:initialCount,policy:DESIGN_POLICY,initial,request,final,next_request:nextRequest(final),journal:restored,receipt,resume_verified:true,original_initial_head_sha256:initialHead,simulated_literals_not_ocr:true,runtime_adapter_implemented:false,ocr_calls:0,collection_writes:0,identity:null,valuation_allowed:false,passport_issuance_allowed:false,decision:'BLOCKED'};
}
export function runSyntheticSuite(registry){return SCENARIOS.flatMap(name=>[1,2,3,4,5].map(n=>runSyntheticScenario(name,n,registry)));}
