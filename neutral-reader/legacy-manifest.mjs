import {NAMES,LIMITS,hashOK,exactKeys} from './blind-package.mjs';
export const LEGACY='numis-via-blind-photo-test/1';
const need=(v,c)=>{if(!v)throw Error(c);};
// Duplicate-aware bounded JSON, including formatted legacy manifests. Never
// normalize bytes before checking their externally pinned original SHA256.
export function uniqueJSON(bytes) {
  need(Buffer.isBuffer(bytes)&&bytes.length>0&&bytes.length<=LIMITS.manifest,'legacy_manifest_size');
  const s=bytes.toString('utf8');need(Buffer.from(s).equals(bytes),'legacy_utf8');
  let at=0,nodes=0;
  const ws=()=>{while(/[\x20\t\r\n]/.test(s[at]??'!'))at++;};
  function string(){const start=at++;let escaped=false;for(;at<s.length;at++){const c=s[at];if(!escaped&&c==='"'){at++;const value=JSON.parse(s.slice(start,at));need(value.length<=4096,'legacy_string_limit');return value;}if(!escaped&&c==='\\')escaped=true;else escaped=false;}throw Error('legacy_json');}
  function value(depth=0){need(depth<=8&&++nodes<=256,'legacy_json_limit');ws();const c=s[at];
    if(c==='"')return string();
    if(c==='{'){at++;ws();const o=Object.create(null),keys=new Set();if(s[at]==='}'){at++;return o;}while(true){ws();need(s[at]==='"','legacy_json');const k=string();need(k.length<=64&&!keys.has(k)&&!['__proto__','constructor','prototype'].includes(k),'legacy_duplicate_or_reserved_key');keys.add(k);need(keys.size<=32,'legacy_key_limit');ws();need(s[at++]===':','legacy_json');o[k]=value(depth+1);ws();const end=s[at++];if(end==='}')return o;need(end===',','legacy_json');}}
    if(c==='['){at++;ws();const a=[];if(s[at]===']'){at++;return a;}while(true){need(a.length<16,'legacy_array_limit');a.push(value(depth+1));ws();const end=s[at++];if(end===']')return a;need(end===',','legacy_json');}}
    const m=/^(?:true|false|null|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?)/.exec(s.slice(at));need(m,'legacy_json');at+=m[0].length;const v=JSON.parse(m[0]);need(typeof v!=='number'||Number.isFinite(v),'legacy_number');return v;
  }
  let result;try{result=value();ws();need(at===s.length,'legacy_trailing_json');}catch(e){if(/^legacy_/.test(e.message))throw e;throw Error('legacy_json');}return result;
}
export function parseLegacy(bytes) {
  const m=uniqueJSON(bytes);
  need(m&&m.schema===LEGACY,'legacy_schema');
  const hasFiles=Object.hasOwn(m,'files'),hasImages=Object.hasOwn(m,'images');
  need(hasFiles!==hasImages,'legacy_ambiguous_list');
  const list=hasImages?m.images:m.files;
  need(Array.isArray(list)&&list.length===3,'legacy_schema');
  // Only schema and the selected list carry evidence. Top-level metadata is opaque,
  // bounded scalar data (or short scalar lists), never returned or forwarded.
  for(const [k,v]of Object.entries(m))if(!['schema','files','images'].includes(k))need(v===null||['string','number','boolean'].includes(typeof v)||Array.isArray(v)&&v.every(x=>x===null||['string','number','boolean'].includes(typeof x)),'legacy_metadata_shape');
  const files=[];
  for(const f of list){need(f&&typeof f==='object'&&!Array.isArray(f),'legacy_photo');
    if(hasImages){
      need(exactKeys(f,['file','sha256','bytes','width_px','height_px','type']),'legacy_image_fields');
      need(NAMES.includes(f.file)&&hashOK(f.sha256)&&Number.isSafeInteger(f.bytes)&&f.bytes>0&&f.bytes<=LIMITS.image&&Number.isSafeInteger(f.width_px)&&Number.isSafeInteger(f.height_px)&&f.width_px>0&&f.height_px>0&&f.width_px*f.height_px<=LIMITS.pixels&&f.type==='image/webp','legacy_image_declaration');
      need(!files.some(v=>v.file===f.file),'legacy_duplicate_photo');
      files.push({file:f.file,sha256:f.sha256,bytes:f.bytes,encoded_width:f.width_px,encoded_height:f.height_px});continue;
    }
    const names=['file','filename','name'].filter(k=>Object.hasOwn(f,k)),sizes=['bytes','size_bytes','size'].filter(k=>Object.hasOwn(f,k));
    need(names.length===1&&sizes.length<=1,'legacy_ambiguous_photo');
    const allowed=[names[0],'sha256',...sizes];need(exactKeys(f,allowed),'legacy_photo_fields');
    const file=f[names[0]],length=sizes.length?f[sizes[0]]:null;
    need(NAMES.includes(file)&&hashOK(f.sha256)&&(length===null||Number.isSafeInteger(length)&&length>0&&length<=LIMITS.image),'legacy_photo');
    need(!files.some(v=>v.file===file),'legacy_duplicate_photo');files.push({file,sha256:f.sha256,bytes:length});
  }
  return {schema:LEGACY,files:NAMES.map(n=>files.find(f=>f.file===n))};
}
