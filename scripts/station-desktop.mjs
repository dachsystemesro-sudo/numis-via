import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import {spawn,spawnSync} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {REPO,sha256,noLinks,checkPrivate,createRoot,readPrivate,writeNew} from './collection-storage.mjs';

const origin='http://127.0.0.1:47831';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const need=(v,e)=>{if(!v)throw Error(e);};
export function desktopExecutable(){
 const exe=process.env.NUMIS_VIA_DESKTOP_EXE;need(exe&&path.isAbsolute(exe),'desktop_executable_required');noLinks(exe);noLinks(exe+'.json');const m=JSON.parse(fs.readFileSync(exe+'.json'));
 need(path.resolve(m.project_root)===path.resolve(REPO)&&sha256(fs.readFileSync(exe))===m.executable_sha256&&sha256(fs.readFileSync(path.join(REPO,'native/PhotoStationDesktop.cs')))===m.source_sha256,'desktop_launcher_integrity_failed');return exe;
}
export function nativeDesktop(action,...args){const r=spawnSync(desktopExecutable(),[action,...args.map(String)],{encoding:'utf8',windowsHide:true,timeout:10000,maxBuffer:64*1024});let value;try{value=JSON.parse(r.stdout);}catch{}need(!r.error&&r.status===0&&value?.valid===true,'desktop_window_operation_failed');return value;}
export function runtimeRoot(){const root=path.join(process.env.LOCALAPPDATA,'NUMIS-VIA-StationRuntime');if(!fs.existsSync(root)){try{createRoot(root);}catch(e){if(!fs.existsSync(root))throw e;}}checkPrivate(root,{root:true});return root;}
export function validDescriptor(r){return r?.schema_version==='station-desktop-runtime/1'&&r.origin===origin&&typeof r.project_root==='string'&&path.resolve(r.project_root)===path.resolve(REPO)&&typeof r.created_at==='string'&&Number.isFinite(Date.parse(r.created_at))&&Number.isSafeInteger(r.server_pid)&&r.server_pid>0&&/^[a-f0-9]{64}$/.test(r.token)&&/^[a-f0-9-]{36}$/.test(r.instance);}
async function request(r,route,body){const result=await fetch(r.origin+route,{method:body===undefined?'GET':'POST',headers:{'X-Station-Token':r.token,...(body===undefined?{}:{'Content-Type':'application/json'})},...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(route==='/api/desktop-open'?30000:2000)});need(result.ok,'runtime_not_ready');const data=await result.json();need(data.ok!==false,'runtime_not_ready');return data.result??data;}
async function activeRuntime(){const root=runtimeRoot(),names=fs.readdirSync(root).filter(n=>/^run-[a-f0-9-]{36}\.json$/.test(n));need(names.length<10000,'runtime_inventory_limit');const runs=[];for(const name of names){try{const r=JSON.parse(readPrivate(root,name,65536));if(validDescriptor(r))runs.push(r);}catch{}}
 for(const r of runs.sort((a,b)=>b.created_at.localeCompare(a.created_at))){try{const live=await request(r,'/api/desktop-info');if(live.instance===r.instance&&live.server_pid===r.server_pid)return r;}catch{}}
 return null;
}
function portOccupied(){return new Promise(resolve=>{const s=net.connect({host:'127.0.0.1',port:47831});s.setTimeout(800);s.once('connect',()=>{s.destroy();resolve(true);});s.once('error',()=>resolve(false));s.once('timeout',()=>{s.destroy();resolve(true);});});}
export function createWindowManager({probe,open,sleep=wait}){
 let current=null,pending=null;
 async function run(){const before=probe();if(current&&before.some(w=>w.hwnd===current.hwnd&&w.pid===current.pid&&w.started===current.started))return {...current,reused_window:true};const old=new Set(before.map(w=>w.hwnd));await open();
  for(let n=0;n<60;n++){const fresh=probe().filter(w=>!old.has(w.hwnd));need(fresh.length<=1,'multiple_station_windows_detected');if(fresh.length===1){current=fresh[0];return {...current,reused_window:false};}await sleep(250);}throw Error('station_browser_window_timeout');
 }
 return ()=>{if(!pending)pending=run().finally(()=>pending=null);return pending;};
}
export function registerDesktopRuntime(app){
 const exe=desktopExecutable(),root=runtimeRoot(),instance=randomUUID(),record={schema_version:'station-desktop-runtime/1',created_at:new Date().toISOString(),instance,origin,server_pid:process.pid,project_root:path.resolve(REPO),token:app.token};
 const browsers=[path.join(process.env.ProgramFiles??'C:/Program Files','Google/Chrome/Application/chrome.exe'),path.join(process.env['ProgramFiles(x86)']??'C:/Program Files (x86)','Google/Chrome/Application/chrome.exe'),path.join(process.env.LOCALAPPDATA,'Google/Chrome/Application/chrome.exe'),path.join(process.env['ProgramFiles(x86)']??'C:/Program Files (x86)','Microsoft/Edge/Application/msedge.exe')];const browser=browsers.find(p=>fs.existsSync(p));need(browser,'supported_browser_missing');
 const open=createWindowManager({probe:()=>nativeDesktop('--probe').windows,open:()=>new Promise((resolve,reject)=>{const p=spawn(browser,['--app='+origin+'/#'+app.token],{shell:false,windowsHide:false,detached:true,stdio:'ignore'});p.once('error',reject);p.once('spawn',()=>{p.unref();resolve();});})});
 app.desktop={info:()=>({instance,server_pid:process.pid}),open:async()=>({...await open(),instance,server_pid:process.pid})};writeNew(root,'run-'+instance+'.json',JSON.stringify(record));return app.desktop;
}
export async function launchDesktop(){
 desktopExecutable();let runtime=await activeRuntime();let started=false;
 if(!runtime){need(!await portOccupied(),'unrecognized_station_already_running');const p=spawn(process.execPath,[path.join(REPO,'scripts/photo-station-server.mjs')],{cwd:REPO,detached:true,windowsHide:true,stdio:'ignore',env:process.env});p.unref();started=true;
  for(let i=0;i<120&&!runtime;i++){await wait(250);runtime=await activeRuntime();}need(runtime,'station_start_timeout');
 }
 const window=await request(runtime,'/api/desktop-open',{});need(window.instance===runtime.instance&&window.server_pid===runtime.server_pid,'runtime_instance_changed');return {valid:true,...window,started_backend:started};
}
if(process.argv[1]&&pathToFileURL(path.resolve(process.argv[1])).href===import.meta.url){try{const result=await launchDesktop();if(!process.argv.includes('--handshake'))nativeDesktop('--activate',result.hwnd,result.pid,result.started);process.stdout.write(JSON.stringify(result)+'\n',()=>process.exit(0));}catch(e){process.stderr.write((/^[a-z0-9_]+$/.test(e.message)?e.message:'desktop_launch_failed')+'\n',()=>process.exit(1));}}
