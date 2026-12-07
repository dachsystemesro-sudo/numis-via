import deny from './network-deny.cjs';
import stopWatchdog from './geometry-watchdog.cjs';
import sharp from 'sharp';
import {verifyAssets,verifyProviderFiles} from './asset-integrity.mjs';
import {thresholdImage,inspectShapes,MAX_GEOMETRY_PIXELS} from './geometry.mjs';
import {makeTemplates,inspectGlyphs} from './glyph-verifier.mjs';

sharp.cache(false);sharp.concurrency(1);
try{
 let input='';for await(const chunk of process.stdin){input+=chunk;if(input.length>4*1024*1024)throw Error('geometry_input_limit');}
 const request=JSON.parse(input),{width,height,gray_base64}=request;
 if(Object.keys(request).some(k=>!['width','height','gray_base64'].includes(k))||!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||width>1600||height>1600||width*height>MAX_GEOMETRY_PIXELS||typeof gray_base64!=='string'||gray_base64.length%4||!/^[A-Za-z0-9+/]*={0,2}$/.test(gray_base64))throw Error('geometry_input_invalid');
 const gray=Buffer.from(gray_base64,'base64');if(gray.length!==width*height)throw Error('geometry_input_invalid');
 const files=verifyAssets();verifyProviderFiles();
 const binary=thresholdImage(gray,width,height),templates=await makeTemplates(files['NotoSans-Regular.ttf']);
 const glyphs=inspectGlyphs(gray,width,height,templates,binary.polarity),shapes=inspectShapes(binary.bits,width,height);
 const complete=glyphs.status==='complete'&&shapes.status==='complete';
 if(deny.attempts())throw Error('offline_network_forbidden');
 process.stdout.write(JSON.stringify({status:complete?'complete':'incomplete',reason:complete?null:glyphs.reason??shapes.reason,
  // Incomplete localization cannot corroborate a word or hide unseen conflicts.
  words:complete?glyphs.words:[],symbols:complete?shapes.symbols:[],
  stages:{glyphs:{status:glyphs.status,reason:glyphs.reason,segmentation:glyphs.segmentation},shapes:{status:shapes.status,reason:shapes.reason,segmentation:shapes.segmentation}},outbound_transport_attempts:deny.attempts()}));
}catch(e){const reason=/^[a-z_]+$/.test(e.message)?e.message:'geometry_algorithm_failed';
 process.stdout.write(JSON.stringify({status:'failed',reason,words:[],symbols:[],fatal:/integrity|assets_missing|offline_network_forbidden|storage_link/.test(reason),outbound_transport_attempts:deny.attempts()}));process.exitCode=1;
}finally{await stopWatchdog();}
