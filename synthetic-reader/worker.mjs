import deny from '../offline-recognition/network-deny.cjs';
import sharp from 'sharp';import {createRequire} from 'node:module';import {fileURLToPath} from 'node:url';
import {verifyAssets,verifyProviderFiles} from '../offline-recognition/asset-integrity.mjs';
import {parseTsv,boundedRaw} from '../offline-recognition/observations.mjs';
import {runGeometry,GEOMETRY_BUDGET} from '../offline-recognition/geometry-runner.mjs';
import {makePhoto,provenance} from './fixtures.mjs';import {exact,fixedPhoto,sha256,LIMITS,BLOCKED} from './policy.mjs';
import {toolchain} from './toolchain.mjs';
sharp.cache(false);sharp.concurrency(1);const require=createRequire(new URL('../offline-recognition/package.json',import.meta.url));let worker,stage='input';
try{
 let input='';for await(const b of process.stdin){input+=b;if(Buffer.byteLength(input)>LIMITS.request_bytes)throw Error('request_limit');}
 const q=JSON.parse(input);exact(q,['photo_id']);fixedPhoto(q.photo_id);const files=verifyAssets(),provider=verifyProviderFiles();
 stage='synthetic_generation';const photo=await makePhoto(q.photo_id);if(photo.bytes.length>LIMITS.image_bytes||photo.width*photo.height>LIMITS.decoded_pixels)throw Error('image_limit');
 const png=await sharp(photo.bytes,{limitInputPixels:LIMITS.decoded_pixels,failOn:'warning'}).extract(photo.region).png().toBuffer(),{data:gray,info}=await sharp(png).greyscale().raw().toBuffer({resolveWithObject:true}),width=info.width,height=info.height;
 let geometryPromise=runGeometry(gray,width,height),geometry;
 // Independent process starts before OCR, with only pixels and raster size.
 // Failure of either algorithm cannot silently prevent/pollute the other.
 geometryPromise=geometryPromise.then(v=>({value:v}),e=>({error:/^[a-z_]+$/.test(e.message)?e.message:'geometry_failed'}));
 const passes=[];let ocr_error=null;
 try{
  stage='tesseract_start';const {createWorker,PSM}=require('tesseract.js');worker=await createWorker('eng',1,{langPath:fileURLToPath(new URL('../.local-runtime/offline-assets/',import.meta.url)),gzip:false,cacheMethod:'none',workerPath:fileURLToPath(new URL('../offline-recognition/worker.cjs',import.meta.url))},{load_system_dawg:'0',load_freq_dawg:'0'});
  for(const [name,mode]of [['SPARSE_TEXT',PSM.SPARSE_TEXT],['AUTO',PSM.AUTO]]){stage='tesseract_read';await worker.setParameters({tessedit_pageseg_mode:mode});const raw=await worker.recognize(png,{}, {text:true,tsv:true});if(typeof raw.data.text!=='string'||Buffer.byteLength(raw.data.text)>2097152)throw Error('ocr_output_limit');passes.push({method:'tesseract.js/7.0.0/'+name,independent_source:false,...parseTsv(raw.data.tsv,width,height),raw_text:boundedRaw(raw.data.text,16384)});}
 }catch(e){ocr_error=/^[a-z_]+$/.test(e.message)?e.message:'ocr_failed';}finally{if(worker){await worker.terminate();worker=null;}}
 const g=await geometryPromise;if(g.error&&/integrity|assets|network|storage_link/.test(g.error))throw Error(g.error);geometry=g.value??{status:'failed',reason:g.error,words:[],symbols:[],outbound_transport_attempts:null};
 const crop={schema:'synthetic-declared-patch/1',original_sha256:photo.original_sha256,pixels_sha256:photo.pixels_sha256,region:photo.region,coordinate_space:'oriented_original_pixel_xywh',sha256:sha256(png),gray_sha256:sha256(gray),width,height,png_base64:png.toString('base64'),outside_coverage:'unknown',complete_coin_localization:false};
 const map=w=>({...w,original_region:[(photo.region.left+w.box.x)/800,(photo.region.top+w.box.y)/800,w.box.width/800,w.box.height/800],status:'unverified_literal'});
 const observations=(passes[0]?.words??[]).map(map),geometryWords=geometry.words.map(map);
 const result={schema:'synthetic-preliminary-reading/1',photo_id:q.photo_id,source:provenance(photo),crop,passes,ocr_error,geometry:{...geometry,words:geometryWords},observations,processing_status:!ocr_error&&passes.length===2&&passes.every(p=>p.coverage_complete)&&geometry.status==='complete'?'COMPLETE_DECLARED_PATCH':'PARTIAL',global_coverage:'unknown',source_photo_count:1,independent_evidence_quorum_met:false,model_sha256:sha256((await import('node:fs')).readFileSync(files['eng.traineddata'])),provider,toolchain:toolchain(),geometry_budget:GEOMETRY_BUDGET,limits:LIMITS,network_attempts:deny.attempts(),geometry_started_before_ocr:true,...BLOCKED};
 if(deny.attempts()||geometry.outbound_transport_attempts>0)throw Error('offline_network_forbidden');process.stdout.write(JSON.stringify({ok:true,result}));
}catch(e){process.stdout.write(JSON.stringify({ok:false,stage,error:/^[a-z_]+$/.test(e.message)?e.message:'synthetic_read_failed'}));process.exitCode=1;}finally{if(worker)await worker.terminate();}
