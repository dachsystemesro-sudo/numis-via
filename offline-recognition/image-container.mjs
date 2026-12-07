// libspng's static PNG metadata can omit APNG frame information. Check the
// container itself rather than treating the first frame as the whole evidence.
export function rejectAnimatedPng(bytes){
 const signature=Buffer.from([137,80,78,71,13,10,26,10]);
 if(bytes.length<8||!bytes.subarray(0,8).equals(signature))return;
 let offset=8,count=0;
 while(offset+12<=bytes.length){
  const length=bytes.readUInt32BE(offset);if(length>bytes.length-offset-12||++count>10000)throw Error('image_png_container_invalid');
  const type=bytes.toString('ascii',offset+4,offset+8);
  if(['acTL','fcTL','fdAT'].includes(type))throw Error('image_animated_forbidden');
  if(type==='IEND'){if(length!==0||offset+12!==bytes.length)throw Error('image_png_container_invalid');return;}
  offset+=12+length;
 }
 throw Error('image_png_container_invalid');
}
