import deny from './network-deny.cjs';
import sharp from 'sharp';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {verifyAssets,verifyProviderFiles,sha256} from './asset-integrity.mjs';
import {rejectAnimatedPng} from './image-container.mjs';
import {makeContext,deriveCoinRegion} from './coin-region.mjs';
import {runLocalization} from './localization-runner.mjs';
import {runGeometry} from './geometry-runner.mjs';
import {parseTsv,boundedRaw} from './observations.mjs';
import {validateSurfaceOptions,makeDerivatives,mappedRegion} from './surface-transforms.mjs';
sharp.cache(false);sharp.concurrency(1);
let worker,stage='input';
try{
 const deadline=Date.now()+56000;let input='';for await(const b of process.stdin){input+=b;if(input.length>15*1024*1024)throw Error('image_byte_limit');}
 const req=JSON.parse(input);if(Object.keys(req).some(k=>!['image_base64','options'].includes(k))||typeof req.image_base64!=='string'||req.image_base64.length%4||!/^[A-Za-z0-9+/]*={0,2}$/.test(req.image_base64))throw Error('surface_input_invalid');
 const o=validateSurfaceOptions(req.options),bytes=Buffer.from(req.image_base64,'base64');if(!bytes.length||bytes.length>10*1024*1024)throw Error('image_byte_limit');rejectAnimatedPng(bytes);
 const opts={limitInputPixels:25_000_000,failOn:'warning',animated:false},meta=await sharp(bytes,opts).metadata();if(!['jpeg','png','webp'].includes(meta.format)||(meta.pages??1)!==1||meta.width<24||meta.height<24)throw Error('image_format_or_dimensions');
 const result={schema_version:'coinprint-surface-lab/1',input_sha256:sha256(bytes),view:{declared:o.view,verified:false},purpose:o.purpose,derivatives:[],conflicts:[],year:null,denomination:null,identity:null,valuation_allowed:false,passport_issuance_allowed:false,decision:'BLOCKED',processing_status:'PARTIAL',accuracy:'NOT_MEASURED',source_photo_count:1,independent_source_quorum_met:false,missing_evidence:['independent_photographs','independent_expert_review','validated_embossed_text_accuracy','complete_view_and_region_review']};
 let gray,w,h,mask=null,sourceRegion=[0,0,1,1],frameHash;
 if(o.view==='unknown'){result.reason='capture_view_required';}
 else if(['obverse','reverse'].includes(o.view)){
  stage='localization';const c=await makeContext(bytes),l=c.width>=24&&c.height>=24?await runLocalization(c.gray,c.width,c.height):{status:'uncertain',reason:'localization_resolution_too_small'};result.localization=l;
  if(l.status!=='localized')result.reason=l.reason;
  else if(o.purpose!=='inscription')result.reason='numeral_detail_region_required';
  else{const roi=await deriveCoinRegion(bytes,meta,c,l);gray=roi.gray;w=roi.working.width;h=roi.working.height;mask=roi.working.derivation.mask;sourceRegion=roi.working.source_region;frameHash=roi.working.sha256;result.face_derivation=roi.working;}
 }else{
  // Detail and edge are declared capture views. Neither requires a circle.
  const orientation=meta.orientation??1,ow=orientation>=5?meta.height:meta.width,oh=orientation>=5?meta.width:meta.height,r=o.region??[0,0,1,1],left=Math.floor(r[0]*ow),top=Math.floor(r[1]*oh),right=Math.ceil((r[0]+r[2])*ow),bottom=Math.ceil((r[1]+r[3])*oh);
  const png=await sharp(bytes,opts).rotate().flatten({background:'white'}).extract({left,top,width:right-left,height:bottom-top}).resize({width:1600,height:1600,fit:'inside',withoutEnlargement:true}).png().toBuffer(),d=await sharp(png).greyscale().raw().toBuffer({resolveWithObject:true});gray=d.data;w=d.info.width;h=d.info.height;sourceRegion=[left/ow,top/oh,(right-left)/ow,(bottom-top)/oh];frameHash=sha256(png);result.region_review='declared_crop_not_confirmed_year_location';
 }
 if(gray){
  stage='assets';verifyProviderFiles();verifyAssets();
  stage='derivatives';const derivatives=await makeDerivatives(gray,w,h,{original_sha256:result.input_sha256,frame_sha256:frameHash,source_region:sourceRegion,orientation:meta.orientation??1},mask);
  const require=createRequire(import.meta.url),{createWorker,PSM}=require('tesseract.js');worker=await createWorker('eng',1,{langPath:fileURLToPath(new URL('../.local-runtime/offline-assets/',import.meta.url)),gzip:false,cacheMethod:'none',workerPath:fileURLToPath(new URL('./worker.cjs',import.meta.url))},{load_system_dawg:'0',load_freq_dawg:'0'});
  let remainingWords=128,remainingGeometry=128,previewBytes=0;
  for(const [index,d] of derivatives.entries()){
   if(Date.now()>deadline)throw Error('surface_time_budget_exhausted');stage='tesseract_derivative';await worker.setParameters({tessedit_pageseg_mode:mask?PSM.SINGLE_LINE:PSM.SPARSE_TEXT});
   const raw=await worker.recognize(d.png,{}, {text:true,tsv:true}),parsed=parseTsv(raw.data.tsv,d.width,d.height);
   if(typeof raw.data.text!=='string'||Buffer.byteLength(raw.data.text)>2*1024*1024)throw Error('ocr_output_limit');
   const words=parsed.words.slice(0,remainingWords);remainingWords-=words.length;
   const covered=parsed.coverage_complete&&words.length===parsed.word_count;
   const item={id:index,binding:d.binding,ocr:{...parsed,status:covered?'complete':'partial',reason:covered?null:'surface_word_budget',words,retained_word_count:words.length,discarded_word_count:parsed.word_count-words.length,coverage_complete:covered,raw_tsv:boundedRaw(raw.data.tsv,16384),raw_text:boundedRaw(raw.data.text,4096)},geometry:null};
   const png=await sharp(d.png).resize({width:800,height:240,fit:'inside',withoutEnlargement:true}).png().toBuffer();if(png.length<=65536&&previewBytes+png.length<=262144){item.preview={sha256:sha256(png),png_base64:png.toString('base64')};previewBytes+=png.length;}
   result.derivatives.push(item);
  }
  await worker.terminate();worker=null;const geometryDeadline=Math.min(deadline,Date.now()+5000);
  // Each verifier receives only pixels. OCR strings, regions and suggested
  // years are never supplied to its process. Shared source still counts once.
  for(const [index,d] of derivatives.entries()){
   stage='geometry_derivative';const remaining=geometryDeadline-Date.now(),budget=Math.min(5000,Math.floor(remaining/(derivatives.length-index))),g=budget>0?await runGeometry(d.verification_gray,d.width,d.height,{budgetMs:budget}):{status:'incomplete',reason:'surface_time_budget_exhausted',words:[],symbols:[]};
   const words=g.words.slice(0,remainingGeometry).map(({text,region,status})=>({text,region,status}));remainingGeometry-=words.length;
   const item=result.derivatives[index],covered=g.status==='complete'&&words.length===g.words.length;item.geometry={status:covered?'complete':'incomplete',algorithm_status:g.status,reason:words.length<g.words.length?'surface_geometry_word_budget':g.reason,words,coverage_complete:covered,word_count:g.words.length,outbound_transport_attempts:g.outbound_transport_attempts??null};
   for(const v of [...item.ocr.words,...item.geometry.words])v.mapping=mappedRegion(v.region,item.binding);
   item.literal_four_digit_candidates=o.view==='edge'?[]:item.ocr.words.filter(v=>/^\d{4}$/.test(v.text)).map(v=>({literal:v.text,status:'unverified_ocr_literal',region:v.region,mapping:v.mapping}));
   const values=new Set([...item.ocr.words,...item.geometry.words].filter(v=>v.text&&/^\d{4}$/.test(v.text)).map(v=>v.text));if(values.size>1)result.conflicts.push({code:'competing_four_digit_literals',derivative:index,values:[...values]});
   for(const a of item.ocr.words)for(const b of item.geometry.words)if(b.text&&a.text.toUpperCase()!==b.text){const [x,y,w,h]=a.region,[xx,yy,ww,hh]=b.region,intersection=Math.max(0,Math.min(x+w,xx+ww)-Math.max(x,xx))*Math.max(0,Math.min(y+h,yy+hh)-Math.max(y,yy));if(intersection/(w*h+ww*hh-intersection)>=.7&&result.conflicts.length<128)result.conflicts.push({code:'surface_algorithm_text_disagreement',derivative:index,region:a.region,values:[a.text,b.text]});}
  }
  const years=new Set(result.derivatives.flatMap(d=>d.literal_four_digit_candidates.map(c=>c.literal)));if(years.size>1)result.conflicts.push({code:'orientation_or_polarity_disagreement',values:[...years]});
  result.reason='experimental_derivatives_require_review';result.missing_evidence.push(...(mask?['annular_band_and_seam_coverage']:['declared_detail_region_review']));result.evidence_accounting={transforms:derivatives.length,source_photo_count:1,independent_evidence:0,geometry_receives_ocr_hints:false};
 }
 if(deny.attempts())throw Error('offline_network_forbidden');result.outbound_transport_attempts=deny.attempts();process.stdout.write(JSON.stringify({ok:true,result}));
}catch(e){process.stdout.write(JSON.stringify({ok:false,error:/^[a-z_]+$/.test(e.message)?e.message:'surface_failed',stage}));process.exitCode=1;}
finally{if(worker)await worker.terminate();}
