import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import manifest from '../offline-recognition/assets.json' with {type:'json'};
import {noLinks} from './collection-storage.mjs';
const root=fileURLToPath(new URL('../.local-runtime/offline-assets/',import.meta.url));
const sha256=b=>createHash('sha256').update(b).digest('hex');
// Explicit provisioning only. Recognition never imports or calls this file.
noLinks(root);fs.mkdirSync(root,{recursive:true});noLinks(root);
for(const a of manifest.assets){
 const file=path.join(root,a.name);if(a.bytes>manifest.maximum_model_bytes)throw Error('asset_size_not_approved');
 if(fs.existsSync(file)){const s=fs.lstatSync(file);if(!s.isFile()||s.isSymbolicLink()||s.nlink!==1||sha256(fs.readFileSync(file))!==a.sha256)throw Error('existing_asset_integrity_failed');continue;}
 const url=new URL(a.url);if(url.protocol!=='https:'||url.host!=='raw.githubusercontent.com'||url.username||url.password)throw Error('asset_source_invalid');
 const r=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(30000)});if(!r.ok||Number(r.headers.get('content-length'))>a.bytes)throw Error('asset_download_rejected');
 const chunks=[];let total=0;for await(const b of r.body){total+=b.length;if(total>a.bytes)throw Error('asset_download_limit');chunks.push(b);}const body=Buffer.concat(chunks);
 if(body.length!==a.bytes||sha256(body)!==a.sha256)throw Error('asset_download_integrity_failed');fs.writeFileSync(file,body,{flag:'wx',mode:0o600});
}
console.log(JSON.stringify({assets_ready:true,model_bytes:4113088,total_asset_bytes:manifest.assets.reduce((n,a)=>n+a.bytes,0),inference_downloads_allowed:false}));
