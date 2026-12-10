import sharp from 'sharp';
import {deflateRawSync} from 'node:zlib';
import {sha256} from '../../scripts/collection-storage.mjs';
import {crc32,PIXELS,NAMES} from '../../neutral-reader/blind-package.mjs';
export function zip(entries,{deflate=false}={}) {
  const locals=[],central=[];let offset=0;
  for(const [name,b]of entries){const n=Buffer.from(name),data=deflate?deflateRawSync(b):b,crc=crc32(b),l=Buffer.alloc(30),c=Buffer.alloc(46);
    l.writeUInt32LE(0x04034b50);l.writeUInt16LE(20,4);l.writeUInt16LE(deflate?8:0,8);l.writeUInt32LE(crc,14);l.writeUInt32LE(data.length,18);l.writeUInt32LE(b.length,22);l.writeUInt16LE(n.length,26);
    c.writeUInt32LE(0x02014b50);c.writeUInt16LE(20,4);c.writeUInt16LE(20,6);c.writeUInt16LE(deflate?8:0,10);c.writeUInt32LE(crc,16);c.writeUInt32LE(data.length,20);c.writeUInt32LE(b.length,24);c.writeUInt16LE(n.length,28);c.writeUInt32LE(offset,42);
    locals.push(l,n,data);central.push(c,n);offset+=l.length+n.length+data.length;
  }
  const directory=Buffer.concat(central),end=Buffer.alloc(22);end.writeUInt32LE(0x06054b50);end.writeUInt16LE(entries.length,8);end.writeUInt16LE(entries.length,10);end.writeUInt32LE(directory.length,12);end.writeUInt32LE(offset,16);
  return Buffer.concat([...locals,directory,end]);
}
export async function syntheticPackage({deflate=false,mutate,entries:changeEntries}={}) {
  const photos=[],files=[];
  for(let i=0;i<3;i++) {
    let b=await sharp({create:{width:96+i*8,height:80,channels:4,background:{r:40+i*60,g:80,b:140,alpha:1}}}).webp({lossless:true}).toBuffer();
    if(i===2)b=await sharp(b).withMetadata({orientation:6}).webp({lossless:true}).toBuffer();
    const {data,info}=await sharp(b).rotate().toColourspace('srgb').ensureAlpha().raw().toBuffer({resolveWithObject:true});
    photos.push(b);files.push({file:NAMES[i],bytes:b.length,sha256:sha256(b),pixel_sha256:sha256(Buffer.concat([Buffer.from(`${info.width}x${info.height}:rgba\0`),data])),width:info.width,height:info.height});
  }
  const manifest={schema:'numis-blind-input/1',canonical_pixels:PIXELS,files};mutate?.(manifest);
  const raw=Buffer.from(JSON.stringify(manifest)),entries=[...NAMES.map((n,i)=>[n,photos[i]]),['manifest.json',raw]];changeEntries?.(entries);
  const bytes=zip(entries,{deflate});
  return {bytes,manifest,raw,photos,source_zip:{bytes:bytes.length,sha256:sha256(bytes),manifest_bytes:raw.length,manifest_sha256:sha256(raw)}};
}
