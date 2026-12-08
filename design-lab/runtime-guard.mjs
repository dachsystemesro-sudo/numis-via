import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import pins from './runtime-pins.json' with {type:'json'};
import {hash} from './preliminary/contract.mjs';
export function verifyUnchangedRuntime(){
 const root=fileURLToPath(new URL('../',import.meta.url));
 const known=new Set(pins.paths.map(p=>p.path)),allowedNew=new Set(['scripts/observation-design-review.mjs']);
 function walk(rel){for(const e of fs.readdirSync(path.join(root,rel),{withFileTypes:true})){if(['node_modules','__pycache__','.cache'].includes(e.name))continue;const name=rel+'/'+e.name;if(e.isSymbolicLink())throw Error('runtime_link_unexpected');if(e.isDirectory())walk(name);else if(!known.has(name)&&!allowedNew.has(name))throw Error('runtime_added_before_approval');}}
 for(const p of ['api','native','offline-recognition','scripts'])walk(p);
 for(const p of pins.paths){if(path.isAbsolute(p.path)||p.path.includes('..'))throw Error('runtime_pin_path_invalid');const b=fs.readFileSync(path.join(root,p.path)),data=p.normalization==='utf8_lf'?Buffer.from(b.toString('utf8').replace(/\r\n/g,'\n')):b;if(hash(data)!==p.sha256)throw Error('runtime_changed_before_approval');}
 return {base_commit:pins.base_commit,files:pins.paths.length,all_sha256_match:true,new_ocr_route_implemented:false,reading_mode_activated:false};
}
