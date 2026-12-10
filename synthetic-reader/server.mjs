import http from 'node:http';import fs from 'node:fs';import path from 'node:path';import {randomBytes,timingSafeEqual,randomUUID} from 'node:crypto';import {fileURLToPath,pathToFileURL} from 'node:url';
import {newSandbox,CaseStore} from './store.mjs';import {SyntheticService} from './service.mjs';import {BLOCKED,LIMITS,PHOTO_IDS} from './policy.mjs';import {writeNew} from '../scripts/collection-storage.mjs';
import {verifyAssets,verifyProviderFiles} from '../offline-recognition/asset-integrity.mjs';
const web=fileURLToPath(new URL('./web/',import.meta.url));
export async function startSyntheticServer({port=0,store=newSandbox(),service=new SyntheticService(store),token=randomBytes(32).toString('hex')}={}){
 if(!/^[a-f0-9]{64}$/.test(token)||!Number.isInteger(port)||port<0||port>65535)throw Error('server_options_invalid');verifyAssets();verifyProviderFiles();
 const server=http.createServer({maxHeaderSize:8192},async(req,res)=>{
  res.setHeader('Connection','close');res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' blob:; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'");
  const respond=(status,value,type='application/json; charset=utf-8')=>{let b=Buffer.isBuffer(value)?value:Buffer.from(type.startsWith('application/json')?JSON.stringify(value):value);if(b.length>LIMITS.response_bytes){status=413;b=Buffer.from(JSON.stringify({error:'response_limit',...BLOCKED}));type='application/json';}res.writeHead(status,{'Content-Type':type});res.end(b);};
  const fail=(status,error)=>respond(status,{error,data_preserved:true,automatic_retry:false,...BLOCKED});
  try{
   const host='127.0.0.1:'+server.address().port,origin='http://'+host;
   if(req.headers.host!==host||req.headers.origin&&req.headers.origin!==origin)return fail(403,'same_origin_required');
   const routes={'/':'index.html','/app.js':'app.js','/style.css':'style.css'};
   if(req.method==='GET'&&Object.hasOwn(routes,req.url)){const f=routes[req.url];return respond(200,fs.readFileSync(path.join(web,f)),f.endsWith('.html')?'text/html; charset=utf-8':f.endsWith('.js')?'text/javascript; charset=utf-8':'text/css; charset=utf-8');}
   const supplied=Buffer.from(String(req.headers['x-numis-token']??'')),secret=Buffer.from(token);
   // Same-origin browser GET does not necessarily send Origin. It still needs
   // the secret header; unsafe methods always require the exact Origin too.
   if(req.method!=='GET'&&req.headers.origin!==origin||supplied.length!==secret.length||!timingSafeEqual(supplied,secret)||req.headers['sec-fetch-site']&&req.headers['sec-fetch-site']!=='same-origin'&&req.headers['sec-fetch-site']!=='none')return fail(403,'local_token_and_origin_required');
   if(req.method==='GET'&&req.url==='/local/v1/fixtures')return respond(200,{photo_ids:PHOTO_IDS,synthetic_only:true,...BLOCKED});
   if(req.method==='GET'&&req.url==='/local/v1/cases')return respond(200,{cases:store.ids().map(id=>({case_id:id,revision:store.load(id).revision})),...BLOCKED});
   if(req.method==='GET'&&req.url==='/local/v1/health')return respond(200,{kind:'isolated-synthetic-preliminary-reader/1',real_photo_supported:false,collection_connected:false,limits:LIMITS,...BLOCKED});
   const match=/^\/local\/v1\/cases\/(CASE-[a-f0-9-]{36})\/(preliminary-review|resume|preliminary-observations|supplement|raw\/[A-Z0-9-]+|image\/[A-Z0-9-]+)$/.exec(req.url??'');
   if(req.method==='GET'&&match){const [,id,action]=match;if(['preliminary-review','resume'].includes(action))return respond(200,service.review(id));if(action.startsWith('raw/')){const r=service.raw(id,action.slice(4));return r?respond(200,r):fail(404,'reading_not_found');}if(action.startsWith('image/')){const p=service.original(id,action.slice(6));return p?respond(200,p.bytes,p.bytes[0]===255?'image/jpeg':'image/png'):fail(404,'photo_not_found');}}
   if(req.method!=='POST'||!(req.url==='/local/v1/cases'||match&&['preliminary-observations','supplement'].includes(match[2])))return fail(404,'route_not_allowed');
   if(req.headers['content-type']!=='application/json')return fail(415,'json_required');
   if(req.headers['content-length']&&(!/^\d+$/.test(req.headers['content-length'])||Number(req.headers['content-length'])>LIMITS.request_bytes)){res.setHeader('Connection','close');fail(413,'request_limit');req.resume();return;}
   const chunks=[];let total=0;for await(const b of req){total+=b.length;if(total>LIMITS.request_bytes){res.setHeader('Connection','close');fail(413,'request_limit');req.resume();return;}chunks.push(b);}
   let q;try{q=JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{return fail(400,'json_invalid');}
   if(req.url==='/local/v1/cases')return respond(201,await service.create(q));
   return respond(200,await service.process(match[1],q,{supplement:match[2]==='supplement'}));
  }catch(e){if(res.headersSent){res.end();return;}const error=/^[a-z_]+$/.test(e.message)?e.message:e.code==='ENOENT'?'case_not_found':'case_or_request_invalid';return fail(/conflict|busy|single_initial|supplement_not|interrupted/.test(error)?409:error==='case_not_found'?404:/integrity|journal|unlock|binding/.test(error)?422:400,error);}
 });
 server.requestTimeout=15000;server.headersTimeout=10000;server.maxConnections=16;server.keepAliveTimeout=2000;server.on('upgrade',(_r,s)=>s.destroy());server.on('clientError',(_e,s)=>s.end('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n'));
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',resolve);});
 return {server,store,service,token,port:server.address().port};
}
async function main(){
 let store;if(process.argv.length===2)store=newSandbox();else if(process.argv.length===4&&process.argv[2]==='--resume'&&/^NUMIS-VIA-SyntheticReader-[a-f0-9-]{36}$/.test(process.argv[3])){const parent=process.platform==='win32'?process.env.LOCALAPPDATA:(await import('node:os')).tmpdir();store=new CaseStore(path.join(parent,process.argv[3]));}else throw Error('only_owned_synthetic_sandbox_resume_allowed');
 const d=await startSyntheticServer({store}),instance=randomUUID();writeNew(store.root,'session-'+instance+'.json',Buffer.from(JSON.stringify({kind:'synthetic-reader-session/1',port:d.port,token:d.token,pid:process.pid})));console.log(JSON.stringify({ready:true,synthetic_only:true,sandbox_id:path.basename(store.root),url:'http://127.0.0.1:'+d.port+'/#'+d.token,...BLOCKED}));
}
if(process.argv[1]&&pathToFileURL(path.resolve(process.argv[1])).href===import.meta.url)main().catch(e=>{console.error(/^[a-z_]+$/.test(e.message)?e.message:'synthetic_start_failed');process.exitCode=1;});
