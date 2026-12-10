import {syntheticPackage,zip} from './blind-package.mjs';
import {sha256} from '../../scripts/collection-storage.mjs';
import {LEGACY} from '../legacy-manifest.mjs';
export async function legacyPackage({nameKey='filename',sizeKey='size_bytes',crlf=false,mutate,changePhotos,permissions=false}={}) {
  const p=await syntheticPackage(),photos=p.photos.map(Buffer.from);changePhotos?.(photos);
  const manifest={schema:LEGACY,description:'Computer-generated fixture. Opaque metadata is not evidence or a reading hint.',files:p.manifest.files.map(f=>({[nameKey]:f.file,sha256:f.sha256,...(sizeKey?{[sizeKey]:f.bytes}:{})})),blind:true};mutate?.(manifest);
  const raw=Buffer.from(JSON.stringify(manifest,null,2).replaceAll('\n',crlf?'\r\n':'\n'));
  const bytes=zip([...photos.map((b,i)=>[p.manifest.files[i].file,b]),['manifest.json',raw]],{deflate:true});
  if(permissions){const start=bytes.readUInt32LE(bytes.length-6);let at=start;for(let i=0;i<4;i++){bytes.writeUInt32LE(0o600<<16,at+38);at+=46+bytes.readUInt16LE(at+28);}}
  return {bytes,raw,photos,manifest,expected:p.manifest,source_zip:{bytes:bytes.length,sha256:sha256(bytes),manifest_bytes:raw.length,manifest_sha256:sha256(raw)}};
}
