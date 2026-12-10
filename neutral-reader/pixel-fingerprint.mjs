import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
export function fingerprint(bytes) {
  if(!Buffer.isBuffer(bytes)||bytes.length<1||bytes.length>10485760)return Promise.reject(Error('pixel_input_limit'));
  return new Promise((resolve,reject)=>{
    const child=spawn(process.execPath,['--max-old-space-size=384',fileURLToPath(new URL('./pixel-fingerprint-job.mjs',import.meta.url))],{windowsHide:true,stdio:['pipe','pipe','pipe']});
    let out='',size=0,stderr=0,fault;
    const stop=reason=>{fault??=reason;child.kill();},timer=setTimeout(()=>stop('pixel_timeout'),30000);
    child.stdin.on('error',()=>{});
    child.on('error',()=>{clearTimeout(timer);reject(Error('pixel_worker_failed'));});
    child.stdout.on('data',b=>{size+=b.length;if(size>4096)stop('pixel_output_limit');else out+=b;});
    child.stderr.on('data',b=>{stderr+=b.length;if(stderr>65536)stop('pixel_stderr_limit');});
    child.on('close',code=>{clearTimeout(timer);try{const r=JSON.parse(out);if(fault||code||r.error||!Number.isSafeInteger(r.width)||!Number.isSafeInteger(r.height)||r.width<1||r.height<1||r.width*r.height>25000000||!(/^[a-f0-9]{64}$/.test(r.pixel_sha256)))throw Error(fault??'pixel_decode_failed');resolve(r);}catch(e){reject(e);}});
    child.stdin.end(JSON.stringify({image_base64:bytes.toString('base64')}));
  });
}
