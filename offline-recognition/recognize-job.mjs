import deny from './network-deny.cjs';
import sharp from 'sharp';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {verifyAssets,verifyProviderFiles,sha256} from './asset-integrity.mjs';
import {thresholdImage,imageQuality,shapeCandidates} from './geometry.mjs';
import {makeTemplates,scanGlyphs,overlap} from './glyph-verifier.mjs';
import {parseTsv,summarize} from './observations.mjs';
import {rejectAnimatedPng} from './image-container.mjs';

sharp.cache(false);sharp.concurrency(1);
const require=createRequire(import.meta.url);
let worker;
try{
 let input='';for await(const chunk of process.stdin){input+=chunk;if(input.length>15*1024*1024)throw Error('image_byte_limit');}
 const request=JSON.parse(input);if(Object.keys(request).some(k=>k!=='image_base64')||typeof request.image_base64!=='string'||request.image_base64.length%4||!/^[A-Za-z0-9+/]*={0,2}$/.test(request.image_base64))throw Error('image_bytes_required');
 const original=Buffer.from(request.image_base64,'base64');if(!original.length||original.length>10*1024*1024)throw Error('image_byte_limit');
 rejectAnimatedPng(original);
 const files=verifyAssets(),provider=verifyProviderFiles();
 const options={limitInputPixels:25_000_000,failOn:'warning',animated:false};
 const meta=await sharp(original,options).metadata();if(!['jpeg','png','webp'].includes(meta.format)||(meta.pages??1)!==1||meta.width<24||meta.height<24)throw Error('image_format_or_dimensions');
 const working=await sharp(original,options).rotate().flatten({background:'white'}).resize({width:1600,height:1600,fit:'inside',withoutEnlargement:true}).png().toBuffer();
 const {data:gray,info}=await sharp(working).greyscale().raw().toBuffer({resolveWithObject:true});
 const width=info.width,height=info.height,quality=imageQuality(gray,width,height),binary=thresholdImage(gray,width,height);
 const templates=await makeTemplates(files['NotoSans-Regular.ttf']);
 const verifierWords=scanGlyphs(gray,width,height,templates,binary.polarity);
 const {createWorker,PSM}=require('tesseract.js');
 worker=await createWorker('eng',1,{langPath:fileURLToPath(new URL('../.local-runtime/offline-assets/',import.meta.url)),gzip:false,cacheMethod:'none',workerPath:fileURLToPath(new URL('./worker.cjs',import.meta.url))},{load_system_dawg:'0',load_freq_dawg:'0'});
 await worker.setParameters({tessedit_pageseg_mode:PSM.SPARSE_TEXT});
 const primary=await worker.recognize(working,{}, {text:true,tsv:true}),words=parseTsv(primary.data.tsv,width,height);
 await worker.setParameters({tessedit_pageseg_mode:PSM.AUTO});
 const opposing=await worker.recognize(working,{}, {text:true,tsv:true}),opponentWords=parseTsv(opposing.data.tsv,width,height);
 await worker.terminate();worker=null;
 let cropBytes=0;
 for(const [index,word] of words.entries()){
  const box={left:word.box.x,top:word.box.y,width:word.box.width,height:word.box.height};
  word.verifier=verifierWords.filter(v=>overlap(word.box,v.box)>=.7).sort((a,b)=>overlap(word.box,b.box)-overlap(word.box,a.box))[0]??{text:null,status:'uncertain',reason:'no_independent_region_match',glyphs:[]};
  if(!quality.usable)word.status='uncertain';
  // Bounded display derivatives; neither these nor repeated OCR are new evidence.
  if(index<24){const png=await sharp(working).extract(box).resize({width:480,height:160,fit:'inside',withoutEnlargement:true}).png().toBuffer();
  const included=png.length<=64*1024&&cropBytes+png.length<=1024*1024;word.crop={sha256:sha256(png),png_base64:included?png.toString('base64'):null};if(included)cropBytes+=png.length;}
 }
 const summary=summarize(words,opponentWords,quality);
 const missingPrimaryYears=verifierWords.filter(v=>v.text&&/^\d{4}$/.test(v.text)&&!words.some(w=>w.text===v.text&&overlap(w.box,v.box)>=.7));
 if(missingPrimaryYears.length){summary.conflicts.push({code:'independent_verifier_additional_year',values:missingPrimaryYears.map(v=>v.text)});summary.observations.year.value=null;summary.observations.year.status='uncertain';}
 const symbols=shapeCandidates(binary.bits,width,height);
 for(const symbol of symbols.slice(0,12)){
  const [x,y,w,h]=symbol.region,box={left:Math.round(x*width),top:Math.round(y*height),width:Math.round(w*width),height:Math.round(h*height)};
  const png=await sharp(working).extract(box).resize({width:160,height:160,fit:'inside',withoutEnlargement:true}).png().toBuffer();
  if(png.length<=64*1024&&cropBytes+png.length<=1024*1024){symbol.crop={sha256:sha256(png),png_base64:png.toString('base64')};cropBytes+=png.length;}
 }
 const result={schema_version:'coinprint-offline-observations/1',...summary,quality,
  input:{sha256:sha256(original),bytes:original.length,format:meta.format,width:meta.width,height:meta.height},
  working:{sha256:sha256(working),grayscale_sha256:sha256(gray),width,height,coordinate_space:'oriented_analysis_image_normalized_xywh',source_photo_count:1},
  primary:{provider:'tesseract.js',version:'7.0.0',model:'tessdata_fast/eng',words},
  verifier:{provider:'procedural-glyph-iou',learned_model:false,template_font:'Noto Sans',words:verifierWords,localization:'independent_connected_components',limitations:['printed_upright_ascii_only','unvalidated_for_embossed_curved_coin_text','one_font_not_independent_training_proof'],independence:'separate_algorithm_same_photograph_not_independent_evidence'},
  opponent:{provider:'tesseract.js',mode:'AUTO',independent:false,words:opponentWords},
  symbols,
  evidence_accounting:{algorithm_count:2,source_photo_count:1,independent_source_quorum_met:false,approved_independent_evidence:0,training_lineage_independence:'NOT_ESTABLISHED'},
  integrity:{...provider,model_sha256:sha256((await import('node:fs')).readFileSync(files['eng.traineddata'])),outbound_transport_attempts:deny.attempts(),inference_downloads_allowed:false}};
 if(result.integrity.outbound_transport_attempts)throw Error('offline_network_forbidden');
 process.stdout.write(JSON.stringify({ok:true,result}));
}catch(e){process.stdout.write(JSON.stringify({ok:false,error:/^[a-z_]+$/.test(e.message)?e.message:'offline_analysis_failed'}));process.exitCode=1;}
finally{if(worker)await worker.terminate();}
