import {createHash} from 'node:crypto';
export const sha256=b=>createHash('sha256').update(b).digest('hex');
export const digest=o=>sha256(Buffer.from(JSON.stringify(o)));
export const BLOCKED=Object.freeze({identity:null,valuation_allowed:false,passport_issuance_allowed:false,decision:'BLOCKED',real_accuracy:'UNMEASURED'});
export const LIMITS=Object.freeze({initial_photos:5,supplements:1,retained_photos:6,observations_per_photo:128,request_bytes:65536,response_bytes:1048576,image_bytes:10485760,decoded_pixels:25000000,working_pixels:2560000,timeout_ms:60000,old_space_mb:384,output_bytes:3145728,stderr_bytes:65536,safe_outer:.97,cases:32,journal_entries:64,snapshot_bytes:3145728});
export const PHOTO_IDS=Object.freeze(['A1','A2','A3','A4','A5','A6','B1','BLANK','PARTIAL','PHONE','CONFLICT','DUPLICATE','PIXEL-DUPLICATE','DERIVED','EDGE']);
export function fixedPhoto(id){if(typeof id!=='string'||!PHOTO_IDS.includes(id))throw Error('synthetic_photo_id_required');return id;}
export function exact(o,keys){if(!o||typeof o!=='object'||Array.isArray(o)||Object.keys(o).length!==keys.length||keys.some(k=>!Object.hasOwn(o,k)))throw Error('request_shape_invalid');}
export function requestID(id){if(typeof id!=='string'||!/^REQ-[a-f0-9]{32}$/.test(id))throw Error('request_id_invalid');}
export function photoList(ids){if(!Array.isArray(ids)||ids.length<1||ids.length>5||new Set(ids).size!==ids.length)throw Error('photo_count_invalid');ids.forEach(fixedPhoto);}
export function regionOK(r){return Array.isArray(r)&&r.length===4&&r.every(Number.isFinite)&&r.every(v=>v>=0&&v<=1)&&r[2]>0&&r[3]>0&&r[0]+r[2]<=1.0000001&&r[1]+r[3]<=1.0000001;}
export function locked(value){if(value.identity!==null||value.valuation_allowed!==false||value.passport_issuance_allowed!==false||value.decision!=='BLOCKED')throw Error('authority_unlock_forbidden');return value;}
