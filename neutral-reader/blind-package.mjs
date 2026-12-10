import {inflateRawSync} from 'node:zlib';
import {sha256} from '../scripts/collection-storage.mjs';

export const NAMES = Object.freeze(['foto_01.webp', 'foto_02.webp', 'foto_03.webp']);
export const PIXELS = 'oriented-srgb-rgba8-v1';
export const LIMITS = Object.freeze({zip:32*1024*1024, image:10*1024*1024, manifest:65536, pixels:25000000});
const need = (v, code) => { if (!v) throw Error(code); };
export const hashOK = v => typeof v === 'string' && /^[a-f0-9]{64}$/.test(v);
export function exactKeys(v, keys) {
  return v && !Array.isArray(v) && typeof v === 'object' && Object.keys(v).sort().join() === [...keys].sort().join();
}
export function crc32(bytes) {
  let c = 0xffffffff;
  for (const b of bytes) { c ^= b; for (let k=0;k<8;k++) c = (c>>>1) ^ ((c&1) ? 0xedb88320 : 0); }
  return (c^0xffffffff)>>>0;
}

// Small strict ZIP profile: exactly four flat regular files; no ZIP64, descriptors,
// comments, extras, encryption, links, directories, prefixes or trailing payloads.
// This is an input contract, not a general-purpose archive extractor.
export function unpack(bytes) {
  need(Buffer.isBuffer(bytes) && bytes.length>=22 && bytes.length<=LIMITS.zip, 'zip_size');
  const end=bytes.length-22;
  need(bytes.readUInt32LE(end)===0x06054b50, 'zip_end');
  need(bytes.readUInt16LE(end+4)===0 && bytes.readUInt16LE(end+6)===0 && bytes.readUInt16LE(end+8)===4 && bytes.readUInt16LE(end+10)===4 && bytes.readUInt16LE(end+20)===0, 'zip_profile');
  const directory=bytes.readUInt32LE(end+16), size=bytes.readUInt32LE(end+12);
  need(directory+size===end && directory<end, 'zip_directory');
  const files=new Map(), spans=[]; let p=directory;
  for (let i=0;i<4;i++) {
    need(p+46<=end && bytes.readUInt32LE(p)===0x02014b50, 'zip_central');
    const flags=bytes.readUInt16LE(p+8), method=bytes.readUInt16LE(p+10), crc=bytes.readUInt32LE(p+16), compressed=bytes.readUInt32LE(p+20), length=bytes.readUInt32LE(p+24), n=bytes.readUInt16LE(p+28), extra=bytes.readUInt16LE(p+30), comment=bytes.readUInt16LE(p+32), offset=bytes.readUInt32LE(p+42), mode=bytes.readUInt32LE(p+38)>>>16;
    need((flags===0 || flags===0x800) && (method===0 || method===8) && !extra && !comment && !bytes.readUInt16LE(p+34) && !(bytes.readUInt32LE(p+38)&0x10) && ((mode&0xf000)===0 || (mode&0xf000)===0x8000), 'zip_entry_profile');
    need(n>0 && n<=32 && p+46+n<=end, 'zip_name');
    const rawName=bytes.subarray(p+46,p+46+n), name=rawName.toString('ascii');
    need(Buffer.from(name,'ascii').equals(rawName) && [...NAMES,'manifest.json'].includes(name) && !files.has(name), 'zip_name');
    const max=name==='manifest.json'?LIMITS.manifest:LIMITS.image;
    need(length>0 && length<=max && compressed>0 && compressed<=LIMITS.zip && offset+30<=directory, 'zip_entry_size');
    need(bytes.readUInt32LE(offset)===0x04034b50 && bytes.readUInt16LE(offset+6)===flags && bytes.readUInt16LE(offset+8)===method && bytes.readUInt32LE(offset+14)===crc && bytes.readUInt32LE(offset+18)===compressed && bytes.readUInt32LE(offset+22)===length && bytes.readUInt16LE(offset+26)===n && bytes.readUInt16LE(offset+28)===0, 'zip_local_header');
    const start=offset+30+n, stop=start+compressed;
    need(stop<=directory && bytes.subarray(offset+30,start).equals(rawName), 'zip_local_bounds');
    let data;
    try { data=method===0?Buffer.from(bytes.subarray(start,stop)):inflateRawSync(bytes.subarray(start,stop),{maxOutputLength:length,info:true}); }
    catch { throw Error('zip_inflate'); }
    if(method===8){need(data.engine.bytesWritten===compressed,'zip_deflate_trailing');data=data.buffer;}
    need(data.length===length && crc32(data)===crc, 'zip_crc_or_size');
    files.set(name,data); spans.push([offset,stop]); p+=46+n;
  }
  need(p===end && files.size===4, 'zip_directory');
  spans.sort((a,b)=>a[0]-b[0]); let cursor=0;
  for(const [a,b] of spans){need(a===cursor,'zip_overlap_or_gap');cursor=b;}
  need(cursor===directory,'zip_payload_gap');
  return files;
}

