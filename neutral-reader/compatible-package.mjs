import {sha256} from '../scripts/collection-storage.mjs';
import {unpack,validateSourceApproval,parseManifest,verifyPhotos,exactKeys,hashOK,NAMES,PIXELS} from './blind-package.mjs';
import {parseLegacy,uniqueJSON,LEGACY} from './legacy-manifest.mjs';
import {encodedWebPSize} from './webp-encoded-size.mjs';
const need=(v,c)=>{if(!v)throw Error(c);};
function verifyLegacyDeclarations(legacy,photos){
  // ALL byte evidence first; no dimension claim may steer a decoder or reader.
  for(let i=0;i<3;i++){const f=legacy.files[i],b=photos[i];need(sha256(b)===f.sha256&&(f.bytes===null||b.length===f.bytes),'legacy_photo_bytes_integrity');}
  for(let i=0;i<3;i++){const f=legacy.files[i];if(f.encoded_width!==undefined){const actual=encodedWebPSize(photos[i]);need(actual.width===f.encoded_width&&actual.height===f.encoded_height,'legacy_encoded_dimensions_mismatch');}}
}
export function sourceEnvelope(bytes,source) {
  validateSourceApproval(source);need(Buffer.isBuffer(bytes)&&bytes.length===source.bytes&&sha256(bytes)===source.sha256,'zip_integrity');
  const entries=unpack(bytes),raw=entries.get('manifest.json');
  need(raw.length===source.manifest_bytes&&sha256(raw)===source.manifest_sha256,'manifest_integrity');
  return {entries,raw,photos:NAMES.map(n=>entries.get(n))};
}
// No OCR import and no filesystem/writes/reservation. Decoder sees bytes only.
export async function inspectCompatibility(bytes,source,fingerprint) {
  const {raw,photos}=sourceEnvelope(bytes,source),header=uniqueJSON(raw);let manifest,source_schema;
  if(header?.schema==='numis-blind-input/1'){manifest=parseManifest(raw);await verifyPhotos(photos,manifest,fingerprint);source_schema=manifest.schema;}
  else {
    const legacy=parseLegacy(raw);source_schema=LEGACY;const files=[];
    // Validate ALL byte evidence before decoding even the first image.
    verifyLegacyDeclarations(legacy,photos);
    for(let i=0;i<3;i++){const p=await fingerprint(photos[i]);need(p.format==='webp'&&Number.isSafeInteger(p.width)&&Number.isSafeInteger(p.height)&&p.width>0&&p.height>0&&p.width*p.height<=25000000&&hashOK(p.pixel_sha256),'legacy_pixel_decode');files.push({file:NAMES[i],bytes:photos[i].length,sha256:sha256(photos[i]),pixel_sha256:p.pixel_sha256,width:p.width,height:p.height});}
    manifest={schema:'numis-blind-input/1',canonical_pixels:PIXELS,files};
  }
  return {source_schema,manifest,raw_manifest:raw,photos};
}
export function freezeReceipt({source,source_schema,manifest,engine_commit,checker_sha256}) {
  const receipt={schema:'numis-blind-compatibility/1',engine_commit,checker_sha256,source_zip:source,source_schema,canonical_pixels:PIXELS,files:manifest.files,source_unchanged_after:true,ocr_executed:false,reservation_created:false,identity:null,valuation_allowed:false,passport_issuance_allowed:false,decision:'BLOCKED'};
  return {receipt,sha256:sha256(Buffer.from(JSON.stringify(receipt)))};
}
export function validateReceipt(pin,source,{commit,checker_sha256}={}) {
  need(exactKeys(pin,['receipt','sha256'])&&hashOK(pin.sha256)&&sha256(Buffer.from(JSON.stringify(pin.receipt)))===pin.sha256,'compatibility_receipt_integrity');
  const r=pin.receipt;
  need(exactKeys(r,['schema','engine_commit','checker_sha256','source_zip','source_schema','canonical_pixels','files','source_unchanged_after','ocr_executed','reservation_created','identity','valuation_allowed','passport_issuance_allowed','decision'])&&r.schema==='numis-blind-compatibility/1'&&r.source_schema===LEGACY&&r.canonical_pixels===PIXELS&&JSON.stringify(r.source_zip)===JSON.stringify(source)&&/^[a-f0-9]{40}$/.test(r.engine_commit)&&hashOK(r.checker_sha256)&&r.source_unchanged_after===true&&r.ocr_executed===false&&r.reservation_created===false&&r.identity===null&&r.valuation_allowed===false&&r.passport_issuance_allowed===false&&r.decision==='BLOCKED','compatibility_receipt_binding');
  if(commit)need(r.engine_commit===commit,'compatibility_commit_mismatch');if(checker_sha256)need(r.checker_sha256===checker_sha256,'compatibility_checker_mismatch');
  // Reuse the strict modern shape validator for sidecar pixel evidence only.
  const manifest=parseManifest(Buffer.from(JSON.stringify({schema:'numis-blind-input/1',canonical_pixels:PIXELS,files:r.files})));
  return manifest;
}
export async function verifyCompatiblePackage(bytes,source,fingerprint,pin) {
  const {raw,photos}=sourceEnvelope(bytes,source),header=uniqueJSON(raw);
  if(header?.schema==='numis-blind-input/1'){need(pin===undefined,'unexpected_compatibility_receipt');const manifest=parseManifest(raw);await verifyPhotos(photos,manifest,fingerprint);return {manifest,photos,raw_manifest:raw};}
  // Legacy inference may compare pixels against frozen preflight evidence; it
  // must NEVER create or fill missing pixel pins during the diagnostic attempt.
  const manifest=validateReceipt(pin,source),legacy=parseLegacy(raw);
  for(let i=0;i<3;i++)need(legacy.files[i].sha256===manifest.files[i].sha256&&(legacy.files[i].bytes===null||legacy.files[i].bytes===manifest.files[i].bytes),'legacy_receipt_photo_binding');
  verifyLegacyDeclarations(legacy,photos);
  await verifyPhotos(photos,manifest,fingerprint);
  return {manifest,photos,raw_manifest:raw};
}
