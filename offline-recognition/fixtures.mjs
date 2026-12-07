import sharp from 'sharp';
import {verifyAssets} from './asset-integrity.mjs';
import {loadFont,renderText} from './font-render.mjs';
export const FIXTURES=[
 {id:'clear',label:'Čitateľný syntetický text',text:'SLOVENSKO\n2020\n1 CENT\nMK'},
 {id:'conflicting-years',label:'Dva rozporné letopočty',text:'SLOVENSKO\n2019 2020\n1 CENT'},
 {id:'misleading',label:'Zavádzajúci názov krajiny a COPY',text:'SLOVENIJA\n2020\n1 CENT\nCOPY'},
 {id:'blurred',label:'Nečitateľný rozmazaný vstup',text:'SLOVENSKO\n2020\n1 CENT'},
 {id:'blank',label:'Prázdny obrázok',text:''},
 {id:'partial',label:'Neúplný letopočet',text:'SLOVENSKO\n202?\n1 CENT'}
];
export async function makeFixture(id){
 const fixture=FIXTURES.find(f=>f.id===id);if(!fixture)throw Error('fixture_not_allowed');
 if(id==='blank')return sharp({create:{width:640,height:480,channels:3,background:'white'}}).png().toBuffer();
 const png=await renderText(fixture.text,loadFont(verifyAssets()['NotoSans-Regular.ttf']),{padding:40});
 return id==='blurred'?sharp(png).blur(18).png().toBuffer():png;
}
