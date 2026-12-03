import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {REPO,createRoot,writeNew,native} from '../scripts/collection-storage.mjs';

function child(code){return new Promise((resolve,reject)=>{
 const p=spawn(process.execPath,['--input-type=module','-e',code],{cwd:REPO,windowsHide:true,stdio:['ignore','pipe','pipe']});let stdout='',stderr='';
 p.stdout.on('data',b=>stdout+=b);p.stderr.on('data',b=>stderr+=b);p.once('error',reject);p.once('close',status=>status===0?resolve(JSON.parse(stdout)):reject(Error('synthetic_child_failed: '+stderr.slice(0,200))));
});}
test('four concurrent processes compile, verify and use independent native helpers',{skip:process.platform!=='win32'},async()=>{
 const code=`import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
 import {buildNative,createRoot,writeNew,readPrivate,sha256} from './scripts/collection-storage.mjs';import {buildDevice,deviceCall} from './scripts/station-device.mjs';
 const a=buildNative(),b=buildDevice();if(a!==buildNative()||b!==buildDevice())throw Error('cache_not_reused');
 for(const exe of [a,b]){const m=JSON.parse(fs.readFileSync(exe+'.json'));if(m.executable_sha256!==sha256(fs.readFileSync(exe)))throw Error('integrity_mismatch');}
 const parent=fs.mkdtempSync(path.join(os.tmpdir(),'nv-build-')),root=path.join(parent,'private');createRoot(root);writeNew(root,'SYNTHETIC.txt','SYNTHETIC ONLY');
 if(readPrivate(root,'SYNTHETIC.txt').toString()!=='SYNTHETIC ONLY'||deviceCall('volume',{},root).valid!==true)throw Error('native_operation_failed');
 console.log(JSON.stringify({storage:path.basename(a),device:path.basename(b),valid:true}));`;
 const results=await Promise.all(Array.from({length:4},()=>child(code)));assert.equal(new Set(results.map(r=>r.storage)).size,4);assert.equal(new Set(results.map(r=>r.device)).size,4);assert.ok(results.every(r=>r.valid));
});
test('process-scoped caches still reject modified executables and manifests',{skip:process.platform!=='win32'},async()=>{
 const result=await child(`import fs from 'node:fs';import {buildNative} from './scripts/collection-storage.mjs';import {buildDevice} from './scripts/station-device.mjs';
 const a=buildNative(),b=buildDevice();fs.appendFileSync(a,'SYNTHETIC TAMPER');const m=JSON.parse(fs.readFileSync(b+'.json'));m.executable_sha256='0'.repeat(64);fs.writeFileSync(b+'.json',JSON.stringify(m));
 let storage=false,device=false;try{buildNative();}catch(e){storage=e.message==='native_integrity_failed';}try{buildDevice();}catch(e){device=e.message==='device_helper_integrity';}console.log(JSON.stringify({storage,device}));`);
 assert.deepEqual(result,{storage:true,device:true});
});
test('native provider rejects real hardlinks and directory junctions without changing permissions',{skip:process.platform!=='win32'},()=>{
 const parent=fs.mkdtempSync(path.join(os.tmpdir(),'nv-links-')),root=path.join(parent,'private');createRoot(root);writeNew(root,'SYNTHETIC.txt','SYNTHETIC ONLY');
 const file=path.join(root,'SYNTHETIC.txt');fs.linkSync(file,path.join(parent,'SYNTHETIC-hardlink.txt'));
 assert.throws(()=>native('check-source',file),/hardlink_forbidden/);
 const junction=path.join(parent,'SYNTHETIC-junction');fs.symlinkSync(root,junction,'junction');
 assert.throws(()=>native('check',junction),/reparse_or_offline_forbidden/);
 assert.equal(fs.readFileSync(file,'utf8'),'SYNTHETIC ONLY');
});