export function validateSourceApproval(source) {
  need(exactKeys(source,['bytes','sha256','manifest_bytes','manifest_sha256']) && Number.isSafeInteger(source.bytes) && source.bytes>=22 && source.bytes<=LIMITS.zip && Number.isSafeInteger(source.manifest_bytes) && source.manifest_bytes>0 && source.manifest_bytes<=LIMITS.manifest && hashOK(source.sha256) && hashOK(source.manifest_sha256), 'approved_manifest_invalid');
}
export function parseManifest(bytes) {
  need(bytes.length<=LIMITS.manifest,'manifest_size');
  let m; try {m=JSON.parse(bytes.toString('utf8'));} catch {throw Error('manifest_json');}
  // A compact canonical representation excludes duplicate keys and hidden labels.
  need(Buffer.from(JSON.stringify(m)).equals(bytes),'manifest_canonical_json_required');
  need(exactKeys(m,['schema','canonical_pixels','files']) && m.schema==='numis-blind-input/1' && m.canonical_pixels===PIXELS && Array.isArray(m.files) && m.files.length===3,'manifest_schema');
  for(const [i,f] of m.files.entries()) {
    need(exactKeys(f,['file','bytes','sha256','pixel_sha256','width','height']) && f.file===NAMES[i] && Number.isSafeInteger(f.bytes) && f.bytes>0 && f.bytes<=LIMITS.image && hashOK(f.sha256) && hashOK(f.pixel_sha256) && Number.isSafeInteger(f.width) && Number.isSafeInteger(f.height) && f.width>0 && f.height>0 && f.width*f.height<=LIMITS.pixels,'manifest_photo');
  }
  return m;
}
export async function verifyPhotos(buffers, manifest, fingerprint) {
  need(buffers.length===3,'photo_count');
  for(const [i,bytes] of buffers.entries()) {
    const f=manifest.files[i];
    need(bytes.length===f.bytes && sha256(bytes)===f.sha256,'photo_bytes_integrity');
    const pixels=await fingerprint(bytes);
    need(pixels.format==='webp' && pixels.width===f.width && pixels.height===f.height && pixels.pixel_sha256===f.pixel_sha256,'photo_pixels_integrity');
  }
}
export async function verifyPackage(bytes, source, fingerprint) {
  validateSourceApproval(source);
  need(bytes.length===source.bytes && sha256(bytes)===source.sha256,'zip_integrity');
  const files=unpack(bytes), raw=files.get('manifest.json');
  need(raw.length===source.manifest_bytes && sha256(raw)===source.manifest_sha256,'manifest_integrity');
  const manifest=parseManifest(raw), photos=NAMES.map(n=>files.get(n));
  await verifyPhotos(photos,manifest,fingerprint);
  return {manifest,photos,raw_manifest:raw};
}
