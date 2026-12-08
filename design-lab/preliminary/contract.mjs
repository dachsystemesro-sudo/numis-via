// Executable SYNTHETIC contract specification. Not an API handler or reader.
import {createHash} from 'node:crypto';
import requestSchema from './request.schema.json' with {type:'json'};
import observationSchema from './observation.schema.json' with {type:'json'};
import responseSchema from './response.schema.json' with {type:'json'};
export const hash=b=>createHash('sha256').update(b).digest('hex');
export const digest=v=>hash(Buffer.from(JSON.stringify(v)));
export const DESIGN_POLICY=Object.freeze({synthetic_only:true,runtime_adapter_implemented:false,ocr_enabled:false,max_initial_photos:5,max_supplements:1,max_retained_photos:6,max_observations_per_photo:128,identity:null,valuation_allowed:false,passport_issuance_allowed:false});
// Deliberately limited local schema evaluator for the keywords used above.
// This is test tooling, not a proposed production JSON-schema implementation.
function check(s,v,depth=0){
 if(depth>12)throw Error('contract_depth_limit');
 const allowed=['$schema','title','$ref','type','additionalProperties','required','properties','items','const','enum','pattern','minLength','maxLength','minimum','maximum','minItems','maxItems','uniqueItems'];if(Object.keys(s).some(k=>!allowed.includes(k)))throw Error('contract_schema_keyword');
 if(s.$ref){if(s.$ref!=='./observation.schema.json'||Object.keys(s).length!==1)throw Error('contract_ref_forbidden');return check(observationSchema,v,depth+1);}
 if('const'in s&&JSON.stringify(v)!==JSON.stringify(s.const)||s.enum&&!s.enum.includes(v))throw Error('contract_value_invalid');
 if(s.type){const types=Array.isArray(s.type)?s.type:[s.type],ok=types.some(t=>t==='null'?v===null:t==='array'?Array.isArray(v):t==='object'?v!==null&&Object.getPrototypeOf(v)===Object.prototype:t==='integer'?Number.isSafeInteger(v):t==='number'?typeof v==='number'&&Number.isFinite(v):typeof v===t);if(!ok)throw Error('contract_type_invalid');}
 if(typeof v==='number'&&(!Number.isFinite(v)||s.minimum!==undefined&&v<s.minimum||s.maximum!==undefined&&v>s.maximum))throw Error('contract_range_invalid');
 if(typeof v==='string'&&(s.maxLength!==undefined&&v.length>s.maxLength||s.pattern&&!new RegExp(s.pattern,'u').test(v)||/[\u0000-\u001f]/u.test(v)))throw Error('contract_string_invalid');
 if(Array.isArray(v)){if(v.length<(s.minItems??0)||v.length>(s.maxItems??Infinity)||s.uniqueItems&&new Set(v.map(x=>JSON.stringify(x))).size!==v.length)throw Error('contract_array_invalid');for(const x of v)check(s.items??{},x,depth+1);}
 else if(v&&typeof v==='object'){if((s.required??[]).some(k=>!Object.hasOwn(v,k))||s.additionalProperties===false&&Object.keys(v).some(k=>!Object.hasOwn(s.properties??{},k)))throw Error('contract_properties_invalid');for(const [k,x]of Object.entries(v))if(s.properties?.[k])check(s.properties[k],x,depth+1);}
}
export function validateProposedRequest(value){if(Buffer.byteLength(JSON.stringify(value))>65536)throw Error('contract_byte_limit');check(requestSchema,value);return true;}
export function checkProposedRevision(actual,expected){if(!Number.isSafeInteger(actual)||!Number.isSafeInteger(expected)||actual!==expected)throw Error('proposed_revision_conflict');return true;}
export function validateProposedResponse(value,registry){
 if(Buffer.byteLength(JSON.stringify(value))>1024*1024)throw Error('contract_byte_limit');check(responseSchema,value);const seen=new Set(),counts=new Map();
 if(value.photo_ids.some(id=>!registry.some(a=>a.photo_id===id)))throw Error('response_source_unknown');
 for(const o of value.observations){if(!value.photo_ids.includes(o.photo_id)||seen.has(o.observation_id))throw Error('response_source_or_duplicate_invalid');seen.add(o.observation_id);counts.set(o.photo_id,(counts.get(o.photo_id)??0)+1);if(counts.get(o.photo_id)>128)throw Error('observation_limit');validateSyntheticObservation(o,registry.find(a=>a.photo_id===o.photo_id));}return true;
}
export function validateSyntheticObservation(o,asset){
 check(observationSchema,o);
 if(!asset||o.photo_id!==asset.photo_id||o.original_sha256!==asset.original_sha256||o.pixels_sha256!==asset.pixels_sha256)throw Error('observation_source_integrity_failed');
 if(JSON.stringify(o.source_frame)!==JSON.stringify(asset.source_frame)||o.source_frame.width*o.source_frame.height>25000000)throw Error('observation_frame_integrity_failed');
 const [x,y,w,h]=o.region;if(w<=0||h<=0||x+w>1||y+h>1)throw Error('observation_region_invalid');
 if(o.status==='unverified_literal'&&(!o.literal||/[?\uFFFD]/u.test(o.literal)||o.coverage!=='complete_declared_region_only')||o.status==='unreadable'&&o.literal!==null)throw Error('observation_uncertainty_invalid');
 const {binding_sha256,...body}=o;if(binding_sha256!==digest(body))throw Error('observation_binding_failed');return true;
}
export function sealObservation(body){return {...body,binding_sha256:digest(body)};}
export function proposedEndpointState(request){validateProposedRequest(request);return {status:'NOT_IMPLEMENTED',reason:'separate_approval_required',runtime_adapter_implemented:false,ocr_enabled:false,identity:null,valuation_allowed:false,passport_issuance_allowed:false};}
