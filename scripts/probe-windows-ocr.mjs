import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomUUID} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {sha256} from '../offline-recognition/asset-integrity.mjs';
// Diagnostic only. The demo never loads this optional provider or installs MSIX.
if(process.platform!=='win32'){console.log(JSON.stringify({available:false,reason:'windows_required'}));process.exit(0);}
const system=process.env.SystemRoot;if(!system||!path.win32.isAbsolute(system))throw Error('system_root_required');
const framework=path.join(system,'Microsoft.NET/Framework64/v4.0.30319'),metadata=path.join(system,'System32/WinMetadata');
const source=fileURLToPath(new URL('../native/OfflineWindowsOcr.cs',import.meta.url)),dir=fileURLToPath(new URL('../.local-runtime/',import.meta.url));fs.mkdirSync(dir,{recursive:true});
const exe=path.join(dir,'windows-ocr-'+randomUUID()+'.exe'),refs=['System.Web.Extensions.dll',path.join(framework,'System.Runtime.WindowsRuntime.dll')];
for(const name of ['System.Runtime','System.Threading.Tasks','System.ObjectModel']){const folder=path.join(system,'Microsoft.NET/assembly/GAC_MSIL',name),versions=fs.readdirSync(folder).sort();refs.push(path.join(folder,versions.at(-1),name+'.dll'));}
for(const name of ['Windows.Foundation','Windows.Globalization','Windows.Media','Windows.Graphics','Windows.Storage'])refs.push(path.join(metadata,name+'.winmd'));
const build=spawnSync(path.join(framework,'csc.exe'),['/nologo','/target:exe','/platform:x64','/optimize+',...refs.map(r=>'/r:'+r),'/out:'+exe,source],{windowsHide:true,encoding:'utf8',timeout:30000,maxBuffer:64000});
if(build.error||build.status!==0)throw Error('windows_ocr_probe_build_failed');
const hash=sha256(fs.readFileSync(exe)),run=spawnSync(exe,['--probe'],{windowsHide:true,encoding:'utf8',timeout:30000,maxBuffer:64000});
if(run.status!==0)throw Error('windows_ocr_probe_failed');
const result=JSON.parse(run.stdout);if(result.supported_package_identity!==false||result.available!==false)throw Error('probe_expected_unpackaged_diagnostic');
const denied=spawnSync(exe,['--recognize'],{windowsHide:true,encoding:'utf8',input:'',timeout:30000,maxBuffer:64000});
if(denied.status!==1||JSON.parse(denied.stdout).error!=='windows_ocr_package_identity_required')throw Error('windows_ocr_guard_failed');
const report={...result,unsupported_recognition_blocked:true,source_sha256:sha256(fs.readFileSync(source)),executable_sha256:hash,authenticode_signed:false};
fs.writeFileSync(exe+'.json',JSON.stringify(report,null,2)+'\n',{flag:'wx'});console.log(JSON.stringify(report));
