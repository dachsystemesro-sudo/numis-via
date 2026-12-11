import fs from 'node:fs';
import path from 'node:path';
import {runLifecycle} from '../../neutral-reader/blind-lifecycle.mjs';
import {fingerprint} from '../../neutral-reader/pixel-fingerprint.mjs';
const root=process.argv[2];
const store={write:(n,b)=>{const f=path.join(root,n);fs.mkdirSync(path.dirname(f),{recursive:true});fs.writeFileSync(f,b,{flag:'wx',flush:true});},read:n=>fs.readFileSync(path.join(root,n)),exists:n=>fs.existsSync(path.join(root,n)),eventNames:()=>fs.readdirSync(path.join(root,'events'))};
const approval=JSON.parse(fs.readFileSync(path.join(root,'test-approval.json')));
await runLifecycle({store,readSource:()=>fs.readFileSync(path.join(root,'synthetic.zip')),approval,fingerprint,infer:()=>new Promise(()=>{process.send?.('synthetic_inference_started');setInterval(()=>{},1000);})});
