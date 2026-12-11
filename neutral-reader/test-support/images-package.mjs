import sharp from 'sharp';
import {syntheticPackage,zip} from './blind-package.mjs';
import {sha256} from '../../scripts/collection-storage.mjs';
import {LEGACY} from '../legacy-manifest.mjs';
import {NAMES,PIXELS} from '../blind-package.mjs';
export async function imagesPackage({crlf=false,lossyFirst=false,reverse=false,mutate,changePhotos}={}){
  const p=await syntheticPackage(),photos=p.photos.map(Buffer.from),files=[],images=[];
  if(lossyFirst)photos[0]=await sharp(photos[0]).webp({quality:72}).toBuffer();
  for(let i=0;i<3;i++){
    const b=photos[i],meta=await sharp(b).metadata(),{data,info}=await sharp(b).rotate().toColourspace('srgb').ensureAlpha().raw().toBuffer({resolveWithObject:true});
    images.push({file:NAMES[i],sha256:sha256(b),bytes:b.length,width_px:meta.width,height_px:meta.height,type:'image/webp'});
    files.push({file:NAMES[i],bytes:b.length,sha256:sha256(b),pixel_sha256:sha256(Buffer.concat([Buffer.from(`${info.width}x${info.height}:rgba\0`),data])),width:info.width,height:info.height});
  }
  if(reverse)images.reverse();
  const manifest={schema:LEGACY,images,description:'New computer-generated fixture; descriptive data is not identity evidence.',notes:['synthetic only','no reading hints']};mutate?.(manifest);changePhotos?.(photos);
  const raw=Buffer.from(JSON.stringify(manifest,null,2).replaceAll('\n',crlf?'\r\n':'\n')),bytes=zip([...photos.map((b,i)=>[NAMES[i],b]),['manifest.json',raw]],{deflate:true});
  return {bytes,raw,photos,manifest,expected:{schema:'numis-blind-input/1',canonical_pixels:PIXELS,files},source_zip:{bytes:bytes.length,sha256:sha256(bytes),manifest_bytes:raw.length,manifest_sha256:sha256(raw)}};
}
