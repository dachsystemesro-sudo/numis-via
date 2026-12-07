import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {randomBytes,timingSafeEqual} from 'node:crypto';
import {spawn} from 'node:child_process';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {PhotoStation} from './photo-station.mjs';
import {samsungSource,folderSource,deviceCall} from './station-device.mjs';
import {registerDesktopRuntime} from './station-desktop.mjs';

const assets=new URL('../station-ui/',import.meta.url);
const safeError=e=>/^[a-z0-9_]+$/.test(e?.message)?e.message:'station_operation_failed';
export function authorized(req,origin,token){
 if(req.headers.host!==new URL(origin).host||req.headers.origin&&req.headers.origin!==origin)return false;
 if(req.headers['sec-fetch-site']&& !['same-origin','none'].includes(req.headers['sec-fetch-site']))return false;
 const supplied=req.headers['x-station-token'];if(typeof supplied!=='string')return false;
 const a=Buffer.from(supplied),b=Buffer.from(token);return a.length===b.length&&timingSafeEqual(a,b);
}
export function createStationServer(station,{token=randomBytes(32).toString('hex'),port=47831,devices={samsungSource,folderSource,deviceCall}}={}){
 const origin='http://127.0.0.1:'+port;let timer;
 const app={origin,token};
 const server=http.createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');
  res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' blob:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
  try{
   if(req.headers.host!==new URL(origin).host)throw Error('host_forbidden');const u=new URL(req.url,origin);
   if(req.method==='GET'&&['/','/app.js','/style.css'].includes(u.pathname)){
    const name={'/':'index.html','/app.js':'app.js','/style.css':'style.css'}[u.pathname];res.setHeader('Content-Type',{'index.html':'text/html; charset=utf-8','app.js':'text/javascript; charset=utf-8','style.css':'text/css'}[name]);res.end(fs.readFileSync(new URL(name,assets)));return;
   }
   if(!authorized(req,origin,token)){res.writeHead(403);res.end('forbidden');return;}
   if(req.method==='GET'&&u.pathname==='/api/desktop-info'&&app.desktop){res.setHeader('Content-Type','application/json');res.end(JSON.stringify(app.desktop.info()));return;}
   if(req.method==='POST'&&u.pathname==='/api/desktop-open'&&app.desktop){if(req.headers['content-type']!=='application/json')throw Error('request_type_invalid');res.setHeader('Content-Type','application/json');res.end(JSON.stringify({ok:true,result:await app.desktop.open()}));return;}
   if(req.method==='GET'&&u.pathname==='/api/state'){res.setHeader('Content-Type','application/json');res.end(JSON.stringify(station.view()));return;}
   if(req.method==='GET'&&['/api/collection','/api/coin','/api/pending'].includes(u.pathname)){
    const result=u.pathname==='/api/collection'?station.collectionView():u.pathname==='/api/coin'?station.coin(u.searchParams.get('coin_id')):station.pending();
    res.setHeader('Content-Type','application/json');res.end(JSON.stringify(result));return;
   }
   const coinImage=/^\/coin-preview\/(NVC-[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})\/(IMG-[a-f0-9]{64})$/.exec(u.pathname);
   if(req.method==='GET'&&coinImage){res.setHeader('Content-Type','image/jpeg');res.end(await station.coinPreview(coinImage[1],coinImage[2]));return;}
   if(req.method==='GET'&&/^\/preview\/[a-f0-9-]{36}$/.test(u.pathname)){res.setHeader('Content-Type','image/jpeg');res.end(station.preview(u.pathname.split('/')[2]));return;}
   if(req.method!=='POST'||req.headers['content-type']!=='application/json')throw Error('request_type_invalid');
   let size=0;const chunks=[];for await(const chunk of req){size+=chunk.length;if(size>16384)throw Error('request_limit');chunks.push(chunk);}const body=JSON.parse(Buffer.concat(chunks).toString()||'{}');let result;
   switch(u.pathname){
    case '/api/samsung':result=await station.connect(devices.samsungSource());break;
    case '/api/folder':{const chosen=devices.deviceCall('choose-source-folder');result=await station.connect(devices.folderSource(chosen.path));break;}
    case '/api/folder-list':if(station.source?.kind!=='folder')throw Error('folder_source_required');result=(await station.source.inventory()).map(p=>({id:p.id,name:p.name}));break;
    case '/api/folder-selected':result=await station.existingFolderPhotos(body.ids);break;
    case '/api/start':result=await station.start();break;
    case '/api/coin-start':if(typeof body.coin_id!=='string'||!body.coin_id)throw Error('coin_selection_required');result=await station.start({coin_id:body.coin_id,card_sha256:body.card_sha256,confirmed:body.confirmed});break;
    case '/api/coin-revise':result=await station.reviseCoin(body);break;
    case '/api/coinprint':result=await station.analyzeCoin(body.coin_id,body.card_sha256);break;
    case '/api/end':result=await station.end();break;
    case '/api/quarantine':if(body.confirmed!==true)throw Error('quarantine_confirmation_required');result=await station.quarantine();break;
    case '/api/commit':result=await station.commit(body.ids,body.confirmed);break;
    case '/api/backup-select':{const chosen=devices.deviceCall('choose-backup-parent');result=await station.suggestBackupTarget(path.join(chosen.path,'NUMIS-VIA-ZALOHA'));break;}
    case '/api/backup-inspect':result=station.inspectBackup();break;
    case '/api/backup-configure':result=await station.configureBackup(station.inspectBackup().parent,body.identity_sha256,body.confirmed);break;
    case '/api/backup-test':result=await station.testBackup();break;
    case '/api/backup-plan':result=station.backupApprovalPlan();break;
    case '/api/backup-approve':result=await station.approveBackup(body.confirmed,body.plan_sha256);break;
    case '/api/backup':result=await station.backup();break;
    default:throw Error('route_not_found');
   }
   res.setHeader('Content-Type','application/json');res.end(JSON.stringify({ok:true,result}));
  }catch(e){res.writeHead(400,{'Content-Type':'application/json'});res.end(JSON.stringify({ok:false,error:safeError(e),automatic_cleanup:false}));}
 });
 server.requestTimeout=60000;server.headersTimeout=10000;
 server.on('listening',()=>{timer=setInterval(()=>{if(!station.busy)station.poll().catch(()=>{});},3000);});
 server.on('close',()=>clearInterval(timer));app.server=server;return app;
}
export async function main(){
 if(process.platform!=='win32')throw Error('windows_required');const local=process.env.LOCALAPPDATA;if(!local)throw Error('localappdata_required');
 const root=path.join(local,'NUMIS-VIA-Station'),collection=path.join(local,'NUMIS-VIA-PrivateCollection');
 // Bind one fixed loopback port before touching persistent station state.
 // A second launcher cannot mutate the journal concurrently.
 let station;const proxy={view:()=>station.view(),get busy(){return station?.busy??true;},poll:()=>station.poll()};
 const app=createStationServer(proxy);await new Promise((resolve,reject)=>{app.server.once('error',reject);app.server.listen(47831,'127.0.0.1',resolve);});
 try{station=new PhotoStation(root,collection);for(const n of ['connect','start','end','quarantine','commit','backup','preview','existingFolderPhotos','suggestBackupTarget','inspectBackup','configureBackup','testBackup','backupApprovalPlan','approveBackup','collectionView','coin','coinPreview','reviseCoin','analyzeCoin','pending'])proxy[n]=(...args)=>station[n](...args);Object.defineProperty(proxy,'source',{get:()=>station.source});
  // Opening the desktop window must not wait on a removable-device driver.
  // Device detection remains available through the existing Samsung button.
  if(!process.env.NUMIS_VIA_DESKTOP_EXE)try{await station.connect(samsungSource());}catch(e){console.log('Zdroj zatial nepripojeny: '+safeError(e));}
  console.log('NUMIS VIA: iba lokalna stanica. Okno nechajte otvorene. Ukoncenie: Ctrl+C.');
  if(process.env.NUMIS_VIA_DESKTOP_EXE)registerDesktopRuntime(app);
  else {const browser=spawn(path.join(process.env.SystemRoot,'explorer.exe'),[app.origin+'/#'+app.token],{shell:false,windowsHide:false,stdio:'ignore'});browser.on('error',()=>console.log('Prehliadac sa neotvoril. Zatvorte stanicu a spustite ju znova.'));}
 }catch(e){app.server.close();throw e;}
}
if(process.argv[1]&&pathToFileURL(path.resolve(process.argv[1])).href===import.meta.url)main().catch(e=>{console.error(safeError(e));process.exitCode=1;});
