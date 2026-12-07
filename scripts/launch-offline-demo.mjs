import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawn} from 'node:child_process';
import {readPrivate} from './collection-storage.mjs';
const root=fileURLToPath(new URL('../',import.meta.url)),pointer=path.join(root,'.local-runtime/offline-demo-pointer.json');
async function running(){
 if(!fs.existsSync(pointer))return null;
 const {root:privateRoot}=JSON.parse(fs.readFileSync(pointer));const s=JSON.parse(readPrivate(privateRoot,'session.json'));
 if(s.kind!=='coinprint-offline-synthetic-demo/1'||s.port!==47851||!/^[a-f0-9]{64}$/.test(s.token)||typeof s.instance!=='string')throw Error('demo_state_invalid');
 try{const response=await fetch('http://127.0.0.1:47851/api/health',{headers:{'X-Numis-Token':s.token},redirect:'error',signal:AbortSignal.timeout(1000)});const h=await response.json();if(!response.ok||h.kind!==s.kind||h.instance!==s.instance||h.pid!==s.pid||h.private_photos_supported!==false)throw Error('demo_server_mismatch');return s;}catch(e){if(e.message==='demo_server_mismatch')throw e;return null;}
}
async function main(){
 let state=await running();
 if(!state){const previousPointer=fs.existsSync(pointer)?fs.readFileSync(pointer,'utf8'):null;
  const child=spawn(process.execPath,[path.join(root,'scripts/offline-coinprint-demo.mjs')],{cwd:root,windowsHide:true,detached:true,stdio:'ignore'});child.unref();
  // The new listener can exist before its protected session/pointer is ready.
  // Never send the stale token to it or mistake this start-up window for reuse.
  for(let i=0;i<60&&!state;i++){await new Promise(r=>setTimeout(r,250));if(!fs.existsSync(pointer)||fs.readFileSync(pointer,'utf8')===previousPointer)continue;state=await running();}if(!state)throw Error('demo_failed_to_start_no_station_changed');}
 const url='http://127.0.0.1:47851/#'+state.token;
 if(process.platform==='win32'){const opener=spawn(path.join(process.env.SystemRoot,'System32/rundll32.exe'),['url.dll,FileProtocolHandler',url],{windowsHide:true,detached:true,stdio:'ignore'});opener.unref();}
 console.log('CoinPrint: syntetická lokálna ukážka otvorená. Stanica ani archív sa nemenili.');
}
main().catch(e=>{console.error(/^[a-z_]+$/.test(e.message)?e.message:'demo_launch_failed');process.exitCode=1;});
