import deny from './network-deny.cjs';
import sharp from 'sharp';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {verifyAssets,verifyProviderFiles,sha256} from './asset-integrity.mjs';
import {imageQuality} from './geometry.mjs';
import {overlap} from './glyph-verifier.mjs';
import {runGeometry,GEOMETRY_BUDGET} from './geometry-runner.mjs';
import {runLocalization} from './localization-runner.mjs';
import {makeContext,deriveCoinRegion,sourceRegions} from './coin-region.mjs';
import {parseTsv,boundedRaw,summarize} from './observations.mjs';
import {rejectAnimatedPng} from './image-container.mjs';

sharp.cache(false);sharp.concurrency(1);
const require=createRequire(import.meta.url);
let worker,stage='input';
try{
 const geometryDeadline=Date.now()+56_000;
 let input='';for await(const chunk of process.stdin){input+=chunk;if(input.length>15*1024*1024)throw Error('image_byte_limit');}
 const request=JSON.parse(input);if(Object.keys(request).some(k=>k!=='image_base64')||typeof request.image_base64!=='string'||request.image_base64.length%4||!/^[A-Za-z0-9+/]*={0,2}$/.test(request.image_base64))throw Error('image_bytes_required');
 const original=Buffer.from(request.image_base64,'base64');if(!original.length||original.length>10*1024*1024)throw Error('image_byte_limit');
 rejectAnimatedPng(original);
 const files=verifyAssets(),provider=verifyProviderFiles();
 const options={limitInputPixels:25_000_000,failOn:'warning',animated:false};
 const meta=await sharp(original,options).metadata();if(!['jpeg','png','webp'].includes(meta.format)||(meta.pages??1)!==1||meta.width<24||meta.height<24)throw Error('image_format_or_dimensions');
 stage='localization';
 const context=await makeContext(original);
 const localization=context.width>=24&&context.height>=24?await runLocalization(context.gray,context.width,context.height):{status:'uncertain',reason:'localization_resolution_too_small',circle:null,candidates:[],outbound_transport_attempts:null};
 localization.context={sha256:context.sha256,grayscale_sha256:context.gray_sha256,detection_width:context.width,detection_height:context.height,coordinate_space:'oriented_context_detection_pixels'};
 const localized=localization.status==='localized',notRun=reason=>({status:'not_run',reason,coverage_complete:false,words:[]});
 let primary=notRun('unambiguous_coin_region_required'),opponent=notRun('unambiguous_coin_region_required'),geometry={status:'not_run',reason:'unambiguous_coin_region_required',words:[],symbols:[],outbound_transport_attempts:null},working=null,roi=null,quality={usable:false,reason:'unambiguous_coin_region_required',thresholds_are_unvalidated_for_coins:true};
 if(localized){
  stage='coin_region';roi=await deriveCoinRegion(original,meta,context,localization);working=roi.working;
  const width=working.width,height=working.height;quality=imageQuality(roi.gray,width,height);
  stage='tesseract_start';const {createWorker,PSM}=require('tesseract.js');
  worker=await createWorker('eng',1,{langPath:fileURLToPath(new URL('../.local-runtime/offline-assets/',import.meta.url)),gzip:false,cacheMethod:'none',workerPath:fileURLToPath(new URL('./worker.cjs',import.meta.url))},{load_system_dawg:'0',load_freq_dawg:'0'});
  async function read(mode,name){
   stage=name;await worker.setParameters({tessedit_pageseg_mode:mode});
   const raw=await worker.recognize(roi.png,{}, {text:true,tsv:true});
   if(typeof raw.data.text!=='string'||Buffer.byteLength(raw.data.text)>2*1024*1024)throw Error('ocr_output_limit');
   return {...parseTsv(raw.data.tsv,width,height),raw_text:boundedRaw(raw.data.text,16*1024),stage:name};
  }
  primary=await read(PSM.SPARSE_TEXT,'tesseract_sparse_text');
  // A bounded partial prefix never aborts the independent geometric process.
  opponent=await read(PSM.AUTO,'tesseract_auto');
  await worker.terminate();worker=null;
  stage='geometry';const remaining=Math.min(GEOMETRY_BUDGET.timeout_ms,geometryDeadline-Date.now());
  // Geometry receives only ROI pixels and dimensions, never OCR text or boxes.
  geometry=remaining>0?await runGeometry(roi.gray,width,height,{budgetMs:remaining}):{status:'incomplete',reason:'geometry_time_budget_exhausted',words:[],symbols:[],outbound_transport_attempts:null,resource_limits:GEOMETRY_BUDGET};
 }
 stage='result';
 const geometryComplete=geometry.status==='complete',ocrComplete=primary.coverage_complete===true&&opponent.coverage_complete===true,complete=localized&&ocrComplete&&geometryComplete;
 const words=primary.words,verifierWords=geometry.words,symbols=geometry.symbols;
 let cropBytes=0;
 for(const [index,word] of words.entries()){
  word.verifier=geometryComplete?verifierWords.filter(v=>overlap(word.box,v.box)>=.7).sort((a,b)=>overlap(word.box,b.box)-overlap(word.box,a.box))[0]??{text:null,status:'uncertain',reason:'no_independent_region_match',glyphs:[]}:{text:null,status:'unavailable',reason:geometry.reason,glyphs:[]};
  if(!quality.usable)word.status='uncertain';
  if(index<24){const b=word.box,png=await sharp(roi.png).extract({left:b.x,top:b.y,width:b.width,height:b.height}).resize({width:480,height:160,fit:'inside',withoutEnlargement:true}).png().toBuffer(),included=png.length<=64*1024&&cropBytes+png.length<=1024*1024;word.crop={sha256:sha256(png),png_base64:included?png.toString('base64'):null};if(included)cropBytes+=png.length;}
 }
 const summary=summarize(words,opponent.words,quality,{geometryComplete,ocrComplete,localizationComplete:localized});
 if(localized)summary.missing_evidence.unshift('unmasked_rim_and_localization_review');
 if(complete){
  const missingPrimaryYears=verifierWords.filter(v=>v.text&&/^\d{4}$/.test(v.text)&&!words.some(w=>w.text===v.text&&overlap(w.box,v.box)>=.7));
  if(missingPrimaryYears.length){summary.conflicts.push({code:'independent_verifier_additional_year',values:missingPrimaryYears.map(v=>v.text)});summary.observations.year.value=null;summary.observations.year.status='uncertain';}
 }
 for(const symbol of symbols.slice(0,12)){
  const [x,y,w,h]=symbol.region,left=Math.round(x*working.width),top=Math.round(y*working.height),width=Math.min(working.width-left,Math.max(1,Math.round(w*working.width))),height=Math.min(working.height-top,Math.max(1,Math.round(h*working.height)));
  const png=await sharp(roi.png).extract({left,top,width,height}).resize({width:160,height:160,fit:'inside',withoutEnlargement:true}).png().toBuffer();
  if(png.length<=64*1024&&cropBytes+png.length<=1024*1024){symbol.crop={sha256:sha256(png),png_base64:png.toString('base64')};cropBytes+=png.length;}
 }
 if(working){
  for(const item of [...words,...opponent.words,...verifierWords,...symbols,...summary.observations.text,...summary.observations.marks])Object.assign(item,sourceRegions(item.region,working,meta.orientation??1));
  const preview=await sharp(roi.png).resize({width:512,height:512,fit:'inside',withoutEnlargement:true}).png().toBuffer();
  if(preview.length<=256*1024&&cropBytes+preview.length<=1024*1024){working.preview={sha256:sha256(preview),png_base64:preview.toString('base64'),role:'display_derivative_same_source'};cropBytes+=preview.length;}
 }
 const {symbols:unused,...geometryInfo}=geometry;
 const result={schema_version:'coinprint-offline-observations/2',...summary,quality,processing_status:complete?'COMPLETE':'PARTIAL',
  processing_reasons:[...(!localized?[{stage:'localization',reason:localization.reason}]:[]),...([['tesseract_sparse_text',primary],['tesseract_auto',opponent],['geometry',geometry]].filter(([,v])=>v.reason).map(([stage,v])=>({stage,reason:v.reason})))],
  input:{sha256:sha256(original),bytes:original.length,format:meta.format,width:meta.width,height:meta.height,exif_orientation:meta.orientation??1},localization,working,
  primary:{provider:'tesseract.js',version:'7.0.0',model:'tessdata_fast/eng',...primary},
  verifier:{provider:'procedural-glyph-iou',learned_model:false,template_font:'Noto Sans',...geometryInfo,words:verifierWords,localization:'independent_connected_components_within_shared_disk_roi',limitations:['printed_upright_ascii_only','unvalidated_for_embossed_curved_coin_text','one_font_not_independent_training_proof','shared_roi_can_hide_context'],independence:'separate_algorithm_same_photograph_not_independent_evidence'},
  opponent:{provider:'tesseract.js',mode:'AUTO',independent:false,...opponent},symbols,
  evidence_accounting:{algorithm_count:(ocrComplete?1:0)+(geometryComplete?1:0),configured_algorithm_count:2,source_photo_count:1,independent_source_quorum_met:false,approved_independent_evidence:0,training_lineage_independence:'NOT_ESTABLISHED'},
  integrity:{...provider,model_sha256:sha256((await import('node:fs')).readFileSync(files['eng.traineddata'])),outbound_transport_attempts:deny.attempts(),geometry_outbound_transport_attempts:geometry.outbound_transport_attempts,localization_outbound_transport_attempts:localization.outbound_transport_attempts,inference_downloads_allowed:false,display_derivative_bytes:cropBytes}};
 if(result.integrity.outbound_transport_attempts)throw Error('offline_network_forbidden');
 process.stdout.write(JSON.stringify({ok:true,result}));
}catch(e){process.stdout.write(JSON.stringify({ok:false,error:/^[a-z_]+$/.test(e.message)?e.message:'offline_analysis_failed',stage}));process.exitCode=1;}
finally{if(worker)await worker.terminate();}
