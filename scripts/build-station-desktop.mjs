import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import sharp from 'sharp';
import {REPO,noLinks,sha256} from './collection-storage.mjs';

if(process.platform!=='win32')throw Error('windows_required');
const dir=path.join(REPO,'.local-runtime');noLinks(dir);fs.mkdirSync(dir,{recursive:true});noLinks(dir);
const source=path.join(REPO,'native/PhotoStationDesktop.cs'),hash=sha256(fs.readFileSync(source));const exe=path.join(dir,'desktop-'+hash.slice(0,16)+'-'+randomUUID()+'.exe');
const icon=exe+'.ico',sizes=[16,32,48,64,256],pngs=[];for(const size of sizes)pngs.push(await sharp(path.join(REPO,'assets/numis-via-station.svg')).resize(size,size).png().toBuffer());
const header=Buffer.alloc(6+16*sizes.length);header.writeUInt16LE(1,2);header.writeUInt16LE(sizes.length,4);let offset=header.length;for(let i=0;i<sizes.length;i++){const pos=6+16*i;header[pos]=sizes[i]===256?0:sizes[i];header[pos+1]=header[pos];header.writeUInt16LE(1,pos+4);header.writeUInt16LE(32,pos+6);header.writeUInt32LE(pngs[i].length,pos+8);header.writeUInt32LE(offset,pos+12);offset+=pngs[i].length;}fs.writeFileSync(icon,Buffer.concat([header,...pngs]),{flag:'wx'});
const compiler=path.join(process.env.SystemRoot,'Microsoft.NET/Framework64/v4.0.30319/csc.exe');
const r=spawnSync(compiler,['/nologo','/target:winexe','/platform:x64','/optimize+','/codepage:65001','/r:System.Web.Extensions.dll','/r:System.Windows.Forms.dll','/win32icon:'+icon,'/out:'+exe,source],{encoding:'utf8',windowsHide:true,timeout:30000});if(r.error||r.status!==0)throw Error('desktop_build_failed');
const manifest={project_root:path.resolve(REPO),node_executable:process.execPath,source_sha256:hash,executable_sha256:sha256(fs.readFileSync(exe)),authenticode_signed:false};fs.writeFileSync(exe+'.json',JSON.stringify(manifest,null,2),{flag:'wx'});
const config={executable:exe,icon,source_sha256:hash};const configFile=path.join(dir,'desktop-current.json');
if(fs.existsSync(configFile)){noLinks(configFile);const old=fs.readFileSync(configFile),previous=JSON.parse(old);if(path.dirname(previous.executable)!==dir)throw Error('desktop_config_not_owned');fs.writeFileSync(path.join(dir,'desktop-previous-'+randomUUID()+'.json'),old,{flag:'wx'});const next=path.join(dir,'desktop-next-'+randomUUID()+'.json');fs.writeFileSync(next,JSON.stringify(config,null,2),{flag:'wx'});fs.renameSync(next,configFile);}else fs.writeFileSync(configFile,JSON.stringify(config,null,2),{flag:'wx'});console.log(JSON.stringify(config));
