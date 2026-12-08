import deny from './network-deny.cjs';
import stopWatchdog from './geometry-watchdog.cjs';
import {localizeDisk,LOCALIZER_LIMITS} from './coin-localizer.mjs';
try{
 let input='';for await(const chunk of process.stdin){input+=chunk;if(input.length>600000)throw Error('localization_input_limit');}
 const r=JSON.parse(input);
 if(Object.keys(r).some(k=>!['width','height','gray_base64'].includes(k))||typeof r.gray_base64!=='string'||r.gray_base64.length%4||!/^[A-Za-z0-9+/]*={0,2}$/.test(r.gray_base64))throw Error('localization_input_invalid');
 const result=localizeDisk(Buffer.from(r.gray_base64,'base64'),r.width,r.height);
 if(deny.attempts())throw Error('offline_network_forbidden');
 process.stdout.write(JSON.stringify({...result,outbound_transport_attempts:0,algorithm_limits:LOCALIZER_LIMITS}));
}catch(e){const reason=/^[a-z_]+$/.test(e.message)?e.message:'localization_failed';process.stdout.write(JSON.stringify({status:'uncertain',reason,circle:null,candidates:[],fatal:/integrity|offline_network/.test(reason),outbound_transport_attempts:deny.attempts()}));process.exitCode=1;}
finally{await stopWatchdog();}
