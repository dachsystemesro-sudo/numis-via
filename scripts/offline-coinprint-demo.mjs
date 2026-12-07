import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {randomBytes,randomUUID,timingSafeEqual} from 'node:crypto';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {analyzePhoto} from '../offline-recognition/analyze.mjs';
import {FIXTURES,makeFixture} from '../offline-recognition/fixtures.mjs';
import {verifyAssets,verifyProviderFiles} from '../offline-recognition/asset-integrity.mjs';
import {createRoot,writeNew,noLinks} from './collection-storage.mjs';

const web=fileURLToPath(new URL('../offline-recognition/web/',import.meta.url));
export async function startDemo({port=47851,token=randomBytes(32).toString('hex'),instance=randomUUID()}={}){
 verifyAssets();verifyProviderFiles();
 const images=new Map();for(const f of FIXTURES)images.set(f.id,await makeFixture(f.id));
 let busy=false;
 const server=http.createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');
  res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' blob: data:; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'");
  const respond=(status,value,type='application/json')=>{res.writeHead(status,{'Content-Type':type});res.end(type==='application/json'?JSON.stringify(value):value);};
  try{
   const expected='127.0.0.1:'+server.address().port,origin='http://'+expected;
   if(req.headers.host!==expected||req.headers.origin&&req.headers.origin!==origin)return respond(403,{error:'same_origin_required'});
   const staticPaths={'/':'index.html','/app.js':'app.js','/style.css':'style.css'};
   if(req.method==='GET'&&Object.hasOwn(staticPaths,req.url)){const p=staticPaths[req.url],type=p.endsWith('.html')?'text/html; charset=utf-8':p.endsWith('.js')?'text/javascript; charset=utf-8':'text/css; charset=utf-8';return respond(200,fs.readFileSync(path.join(web,p)),type);}
   const supplied=Buffer.from(String(req.headers['x-numis-token']??'')),secret=Buffer.from(token);
   if(supplied.length!==secret.length||!timingSafeEqual(supplied,secret))return respond(403,{error:'local_token_required'});
   if(req.method==='GET'&&req.url==='/api/health')return respond(200,{kind:'coinprint-offline-synthetic-demo/1',instance,pid:process.pid,private_photos_supported:false,identity:null,valuation_allowed:false,passport_issuance_allowed:false});
   if(req.method==='GET'&&req.url==='/api/fixtures')return respond(200,FIXTURES.map(({id,label})=>({id,label})));
   if(req.method==='GET'&&req.url?.startsWith('/api/image/')){const id=req.url.slice(11);if(!images.has(id))return respond(404,{error:'fixture_not_allowed'});return respond(200,images.get(id),'image/png');}
   if(req.method==='POST'&&req.url==='/api/analyze'){
    if(req.headers.origin!==origin||req.headers['content-type']!=='application/json')return respond(403,{error:'same_origin_json_required'});
    let text='';for await(const chunk of req){text+=chunk;if(text.length>1024)return respond(413,{error:'request_limit'});}
    const body=JSON.parse(text);if(!body||Object.keys(body).length!==1||!Object.hasOwn(body,'fixture')||!images.has(body.fixture))return respond(400,{error:'fixture_not_allowed'});
    if(busy)return respond(409,{error:'analysis_in_progress'});busy=true;
    try{const result=await analyzePhoto(images.get(body.fixture));return respond(200,{...result,demo_fixture:body.fixture});}finally{busy=false;}
   }
   return respond(404,{error:'route_not_allowed'});
  }catch(e){if(!res.headersSent)respond(400,{error:/^[a-z_]+$/.test(e.message)?e.message:'demo_request_failed'});else res.end();}
 });
 server.requestTimeout=15000;server.headersTimeout=10000;
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',resolve);});
 return {server,token,instance,port:server.address().port};
}
async function main(){
 const demo=await startDemo(),root=createRoot(path.join(process.env.LOCALAPPDATA??process.env.TMPDIR??'/tmp','NUMIS-VIA-OfflineDemo-'+demo.instance));
 const state={kind:'coinprint-offline-synthetic-demo/1',instance:demo.instance,token:demo.token,port:demo.port,pid:process.pid};
 writeNew(root,'session.json',Buffer.from(JSON.stringify(state)+'\n'));
 const dir=fileURLToPath(new URL('../.local-runtime/',import.meta.url));fs.mkdirSync(dir,{recursive:true});
 const pointer=path.join(dir,'offline-demo-pointer.json'),temp=path.join(dir,'offline-demo-pointer-'+randomUUID()+'.json');noLinks(pointer);
 fs.writeFileSync(temp,JSON.stringify({root}),{flag:'wx',mode:0o600});fs.renameSync(temp,pointer);
 console.log(JSON.stringify({ready:true,port:demo.port,synthetic_only:true}));
}
if(process.argv[1]&&pathToFileURL(path.resolve(process.argv[1])).href===import.meta.url)main().catch(e=>{console.error(/^[a-z_]+$/.test(e.message)?e.message:'demo_start_failed');process.exit(1);});
