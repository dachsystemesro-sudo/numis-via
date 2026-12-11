import deny from '../offline-recognition/network-deny.cjs';
import sharp from 'sharp';
import {sha256} from '../scripts/collection-storage.mjs';
try {
  let input='';
  for await(const b of process.stdin){input+=b;if(Buffer.byteLength(input)>15*1024*1024)throw Error('pixel_input_limit');}
  const q=JSON.parse(input);
  if(!q || Object.keys(q).join()!=='image_base64' || typeof q.image_base64!=='string' || q.image_base64.length%4 || !/^[A-Za-z0-9+/]*={0,2}$/.test(q.image_base64))throw Error('pixel_input');
  const bytes=Buffer.from(q.image_base64,'base64');
  if(!bytes.length || bytes.length>10*1024*1024)throw Error('pixel_input_limit');
  sharp.cache(false);sharp.concurrency(1);
  const meta=await sharp(bytes,{limitInputPixels:25000000,failOn:'warning'}).metadata();
  if(meta.format!=='webp' || (meta.pages??1)!==1)throw Error('single_webp_required');
  const {data,info}=await sharp(bytes,{limitInputPixels:25000000,failOn:'warning'}).rotate().toColourspace('srgb').ensureAlpha().raw().toBuffer({resolveWithObject:true});
  if(info.channels!==4 || data.length!==info.width*info.height*4 || deny.attempts())throw Error('pixel_integrity');
  process.stdout.write(JSON.stringify({format:'webp',width:info.width,height:info.height,pixel_sha256:sha256(Buffer.concat([Buffer.from(`${info.width}x${info.height}:rgba\0`),data]))}));
} catch {process.stdout.write(JSON.stringify({error:'pixel_decode_failed'}));process.exitCode=1;}
