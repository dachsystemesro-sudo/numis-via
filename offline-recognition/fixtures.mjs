import sharp from 'sharp';
import {verifyAssets} from './asset-integrity.mjs';
import {loadFont,renderText} from './font-render.mjs';
import {deflateSync} from 'node:zlib';
import {COIN_SCENES,makeCoinScene,onSyntheticDisk} from './coin-scenes.mjs';
export const FIXTURES=[
 {id:'clear',label:'Čitateľný syntetický text',text:'SLOVENSKO\n2020\n1 CENT\nMK'},
 {id:'conflicting-years',label:'Dva rozporné letopočty',text:'SLOVENSKO\n2019 2020\n1 CENT'},
 {id:'misleading',label:'Zavádzajúci názov krajiny a COPY',text:'SLOVENIJA\n2020\n1 CENT\nCOPY'},
 {id:'blurred',label:'Nečitateľný rozmazaný vstup',text:'SLOVENSKO\n2020\n1 CENT'},
 {id:'blank',label:'Prázdny obrázok',text:''},
 {id:'partial',label:'Neúplný letopočet',text:'SLOVENSKO\n202?\n1 CENT'},
 ...COIN_SCENES.map(id=>({id,label:'Generovaná kruhová scéna: '+id}))
];
export async function makeFixture(id){
 if(COIN_SCENES.includes(id))return makeCoinScene(id);
 const fixture=FIXTURES.find(f=>f.id===id);if(!fixture)throw Error('fixture_not_allowed');
 if(id==='blank')return sharp({create:{width:640,height:480,channels:3,background:'white'}}).png().toBuffer();
 const png=await renderText(fixture.text,loadFont(verifyAssets()['NotoSans-Regular.ttf']),{padding:40});
 return onSyntheticDisk(id==='blurred'?await sharp(png).blur(18).png().toBuffer():png);
}
// Small, valid two-frame APNG. A static decoder sees only its black first frame.
export function makeAnimatedPng(){
 const crc32=bytes=>{let crc=0xffffffff;for(const byte of bytes){crc^=byte;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}return (crc^0xffffffff)>>>0;};
 const chunk=(type,data)=>{const size=Buffer.alloc(4),crc=Buffer.alloc(4),name=Buffer.from(type);size.writeUInt32BE(data.length);crc.writeUInt32BE(crc32(Buffer.concat([name,data])));return Buffer.concat([size,name,data,crc]);};
 const ihdr=Buffer.alloc(13);ihdr.writeUInt32BE(32,0);ihdr.writeUInt32BE(32,4);ihdr[8]=8;ihdr[9]=2;
 const actl=Buffer.alloc(8);actl.writeUInt32BE(2);
 const frame=n=>{const b=Buffer.alloc(26);b.writeUInt32BE(n);b.writeUInt32BE(32,4);b.writeUInt32BE(32,8);b.writeUInt16BE(1,20);b.writeUInt16BE(10,22);return b;};
 const data=value=>{const raw=Buffer.alloc(32*97,value);for(let y=0;y<32;y++)raw[y*97]=0;return deflateSync(raw);};
 const seq=Buffer.alloc(4);seq.writeUInt32BE(2);
 return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',ihdr),chunk('acTL',actl),chunk('fcTL',frame(0)),chunk('IDAT',data(0)),chunk('fcTL',frame(1)),chunk('fdAT',Buffer.concat([seq,data(255)])),chunk('IEND',Buffer.alloc(0))]);
}
