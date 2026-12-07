import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {spawn} from 'node:child_process';
import sharp from 'sharp';
import {createRoot,mkdirNew,writeNew} from './collection-storage.mjs';
import {initCollection,addPhotos,readCoin,reviseCoin} from './private-collection.mjs';
import {PhotoStation} from './photo-station.mjs';
import {createStationServer} from './photo-station-server.mjs';
import {folderSource} from './station-device.mjs';
import {CAPTURE_VIEWS} from './collection-capture.mjs';

// Every run is new and uses generated images only. No live collection,
// Samsung source, external disk, production icon or real backup is opened.
const root=createRoot(path.join(os.tmpdir(),'NUMIS-VIA-SYNTHETIC-'+randomUUID())),collection=path.join(root,'collection'),stationRoot=path.join(root,'station'),source=path.join(root,'source');
mkdirNew(root,'source');initCollection(collection);
async function image(i){const file=path.join(source,'SYNTHETIC-'+i+'.png');const svg='<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600"><rect width="600" height="600" fill="#edf2ef"/><circle cx="300" cy="300" r="220" fill="rgb('+(80+i*9)+',140,150)"/><text x="300" y="290" text-anchor="middle" font-size="36">SYNTHETIC '+i+'</text><text x="300" y="350" text-anchor="middle" font-size="24">NIE JE SKUTOČNÁ MINCA</text></svg>';writeNew(root,'source/'+path.basename(file),await sharp(Buffer.from(svg)).png().toBuffer());return file;}
const first=await addPhotos(collection,[await image(1)]);reviseCoin(collection,first.coin_id,{title:'SYNTHETICKÁ UKÁŽKA – neúplné zábery'});
const files=[];for(let i=2;i<=8;i++)files.push(await image(i));const second=await addPhotos(collection,files),card=readCoin(collection,second.coin_id).card;
reviseCoin(collection,second.coin_id,{title:'SYNTHETICKÁ UKÁŽKA – označené pohľady, identita blokovaná',photo_annotations:card.images.map((p,i)=>({id:p.id,roles:[CAPTURE_VIEWS[i].role],captured_at:'2020-01-01T12:00:00Z',readability:'readable'}))});
await image(9);const station=new PhotoStation(stationRoot,collection);await station.connect(folderSource(source));
const originalView=station.view.bind(station);station.view=()=>({...originalView(),synthetic_demo:true});
const disabled=()=>{throw Error('synthetic_demo_real_devices_and_backups_disabled');};
for(const name of ['suggestBackupTarget','configureBackup','testBackup','approveBackup','backup'])station[name]=disabled;
station.volume=disabled;
const app=createStationServer(station,{port:47841,devices:{samsungSource:disabled,folderSource:()=>folderSource(source),deviceCall:action=>{if(action!=='choose-source-folder')return disabled();return {path:source};}}});
await new Promise((resolve,reject)=>{app.server.once('error',reject);app.server.listen(47841,'127.0.0.1',resolve);});
const pointer=new URL('../.local-runtime/synthetic-demo.json',import.meta.url);
if(fs.existsSync(pointer)){const stat=fs.lstatSync(pointer);if(!stat.isFile()||stat.isSymbolicLink()||stat.nlink!==1)throw Error('demo_pointer_invalid');fs.renameSync(pointer,new URL('../.local-runtime/synthetic-demo-previous-'+randomUUID()+'.json',import.meta.url));}
fs.writeFileSync(pointer,JSON.stringify({root,origin:app.origin,token:app.token,pid:process.pid,synthetic_only:true},null,2),{flag:'wx'});
console.log('SYNTHETICKÁ UKÁŽKA: '+app.origin+'/#'+app.token+'\nŽiadne skutočné mince, H: ani Samsung. Ukončenie: Ctrl+C.');
if(!process.argv.includes('--no-browser')&&process.platform==='win32'){const browser=spawn(path.join(process.env.SystemRoot,'explorer.exe'),[app.origin+'/#'+app.token],{shell:false,windowsHide:true,stdio:'ignore'});browser.on('error',()=>console.log('Prehliadač nebol otvorený. Použite lokálny odkaz uvedený vyššie.'));}
