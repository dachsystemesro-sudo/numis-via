import fs from 'node:fs';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {REPO,sha256,noLinks} from './collection-storage.mjs';
const config=JSON.parse(fs.readFileSync(path.join(REPO,'.local-runtime/desktop-current.json')));noLinks(config.executable);const manifest=JSON.parse(fs.readFileSync(config.executable+'.json'));if(sha256(fs.readFileSync(config.executable))!==manifest.executable_sha256||sha256(fs.readFileSync(path.join(REPO,'native/PhotoStationDesktop.cs')))!==manifest.source_sha256)throw Error('desktop_launcher_integrity_failed');
const child=spawn(config.executable,[],{cwd:REPO,windowsHide:true,detached:true,stdio:'ignore'});child.on('error',()=>{process.exitCode=1;});child.unref();
