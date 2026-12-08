import fs from 'node:fs';
import path from 'node:path';
import {randomUUID,createHash} from 'node:crypto';
import {makeSurfaceFixture} from '../offline-recognition/surface-fixtures.mjs';
import {analyzeSurface} from '../offline-recognition/surface-analysis.mjs';
import {ADAPTIVE_CASES,makeAdaptiveFixture} from '../offline-recognition/adaptive-fixtures.mjs';
const kind=process.argv[2]??'arc';
const adaptive=kind.startsWith('adaptive:')?kind.slice(9):null;
if(!(adaptive?ADAPTIVE_CASES.some(c=>c.id===adaptive):['arc','plain','relief-left','relief-right','relief-top','rotated','incomplete','competing','blank','edge'].includes(kind))||process.argv.length>3)throw Error('synthetic_fixture_required');
const image=adaptive?await makeAdaptiveFixture(adaptive):await makeSurfaceFixture(kind),options={view:kind==='arc'||adaptive?'obverse':kind==='edge'?'edge':'detail',purpose:kind==='arc'||kind==='edge'||adaptive?'inscription':'numerals'},r=await analyzeSurface(image,options);
const dir=path.resolve('.local-runtime','surface-demo-'+randomUUID());fs.mkdirSync(dir,{recursive:false});
fs.writeFileSync(path.join(dir,'source.png'),image,{flag:'wx'});
const esc=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
let pictures='';for(const d of r.derivatives){if(d.preview){fs.writeFileSync(path.join(dir,'variant-'+d.id+'.png'),Buffer.from(d.preview.png_base64,'base64'),{flag:'wx'});pictures+=`<section><h2>Odvodenie ${d.id}</h2><img src="variant-${d.id}.png" alt="Generované rozvinutie alebo detail"><p>OCR: ${esc(d.ocr.words.map(w=>w.text).join(' | '))}</p><p>Geometria: ${esc(d.geometry.status)}; ${esc(d.geometry.reason??'bez chyby')}</p></section>`;delete d.preview.png_base64;}}
fs.writeFileSync(path.join(dir,'result.json'),JSON.stringify(r,null,2)+'\n',{flag:'wx'});
const css='body{font:17px/1.5 system-ui;max-width:1100px;margin:32px auto;padding:24px;color:#213247;background:#f4f6f8}section{background:white;padding:20px;margin-top:20px;border:1px solid #ccd5de}img{max-width:100%;height:auto}pre{white-space:pre-wrap;overflow-wrap:anywhere}';
const csp="default-src 'none'; img-src file:; style-src 'sha256-"+createHash('sha256').update(css).digest('base64')+"'; connect-src 'none'; base-uri 'none'; form-action 'none'";
fs.writeFileSync(path.join(dir,'index.html'),`<!doctype html><html lang="sk"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${esc(csp)}"><title>NUMIS VIA — generovaná skúška povrchu</title><style>${css}</style></head><body><h1>CoinPrint — generovaná skúška ${esc(kind)}</h1><p>PARTIAL / BLOCKED. Identita, ocenenie aj pas sú blokované. Všetky obrázky vytvoril generátor; nie sú to dôkazy o reálnej minci. Štyri transformácie sú stále jeden zdroj.</p><section><h2>Generovaný vstup</h2><img src="source.png" alt="Programovo vytvorená scéna"></section>${pictures}<section><h2>Diagnostika a súradnice</h2><p>Polárne polohy sú sektory s parametrickou spätnou mapou; jednotlivý obdĺžnik ich nenahrádza.</p><pre>${esc(JSON.stringify(r,null,2))}</pre></section></body></html>`,{flag:'wx'});
console.log(JSON.stringify({kind,report:path.join(dir,'index.html'),transforms:r.derivatives.length,words:r.derivatives.map(d=>d.ocr.words.map(w=>w.text)),decision:r.decision,real_photographs_used:false}));
