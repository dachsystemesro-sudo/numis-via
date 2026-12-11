import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {spawnSync,execFileSync} from 'node:child_process';
import {buildNative,sha256} from '../scripts/collection-storage.mjs';
const source=fs.readFileSync(new URL('../native/CollectionStorage.cs',import.meta.url),'utf8');
test('only the authorized native diagnostic pin changes; the other 109 pins remain frozen',()=>{
 const p=JSON.parse(fs.readFileSync(new URL('../design-lab/runtime-pins.json',import.meta.url)));assert.equal(p.paths.length,110);assert.equal(p.approved_changes.length,1);
 const change=p.approved_changes[0];assert.equal(change.path,'native/CollectionStorage.cs');assert.equal(change.before_sha256,'cb33bce536f217638e70921ca66d09d72cf26549340e4e1457476f0efc53511b');assert.equal(change.after_sha256,sha256(Buffer.from(source.replace(/\r\n/g,'\n'))));
 assert.equal(p.paths.find(v=>v.path===change.path).sha256,change.after_sha256);assert.equal(sha256(Buffer.from(JSON.stringify(p.paths.filter(v=>v.path!==change.path)))),'f3438bcba4c68e8e15dfe2df59af231cd00d8f7401e5cdaf23efbcf6b6933177');
});
test('capture each CreateFileW error immediately before inspecting or disposing its handle',()=>{
 assert.match(source,/var h=CreateFileW\(p,0,3,ref empty,3,0x02200000,IntPtr.Zero\);\s*int openError=Marshal.GetLastWin32Error\(\);\s*if\(h.IsInvalid\)/);
 assert.match(source,/var handle=CreateFileW\(f,0x40000000,0,ref sa,1,0x80,IntPtr.Zero\);\s*int createError=Marshal.GetLastWin32Error\(\);\s*using\(handle\)/);
});
test('metadata open parameters and existing NTFS/reparse/hardlink protections stay exact',()=>{
 for(const fragment of ['CreateFileW(p,0,3,ref empty,3,0x02200000,IntPtr.Zero)','info.attr&(0x400u|0x1000u|0x40000u|0x400000u)','info.links==1','d.DriveType==DriveType.Fixed&&d.DriveFormat=="NTFS"','"synced_storage_forbidden"'])assert.ok(source.includes(fragment));
 assert.equal(/SetFileSecurity|SetAccessControl|SetNamedSecurityInfo/.test(source.replaceAll('// New objects only: no SetFileSecurity, SetAccessControl, deletion or ownership repair.','')),false);
});
test('new error JSON has only numerical anonymous position and Win32 code, with no path or OS message',()=>{
 const section=source.slice(source.indexOf('static string ErrorJson'),source.indexOf('[StructLayout'));
 assert.match(section,/win32_error=open.Win32Error/);assert.match(section,/path_segment_index=open.SegmentIndex/);assert.match(section,/path_segment_index_base=0/);
 assert.doesNotMatch(section,/Win32Exception|StackTrace|ToString\(|filename=|path=|GetLastWin32Error/);
});
const enabled=process.platform==='win32'&&process.env.NUMIS_NATIVE_DIAGNOSTICS==='1';
test('actual new Windows paths and isolated access-denied/other error simulations',{skip:!enabled,timeout:120000},()=>{
 const exe=buildNative(),manifest=JSON.parse(fs.readFileSync(exe+'.json'));
 assert.equal(manifest.source_sha256,sha256(Buffer.from(source)));assert.equal(manifest.executable_sha256,sha256(fs.readFileSync(exe)));
 const harnessSource=path.resolve('neutral-reader/test-support/NativeSourceDiagnostics.cs'),harness=path.resolve('.local-runtime','native-diagnostics-tests-'+randomUUID()+'.exe');
 const compiler=path.join(process.env.SystemRoot,'Microsoft.NET/Framework64/v4.0.30319/csc.exe');
 const built=spawnSync(compiler,['/nologo','/target:exe','/platform:x64','/optimize+','/r:System.Web.Extensions.dll','/out:'+harness,harnessSource],{encoding:'utf8',windowsHide:true,timeout:30000,maxBuffer:262144});
 assert.equal(built.status,0,'synthetic harness must compile: '+built.stdout);
 const result=spawnSync(harness,[exe],{encoding:'utf8',windowsHide:true,timeout:60000,maxBuffer:262144});
 assert.equal(result.status,0,'synthetic diagnostic harness: '+result.stdout);
 const data=JSON.parse(result.stdout.trim());assert.equal(data.actual_cases,4);assert.equal(data.simulated_cases,9);assert.equal(data.cases.length,13);assert.ok(data.cases.every(c=>c.passed));
 if(data.sharing_conflict_actually_reproduced)assert.equal(data.cases.find(c=>c.case==='sharing_conflict').win32_error,32);else assert.equal(data.cases.find(c=>c.case==='metadata_under_delete_holder').valid,true);
 assert.equal(data.cases.find(c=>c.case==='access_denied_simulated').win32_error,5);assert.equal(data.cases.find(c=>c.case==='simulated_32').win32_error,32);assert.equal(data.original_source_path_checked,false);assert.equal(data.existing_acl_changes,false);
 assert.doesNotMatch(JSON.stringify(data),/C:\\|Users|PRIVATE_PATH|contents|filename/);
 const root=path.resolve('.local-runtime','native-diagnostics-results-'+randomUUID());fs.mkdirSync(root);fs.writeFileSync(path.join(root,'synthetic-results.json'),JSON.stringify(data,null,2),{flag:'wx'});
 fs.writeFileSync('.local-runtime/native-diagnostics-results-pointer.json',JSON.stringify({root,commit:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),helper:exe,source_sha256:manifest.source_sha256,executable_sha256:manifest.executable_sha256,harness_source_sha256:sha256(fs.readFileSync(harnessSource)),harness_executable_sha256:sha256(fs.readFileSync(harness))}));
});
