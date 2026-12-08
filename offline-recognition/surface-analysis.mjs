import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {sha256} from './asset-integrity.mjs';
import {validateSurfaceOptions,mappedRegion,validRegion} from './surface-transforms.mjs';
import {fairShares,validateRadialSelection,annotateSeams} from './polar-planning.mjs';
import {validateRadialCoverage} from './radial-coverage.mjs';
import {validateGeometryCoverage} from './geometry-coverage.mjs';
import {fragmentSourceMap} from './fragment-source-map.mjs';
import {validateCoinBoundary} from './boundary-verification.mjs';
const hex=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
export function validateBoundaryBinding(r){
 const face=['obverse','reverse'].includes(r.view.declared)&&r.purpose==='inscription'&&r.localization?.status==='localized';
 if(face!==!!r.face_derivation||!face&&(r.boundary_verification||r.boundary_binding))throw Error('boundary_integrity_failed');
 if(!face)return;
 const f=r.face_derivation,b=r.boundary_verification;validateCoinBoundary(b);
 if(f.source_sha256!==r.input_sha256||![f.sha256,f.unmasked_grayscale_sha256].every(hex)||!validRegion(f.source_region)||!Number.isInteger(f.derivation.exif_orientation)||f.derivation.exif_orientation<1||f.derivation.exif_orientation>8)throw Error('boundary_integrity_failed');
 const binding={original_sha256:r.input_sha256,frame_sha256:f.sha256,unmasked_gray_sha256:f.unmasked_grayscale_sha256,boundary_sha256:b.sha256,source_region:[...f.source_region],exif_orientation:f.derivation.exif_orientation};binding.sha256=sha256(Buffer.from(JSON.stringify(binding)));
 if(b.input_gray_sha256!==f.unmasked_grayscale_sha256||b.raster.width!==f.width||b.raster.height!==f.height||JSON.stringify(b.mask)!==JSON.stringify({center:f.derivation.mask.center,radii:f.derivation.mask.radii})||JSON.stringify(binding)!==JSON.stringify(r.boundary_binding)||b.status!=='consistent'&&(r.derivatives.length||r.reason!=='coin_boundary_unverified')||r.derivatives.some(d=>d.binding.boundary_verification_sha256!==b.sha256||d.binding.boundary_binding_sha256!==binding.sha256))throw Error('boundary_integrity_failed');
}
export function validateSurfaceRaw(raw,limit){
 if(!raw||typeof raw.prefix!=='string'||!hex(raw.sha256)||!hex(raw.prefix_sha256)||!Number.isInteger(raw.bytes)||raw.bytes<0||raw.bytes>2*1024*1024||raw.prefix_bytes!==Buffer.byteLength(raw.prefix)||raw.prefix_bytes>limit||raw.prefix_bytes>raw.bytes||raw.complete!==(raw.bytes===raw.prefix_bytes)||sha256(Buffer.from(raw.prefix))!==raw.prefix_sha256||raw.complete&&raw.sha256!==raw.prefix_sha256)throw Error('surface_raw_integrity_failed');
}
export function analyzeSurface(bytes,options){
 if(!Buffer.isBuffer(bytes)||!bytes.length||bytes.length>10*1024*1024)return Promise.reject(Error('image_byte_limit'));
 try{validateSurfaceOptions(options);}catch(e){return Promise.reject(e);}
 return new Promise((resolve,reject)=>{
  const child=spawn(process.execPath,['--max-old-space-size=384',fileURLToPath(new URL('./surface-job.mjs',import.meta.url))],{windowsHide:true,stdio:['pipe','pipe','pipe']});
  let output='',out=0,err=0,stopped=null,done=false;
  const stop=reason=>{if(!stopped){stopped=reason;child.kill();}},timer=setTimeout(()=>stop('surface_timeout'),60000);
  const finish=(e,r)=>{if(done)return;done=true;clearTimeout(timer);if(e)reject(e);else resolve(r);};
  child.on('error',()=>finish(Error('surface_worker_start_failed')));child.stdin.on('error',()=>{});
  child.stdout.on('data',b=>{out+=b.length;if(out>3*1024*1024)stop('surface_output_limit');else output+=b;});child.stderr.on('data',b=>{err+=b.length;if(err>65536)stop('surface_stderr_limit');});
  child.on('close',code=>{if(stopped)return finish(Error(stopped));try{
   const v=JSON.parse(output);if(code!==0||!v.ok)throw Error(v.error??'surface_worker_failed');const r=v.result;
   if(r.input_sha256!==sha256(bytes)||r.identity!==null||r.valuation_allowed!==false||r.passport_issuance_allowed!==false||r.decision!=='BLOCKED'||r.processing_status!=='PARTIAL'||r.year!==null||r.accuracy!=='NOT_MEASURED'||r.derivatives.length>4)throw Error('surface_integrity_failed');
   let count=0,gcount=0,previewBytes=0;
   if(r.view.declared!==options.view||r.purpose!==options.purpose||r.outbound_transport_attempts!==0||options.view==='edge'&&r.localization)throw Error('surface_integrity_failed');
   validateBoundaryBinding(r);
   if(r.radial_band?.stroke_coverage){const c=r.radial_band.stroke_coverage,f=r.face_derivation;validateRadialCoverage(c);if(c.input_gray_sha256!==f?.unmasked_grayscale_sha256||c.raster.width!==f.width||c.raster.height!==f.height||JSON.stringify(c.mask)!==JSON.stringify({center:f.derivation.mask.center,radii:f.derivation.mask.radii})||c.status!=='complete'&&r.derivatives.length||JSON.stringify(r.radial_fragment_mapping)!==JSON.stringify(fragmentSourceMap(c,f,f.derivation.exif_orientation,r.input_sha256)))throw Error('radial_coverage_integrity_failed');}
   for(const d of r.derivatives)validateGeometryCoverage(d.geometry,d.binding);
   for(const d of r.derivatives){count+=d.ocr.words.length;gcount+=d.geometry.words.length;if(d.binding.original_sha256!==r.input_sha256||!['frame_sha256','parent_gray_sha256','normalized_gray_sha256','png_sha256','gray_sha256','verification_gray_sha256'].every(k=>hex(d.binding[k])))throw Error('surface_integrity_failed');validateSurfaceRaw(d.ocr.raw_tsv,16384);validateSurfaceRaw(d.ocr.raw_text,4096);for(const w of [...d.ocr.words,...d.geometry.words]){const mapped=mappedRegion(w.region,d.binding);if(JSON.stringify(mapped)!==JSON.stringify(w.mapping))throw Error('surface_integrity_failed');}if(d.preview){const b=Buffer.from(d.preview.png_base64,'base64');previewBytes+=b.length;if(b.length>65536||sha256(b)!==d.preview.sha256)throw Error('surface_integrity_failed');}}
   if(r.derivatives.length){const oq=fairShares(r.derivatives.map(d=>d.ocr.available_word_count)),gq=fairShares(r.derivatives.map(d=>d.geometry.word_count));if(JSON.stringify(oq)!==JSON.stringify(r.budget_allocation.ocr)||JSON.stringify(gq)!==JSON.stringify(r.budget_allocation.geometry)||r.derivatives.some((d,i)=>d.ocr.words.length!==oq[i]||d.geometry.words.length!==gq[i]))throw Error('surface_budget_integrity_failed');
    if(['obverse','reverse'].includes(options.view)){validateRadialSelection(r.radial_band);if(r.derivatives.some(d=>d.binding.radial_profile_sha256!==r.radial_band.profile_sha256||d.binding.radial_selection_sha256!==r.radial_band.selection_sha256||d.binding.radial_coverage_sha256!==r.radial_band.stroke_coverage.sha256||d.binding.parent_gray_sha256!==r.radial_band.input_gray_sha256))throw Error('radial_integrity_failed');}
    if(JSON.stringify(annotateSeams(structuredClone(r.derivatives)))!==JSON.stringify(r.seam_analysis))throw Error('seam_integrity_failed');}
   if(count>128||gcount>128||previewBytes>262144)throw Error('surface_integrity_failed');finish(null,r);
  }catch(e){finish(Error(/^[a-z_]+$/.test(e.message)?e.message:'surface_worker_failed'));}});
  child.stdin.end(JSON.stringify({image_base64:bytes.toString('base64'),options}));
 });
}
