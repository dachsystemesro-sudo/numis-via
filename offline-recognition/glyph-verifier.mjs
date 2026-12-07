import sharp from 'sharp';
import {thresholdImage,normalizedGlyph,glyphSimilarity,collectComponents} from './geometry.mjs';
import {loadFont,renderText} from './font-render.mjs';

// Separate non-learned algorithm. Never receives Tesseract's predicted text.
// The template alphabet is fixed; a missing/ambiguous glyph stays null.
export async function makeTemplates(fontfile){
 const templates=[],font=loadFont(fontfile);
 for(const char of '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ'){
  const {data,info}=await sharp(await renderText(char,font)).greyscale().raw().toBuffer({resolveWithObject:true});
  const {bits}=thresholdImage(data,info.width,info.height);
  templates.push({char,bits:normalizedGlyph(bits,info.width,info.height)});
 }
 return templates;
}
export function readGlyphs(gray,width,height,templates,polarity='dark_on_light'){
 const {threshold}=thresholdImage(gray,width,height),bits=Uint8Array.from(gray,v=>polarity==='dark_on_light'?Number(v<=threshold):Number(v>threshold)),runs=[];let start=null;
 for(let x=0;x<=width;x++){
  let ink=0;if(x<width)for(let y=0;y<height;y++)ink+=bits[y*width+x];
  if(ink>0&&start===null)start=x;
  if(ink===0&&start!==null){runs.push({x:start,width:x-start});start=null;}
 }
 if(!runs.length||runs.length>32)return {text:null,glyphs:[],status:'uncertain',reason:'glyph_segmentation_unreliable'};
 const glyphs=runs.map(run=>{
  const normalized=normalizedGlyph(bits,width,height,{x:run.x,y:0,width:run.width,height});
  const scores=templates.map(t=>({char:t.char,similarity:glyphSimilarity(normalized,t.bits)})).sort((a,b)=>b.similarity-a.similarity);
  const best=scores[0],margin=best.similarity-scores[1].similarity;
  return {value:best.similarity>=.72&&margin>=.055?best.char:null,similarity:best.similarity,margin,alternatives:scores.slice(0,2),x:run.x,width:run.width};
 });
 return {text:glyphs.every(g=>g.value!==null)?glyphs.map(g=>g.value).join(''):null,glyphs,status:glyphs.every(g=>g.value!==null)?'tentative':'uncertain',score_is_probability:false};
}

// Localization is also independent: connected components -> lines -> gaps.
// No primary OCR regions, words, candidate years or expected answers enter here.
export function inspectGlyphs(gray,width,height,templates,polarity){
 const {threshold}=thresholdImage(gray,width,height),bits=Uint8Array.from(gray,v=>polarity==='dark_on_light'?Number(v<=threshold):Number(v>threshold));
 const scan=collectComponents(bits,width,height,{accept:c=>c.height>=10&&c.width>=2&&c.height<height*.6&&c.width<width*.3&&c.area<width*height*.08});
 if(scan.status!=='complete')return {status:scan.status,reason:scan.reason,words:[],segmentation:scan.stats};
 const chars=scan.items;
 const lines=[];
 for(const char of chars.sort((a,b)=>a.y-b.y||a.x-b.x)){
  const cy=char.y+char.height/2;let line=lines.find(l=>Math.abs(l.cy-cy)<Math.max(l.height,char.height)*.35);
  if(!line){line={cy,height:char.height,chars:[]};lines.push(line);}line.chars.push(char);
 }
 const groups=[];
 for(const line of lines){let group=[];for(const c of line.chars.sort((a,b)=>a.x-b.x)){
  const last=group.at(-1);if(last&&c.x-last.x-last.width>Math.max(c.height,last.height)*.32){groups.push(group);group=[];}group.push(c);
 }if(group.length)groups.push(group);}
 if(groups.length>128)return {status:'incomplete',reason:'image_glyph_group_limit',words:[],segmentation:scan.stats};
 const words=groups.map(group=>{
  const x=Math.min(...group.map(c=>c.x)),y=Math.min(...group.map(c=>c.y)),right=Math.max(...group.map(c=>c.x+c.width)),bottom=Math.max(...group.map(c=>c.y+c.height));
  const w=right-x,h=bottom-y,crop=new Uint8Array(w*h);for(let yy=0;yy<h;yy++)crop.set(gray.subarray((y+yy)*width+x,(y+yy)*width+x+w),yy*w);
  return {...readGlyphs(crop,w,h,templates,polarity),box:{x,y,width:w,height:h},region:[x/width,y/height,w/width,h/height]};
 });return {status:'complete',reason:null,words,segmentation:scan.stats};
}
export function scanGlyphs(gray,width,height,templates,polarity){
 const result=inspectGlyphs(gray,width,height,templates,polarity);if(result.status!=='complete')throw Error(result.reason);return result.words;
}
export function overlap(a,b){
 const intersect=Math.max(0,Math.min(a.x+a.width,b.x+b.width)-Math.max(a.x,b.x))*Math.max(0,Math.min(a.y+a.height,b.y+b.height)-Math.max(a.y,b.y));
 return intersect/(a.width*a.height+b.width*b.height-intersect);
}
