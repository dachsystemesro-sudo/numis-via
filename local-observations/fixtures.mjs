// Closed synthetic input generator, never imported by either image worker.
import sharp from 'sharp';import{verifyAssets}from'../offline-recognition/asset-integrity.mjs';
export const CONDITIONS=Object.freeze(['plain_disc','clipped','no_circle','label_object','metal_relief','phone','damaged','diacritic','texture','blank','tiny_marks','two_lines']);
export function plan(split){if(!['development','holdout'].includes(split))throw Error('synthetic_split_required');return CONDITIONS.map((condition,i)=>({id:split+'-'+condition,condition,split,seed:(split==='development'?47891:91331)+i*809}));}
export async function makeFixture(c){
 if(!plan(c.split).some(p=>JSON.stringify(p)===JSON.stringify(c)))throw Error('closed_synthetic_id_required');
 const w=c.split==='development'?520:576,h=360,font=verifyAssets()['NotoSans-Regular.ttf'],literal=c.condition==='diacritic'?(c.split==='development'?'ČAJ ŽETÓN':'ĽAN ŠÍPKA'):(c.split==='development'?['CEDAR 6284','PAVON 7316','MIRAX 8263']:['SILVA 8462','NEXUM 3927','FOLIO 6714'])[c.seed%3],text=c.condition==='two_lines'?literal+'\n'+(c.split==='development'?['VECTOR','STENCIL']:['OFFSET','RELIEF'])[c.seed%2]:literal;
 const {data:alpha,info}=await sharp({text:{text,font:'Noto Sans '+(c.split==='development'?30:34),fontfile:font,rgba:true,align:'left'}}).extractChannel(3).raw().toBuffer({resolveWithObject:true}),g=Buffer.alloc(w*h),bg=Buffer.alloc(w*h),support=Buffer.alloc(w*h),left=c.condition==='clipped'?-20:Math.round((w-info.width)/2),top=Math.round((h-info.height)/2),isText=!['texture','blank','tiny_marks'].includes(c.condition);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){let v=38;
  if(c.condition==='plain_disc'||c.condition==='clipped'||c.condition==='metal_relief')v=Math.hypot(x-w/2,y-h/2)<130?190:35;
  else if(['no_circle','label_object','phone','diacritic','damaged','two_lines'].includes(c.condition))v=x>35&&x<w-35&&y>95&&y<265?220:35;
  else if(c.condition==='blank')v=160;else if(c.condition==='texture')v=125+55*Math.sin(x*.71)*Math.cos(y*.47)+25*Math.sin(x*.29+y*.83);
  g[y*w+x]=bg[y*w+x]=Math.max(0,Math.min(255,Math.round(v)));
 }
 if(isText)for(let y=0;y<info.height;y++)for(let x=0;x<info.width;x++){const xx=left+x,yy=top+y;if(xx<0||xx>=w||yy<0||yy>=h)continue;const a=alpha[y*info.width+x]/255,i=yy*w+xx;if(a>.05){let v=c.condition==='metal_relief'?g[i]-a*28:25;if(c.condition==='damaged'&&((x+y*3+c.seed)%17<3))v=g[i];g[i]=Math.round(g[i]*(1-a)+v*a);if(g[i]!==bg[i])support[i]=1;}}
 // Tiny unrelated marks are kept, not oracle text to be injected into OCR.
 if(c.condition==='tiny_marks'||c.condition==='diacritic'){for(const[x,y]of[[71,78],[w-40,160],[75,h-45]])g[y*w+x]=255;}
 let encoded=sharp(g,{raw:{width:w,height:h,channels:1}});if(c.condition==='phone'){const small=await encoded.resize(Math.round(w*.6),Math.round(h*.6)).blur(.8).jpeg({quality:43}).toBuffer();encoded=sharp(small).resize(w,h);}const bytes=await encoded.png().toBuffer();
 return {bytes,width:w,height:h,oracle:{literal:isText?text:null,positive_text:isText,non_coin:c.condition==='label_object',partial:c.condition==='clipped',view:'UNKNOWN',support,construction_text_box:[left,top,info.width,info.height]}};
}
export async function readSynthetic(id){const all=[...plan('development'),...plan('holdout')],c=all.find(p=>p.id===id);if(!c)throw Error('closed_synthetic_id_required');const {isolatedLocal}=await import('./isolated.mjs');return isolatedLocal((await makeFixture(c)).bytes);}
