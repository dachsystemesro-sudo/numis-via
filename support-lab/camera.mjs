import sharp from 'sharp';
export async function cameraPair(withGlyph,withoutGlyph,w,h,condition){
 const encode=async b=>{let s=sharp(b,{raw:{width:w,height:h,channels:1}});if(condition==='phone'){const small=await s.resize(Math.round(w*.58),Math.round(h*.58)).blur(.8).png().toBuffer();s=sharp(small).resize(w,h).jpeg({quality:43});}else s=s.png();const encoded=await s.toBuffer(),gray=await sharp(encoded).greyscale().raw().toBuffer();return {encoded,gray};};
 const a=await encode(withGlyph),b=await encode(withoutGlyph),support=Buffer.alloc(w*h);for(let i=0;i<support.length;i++)if(Math.abs(a.gray[i]-b.gray[i])>=3)support[i]=1;
 const bytes=await sharp(a.gray,{raw:{width:w,height:h,channels:1}}).png().toBuffer();return {bytes,gray:a.gray,support,width:w,height:h};
}
