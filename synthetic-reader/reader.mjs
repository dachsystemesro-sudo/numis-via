import {spawn} from 'node:child_process';import {fileURLToPath} from 'node:url';import sharp from 'sharp';
import {makePhoto,provenance} from './fixtures.mjs';import {fixedPhoto,LIMITS,sha256,digest,locked,regionOK} from './policy.mjs';
import {toolchain} from './toolchain.mjs';import {parseTsv} from '../offline-recognition/observations.mjs';import assets from '../offline-recognition/assets.json' with {type:'json'};
const job=fileURLToPath(new URL('./worker.mjs',import.meta.url));
export function boundedWorker(photo_id,{jobPath=job,timeoutMs=LIMITS.timeout_ms}={}){
 fixedPhoto(photo_id);if(!Number.isInteger(timeoutMs)||timeoutMs<1||timeoutMs>LIMITS.timeout_ms)throw Error('timeout_invalid');
 return new Promise((resolve,reject)=>{
 const child=spawn(process.execPath,['--max-old-space-size='+LIMITS.old_space_mb,jobPath],{windowsHide:true,stdio:['pipe','pipe','pipe']});let out=[],size=0,stderr=0,reason=null,done=false;
 const stop=r=>{if(reason||done)return;reason=r;child.kill();},timer=setTimeout(()=>stop('synthetic_worker_timeout'),timeoutMs);
 const finish=(e,v)=>{if(done)return;done=true;clearTimeout(timer);e?reject(e):resolve(v);};
 child.on('error',()=>finish(Error('synthetic_worker_start_failed')));child.stdin.on('error',()=>{});
 child.stdout.on('data',b=>{size+=b.length;if(size>LIMITS.output_bytes)stop('synthetic_output_limit');else out.push(b);});child.stderr.on('data',b=>{stderr+=b.length;if(stderr>LIMITS.stderr_bytes)stop('synthetic_stderr_limit');});
 child.on('close',code=>{if(reason)return finish(Error(reason));try{const v=JSON.parse(Buffer.concat(out).toString('utf8'));if(code!==0||v.ok!==true)throw Error(/^[a-z_]+$/.test(v.error)?v.error:'synthetic_worker_failed');finish(null,v.result);}catch(e){finish(Error(/^[a-z_]+$/.test(e.message)?e.message:'synthetic_protocol_invalid'));}});child.stdin.end(JSON.stringify({photo_id}));
 });
}
export async function validateReading(r,photo){
 if(!r||typeof r!=='object')throw Error('reading_result_invalid');
 locked(r);if(r.schema!=='synthetic-preliminary-reading/1'||r.photo_id!==photo.id||digest(r.source)!==digest(provenance(photo))||r.global_coverage!=='unknown'||r.network_attempts!==0||r.independent_evidence_quorum_met!==false||r.source_photo_count!==1||r.limits.safe_outer!==.97||digest(r.limits)!==digest(LIMITS)||!['PARTIAL','COMPLETE_DECLARED_PATCH'].includes(r.processing_status))throw Error('synthetic_result_invalid');
 if(!Array.isArray(r.passes)||r.passes.length>2||!Array.isArray(r.observations)||r.observations.length>128||!r.geometry||!Array.isArray(r.geometry.words)||r.geometry.words.length>128||r.geometry.outbound_transport_attempts>0)throw Error('reading_budget_or_network_invalid');
 if(digest(r.toolchain)!==digest(toolchain())||r.model_sha256!==assets.assets.find(a=>a.name==='eng.traineddata').sha256)throw Error('reading_toolchain_integrity');
 for(const p of r.passes){for(const raw of [p.raw_text,p.raw_tsv]){if(!raw||typeof raw.prefix!=='string'||raw.prefix_bytes!==Buffer.byteLength(raw.prefix)||raw.prefix_sha256!==sha256(Buffer.from(raw.prefix))||raw.complete&&(raw.bytes!==raw.prefix_bytes||raw.sha256!==raw.prefix_sha256))throw Error('reading_raw_integrity');}if(p.raw_tsv.complete&&digest(parseTsv(p.raw_tsv.prefix,r.crop.width,r.crop.height))!==digest((({method,independent_source,raw_text,...v})=>v)(p)))throw Error('reading_tsv_integrity');}
 const mapped=(r.passes[0]?.words??[]).map(w=>({...w,original_region:[(photo.region.left+w.box.x)/800,(photo.region.top+w.box.y)/800,w.box.width/800,w.box.height/800],status:'unverified_literal'}));if(digest(mapped)!==digest(r.observations)||r.passes.some((p,i)=>p.method!=='tesseract.js/7.0.0/'+['SPARSE_TEXT','AUTO'][i]||p.independent_source!==false)||r.geometry.status!=='complete'&&r.geometry.words.length)throw Error('reading_algorithm_binding_invalid');
 const words=[...r.observations,...r.geometry.words];for(const p of r.passes){if(!Array.isArray(p.words)||p.words.length>128||!['complete','partial'].includes(p.status))throw Error('reading_words_invalid');words.push(...p.words);}
 const {width:w,height:h}=r.crop??{},expected=await sharp(photo.bytes).extract(photo.region).png().toBuffer(),gray=await sharp(expected).greyscale().raw().toBuffer();
 if(w!==photo.region.width||h!==photo.region.height||digest(r.crop.region)!==digest(photo.region)||r.crop.original_sha256!==photo.original_sha256||r.crop.pixels_sha256!==photo.pixels_sha256||r.crop.sha256!==sha256(expected)||r.crop.gray_sha256!==sha256(gray)||r.crop.png_base64!==expected.toString('base64')||r.crop.outside_coverage!=='unknown'||r.crop.complete_coin_localization!==false)throw Error('reading_crop_integrity');
 for(const v of words){if(v.text!==null&&(typeof v.text!=='string'||v.text.length>80)||!regionOK(v.region)||!v.box||!['x','y','width','height'].every(k=>Number.isInteger(v.box[k]))||v.box.x<0||v.box.y<0||v.box.width<1||v.box.height<1||v.box.x+v.box.width>w||v.box.y+v.box.height>h)throw Error('reading_coordinates_invalid');if(v.original_region){const b=v.box,e=[(photo.region.left+b.x)/800,(photo.region.top+b.y)/800,b.width/800,b.height/800];if(digest(v.original_region)!==digest(e))throw Error('reading_source_mapping_invalid');}}
 if(r.processing_status==='COMPLETE_DECLARED_PATCH'&&(r.ocr_error||r.passes.length!==2||r.passes.some(p=>p.coverage_complete!==true)||r.geometry.status!=='complete'))throw Error('reading_completion_forged');
 return r;
}
export async function readSynthetic(photo_id){const photo=await makePhoto(fixedPhoto(photo_id));return validateReading(await boundedWorker(photo_id),photo);}
