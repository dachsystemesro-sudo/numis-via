import fs from 'node:fs';
import path from 'node:path';
import {LIMITS} from './blind-package.mjs';
import {noLinks} from '../scripts/collection-storage.mjs';
export function readZipStable(sourcePath,checkNative) {
  if(typeof sourcePath!=='string'||!/^C:\\/i.test(sourcePath)||!path.win32.isAbsolute(sourcePath)||path.extname(sourcePath).toLowerCase()!=='.zip')throw Error('approved_c_source_zip_required');
  noLinks(sourcePath);checkNative(sourcePath);const fd=fs.openSync(sourcePath,'r');
  try {
    const before=fs.fstatSync(fd);
    if(!before.isFile()||before.nlink!==1||before.size<22||before.size>LIMITS.zip)throw Error('source_zip_size_or_type');
    const bytes=Buffer.alloc(before.size+1);let used=0,n;
    do{n=fs.readSync(fd,bytes,used,bytes.length-used,null);used+=n;}while(n&&used<bytes.length);
    const after=fs.fstatSync(fd);
    if(used!==before.size||after.size!==before.size||after.mtimeMs!==before.mtimeMs||after.ctimeMs!==before.ctimeMs)throw Error('source_zip_changed_during_read');
    return bytes.subarray(0,used);
  }finally{fs.closeSync(fd);}
}
