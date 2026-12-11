import {LIMITS} from './blind-package.mjs';
const need=(v,c)=>{if(!v)throw Error(c);};
// Integrity only, never a proposed crop, coordinate system or identity hint.
// Read the actual encoded canvas before EXIF orientation. The unchanged bounded
// pixel worker subsequently performs full single-frame WebP validation/decoding.
export function encodedWebPSize(bytes){
  need(Buffer.isBuffer(bytes)&&bytes.length>=20&&bytes.length<=LIMITS.image&&bytes.toString('ascii',0,4)==='RIFF'&&bytes.toString('ascii',8,12)==='WEBP'&&bytes.readUInt32LE(4)+8===bytes.length,'legacy_webp_container');
  let at=12,canvas=null,frame=null,chunks=0;
  while(at<bytes.length){
    need(++chunks<=64&&at+8<=bytes.length,'legacy_webp_chunk_limit');
    const tag=bytes.toString('ascii',at,at+4),size=bytes.readUInt32LE(at+4),start=at+8,end=start+size;
    need(end<=bytes.length&&end+(size&1)<=bytes.length,'legacy_webp_chunk_bounds');
    if(tag==='VP8X'){need(!canvas&&size===10,'legacy_webp_canvas');canvas={width:bytes.readUIntLE(start+4,3)+1,height:bytes.readUIntLE(start+7,3)+1};}
    if(tag==='VP8L'){need(!frame&&size>=5&&bytes[start]===0x2f,'legacy_webp_frame');const bits=bytes.readUInt32LE(start+1);frame={width:(bits&0x3fff)+1,height:((bits>>>14)&0x3fff)+1};}
    if(tag==='VP8 '){need(!frame&&size>=10&&(bytes[start]&1)===0&&bytes[start+3]===0x9d&&bytes[start+4]===0x01&&bytes[start+5]===0x2a,'legacy_webp_frame');frame={width:bytes.readUInt16LE(start+6)&0x3fff,height:bytes.readUInt16LE(start+8)&0x3fff};}
    at=end+(size&1);
  }
  const actual=canvas??frame;
  need(at===bytes.length&&frame&&actual&&actual.width>0&&actual.height>0&&actual.width*actual.height<=LIMITS.pixels,'legacy_webp_dimensions');
  return actual;
}
