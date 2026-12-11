import deny from '../offline-recognition/network-deny.cjs';
import stopWatchdog from '../offline-recognition/geometry-watchdog.cjs';
import {localizeDisk,LOCALIZER_LIMITS} from '../offline-recognition/coin-localizer.mjs';
import {inspectNoncircular} from './noncircular.mjs';
try{
 let input='';for await(const b of process.stdin){input+=b;if(Buffer.byteLength(input)>600000)throw Error('localization_input_limit');}
 const q=JSON.parse(input);if(Object.keys(q).sort().join()!=='gray_base64,height,width'||typeof q.gray_base64!=='string'||q.gray_base64.length%4||!/^[A-Za-z0-9+/]*={0,2}$/.test(q.gray_base64))throw Error('localization_input_invalid');
 const cpuStart=process.cpuUsage(),workerStart=performance.now();const gray=Buffer.from(q.gray_base64,'base64'),r=localizeDisk(gray,q.width,q.height),visual=inspectNoncircular(gray,q.width,q.height);
 if(deny.attempts())throw Error('offline_network_forbidden');
 process.stdout.write(JSON.stringify({...r,noncircular:visual,semantic_identity:null,confirmed_coin:false,preliminary_reading_enabled:false,unmeasured_candidates_block_reading:(r.stats?.unmeasured_peaks??0)>0||r.stats?.search_coverage_complete===false,outbound_transport_attempts:0,algorithm_limits:LOCALIZER_LIMITS,worker_resources:{cpu_microseconds:process.cpuUsage(cpuStart),elapsed_ms:performance.now()-workerStart,max_rss_kib:process.resourceUsage().maxRSS}}));
}catch(e){process.stdout.write(JSON.stringify({status:'uncertain',reason:/^[a-z_]+$/.test(e.message)?e.message:'localization_failed',circle:null,candidates:[],fatal:/integrity|network/.test(e.message),outbound_transport_attempts:deny.attempts()}));process.exitCode=1;}
finally{await stopWatchdog();}
