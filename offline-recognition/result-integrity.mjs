import {createHash} from 'node:crypto';
import {sourceRegions} from './coin-region.mjs';
const hash=b=>createHash('sha256').update(b).digest('hex');
const hex=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const regionOK=r=>Array.isArray(r)&&r.length===4&&r.every(Number.isFinite)&&r.every(v=>v>=0&&v<=1)&&r[2]>0&&r[3]>0&&r[0]+r[2]<=1.0000001&&r[1]+r[3]<=1.0000001;
function rawOK(r){if(!r||!hex(r.sha256)||!hex(r.prefix_sha256)||typeof r.prefix!=='string'||!Number.isInteger(r.bytes)||r.bytes<0||r.bytes>2*1024*1024||Buffer.byteLength(r.prefix)!==r.prefix_bytes||r.prefix_bytes>65536||r.prefix_bytes>r.bytes||hash(Buffer.from(r.prefix))!==r.prefix_sha256||r.complete!==(r.prefix_bytes===r.bytes)||r.complete&&r.sha256!==r.prefix_sha256)return false;return true;}
function ocrOK(s){
 if(!s||!Array.isArray(s.words)||s.words.length>128)return false;
 if(s.status==='not_run')return s.words.length===0&&s.coverage_complete===false;
 return ['complete','partial'].includes(s.status)&&s.coverage_complete===(s.status==='complete')&&s.word_limit===128&&Number.isInteger(s.word_count)&&s.retained_word_count===s.words.length&&s.discarded_word_count===s.word_count-s.words.length&&s.word_count>=s.words.length&&(s.status==='complete'?s.word_count<=128&&s.reason===null:s.word_count>128&&s.words.length===128&&s.reason==='ocr_word_limit')&&rawOK(s.raw_tsv)&&rawOK(s.raw_text);
}
export function validateAnalysisResult(r,inputSha){
 if(!r||r.identity!==null||r.valuation_allowed!==false||r.passport_issuance_allowed!==false||r.decision!=='BLOCKED'||r.accuracy?.status!=='NOT_MEASURED')throw Error('offline_fail_closed_violation');
 if(r.input?.sha256!==inputSha||!ocrOK(r.primary)||!ocrOK(r.opponent))throw Error('offline_result_integrity_failed');
 const localized=r.localization?.status==='localized',ocrComplete=r.primary.coverage_complete&&r.opponent.coverage_complete,geometryComplete=r.verifier?.status==='complete',complete=localized&&ocrComplete&&geometryComplete;
 if(r.processing_status!==(complete?'COMPLETE':'PARTIAL')||r.evidence_accounting?.algorithm_count!==(ocrComplete?1:0)+(geometryComplete?1:0)||!complete&&(r.observations.year.value!==null||r.observations.denomination.value!==null||r.observations.text.some(w=>w.corroborated)))throw Error('offline_partial_result_violation');
 if(!localized&&(r.working!==null||r.primary.status!=='not_run'||r.opponent.status!=='not_run'||r.verifier.status!=='not_run'||r.verifier.words.length||r.symbols.length))throw Error('offline_localization_gate_violation');
 if(localized&&(!r.working||r.working.source_sha256!==inputSha||!hex(r.working.sha256)||!hex(r.working.grayscale_sha256)||r.working.context_sha256!==r.localization.context.sha256||r.working.detection_grayscale_sha256!==r.localization.context.grayscale_sha256))throw Error('offline_derivation_integrity_failed');
 if(!Array.isArray(r.verifier.words)||r.verifier.words.length>128||!Array.isArray(r.symbols)||r.symbols.length>200||!['complete','incomplete','failed','not_run'].includes(r.verifier.status)||r.verifier.status!=='complete'&&(r.verifier.words.length||r.symbols.length))throw Error('offline_geometry_integrity_failed');
 if(localized){
  if(![r.working.width,r.working.height].every(v=>Number.isInteger(v)&&v>0&&v<=1600)||!regionOK(r.working.source_region)||!['complete','partial'].includes(r.primary.status)||!['complete','partial'].includes(r.opponent.status))throw Error('offline_derivation_integrity_failed');
  for(const item of [...r.primary.words,...r.opponent.words,...r.verifier.words,...r.symbols,...r.observations.text,...r.observations.marks]){
   if(!regionOK(item.region))throw Error('offline_coordinate_integrity_failed');
   const mapped=sourceRegions(item.region,r.working,r.input.exif_orientation);
   if(JSON.stringify(mapped.source_region)!==JSON.stringify(item.source_region)||JSON.stringify(mapped.encoded_region)!==JSON.stringify(item.encoded_region))throw Error('offline_coordinate_integrity_failed');
  }
  let bytes=0;
  for(const crop of [...r.primary.words,...r.symbols].map(w=>w.crop).filter(Boolean).concat(r.working.preview?[r.working.preview]:[]))if(crop.png_base64){const b=Buffer.from(crop.png_base64,'base64');if(!hex(crop.sha256)||hash(b)!==crop.sha256)throw Error('offline_crop_integrity_failed');bytes+=b.length;}
  if(bytes>1024*1024||bytes!==r.integrity.display_derivative_bytes)throw Error('offline_crop_integrity_failed');
 }
 return r;
}
