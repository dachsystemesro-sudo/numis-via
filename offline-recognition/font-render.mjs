import fs from 'node:fs';
import {createRequire} from 'node:module';
import sharp from 'sharp';
import {verifyProviderFiles} from './asset-integrity.mjs';
const require=createRequire(import.meta.url);
// Render pinned outline data directly, avoiding platform font substitution.
// Only an internal bounded ASCII alphabet is accepted, never user SVG/markup.
export function loadFont(file){verifyProviderFiles();const opentype=require('opentype.js'),bytes=fs.readFileSync(file);return opentype.parse(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength));}
export async function renderText(text,font,{size=70,padding=8,spacing=22}={}){
 if(typeof text!=='string'||text.length>300||!/^[A-Z0-9 ?\n]*$/.test(text))throw Error('fixture_text_invalid');
 const rows=text.split('\n'),paths=[];let maxX=0;
 for(const [row,line] of rows.entries()){
  let x=padding;const y=padding+size+row*(size+spacing);
  for(const char of line){const glyph=font.charToGlyph(char);paths.push(glyph.getPath(x,y,size).toSVG(3));x+=glyph.advanceWidth/font.unitsPerEm*size+2;}maxX=Math.max(maxX,x);
 }
 const width=Math.ceil(maxX+padding),height=Math.ceil(padding*2+rows.length*size+(rows.length-1)*spacing+8);
 return sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="white"/>${paths.join('')}</svg>`)).png().toBuffer();
}
