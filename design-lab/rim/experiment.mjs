// Causal SYNTHETIC diagnostics only. No OCR and no change to the PR41 guard.
import sharp from 'sharp';
import {hash} from '../preliminary/contract.mjs';
import {assessRadialCoverage,validateRadialCoverage,RADIAL_COVERAGE_LIMITS} from '../../offline-recognition/radial-coverage.mjs';
export const MODES=['blank','glyph_only','rim_only','glyph_and_rim'];
export const GAPS=[4,8,16];
export const CAPTURES=['lossless','phone-jpeg','dim-phone'];
const glyphs=[['11111','10000','10000','11110','10000','10000','10000'],['10001','10001','10001','11111','10001','10001','10001'],['10001','10010','10100','11000','10100','10010','10001']];
export async function makeRimControl(gap,capture,mode){
 if(!GAPS.includes(gap)||!CAPTURES.includes(capture)||!MODES.includes(mode))throw Error('closed_rim_fixture_required');
 const width=480,height=480,cx=240,cy=240,radius=200,hasGlyph=mode.includes('glyph'),hasRim=mode.includes('rim'),heightMap=new Uint8Array(width*height),support=new Uint8Array(width*height),gray=Buffer.alloc(width*height);
 // Fixed forward relief: a height field and fixed illumination. No character
 // templates or identity expectations are sent to the guard.
 for(let n=0;n<3;n++){const a=(n-1)*.16,tx=-Math.sin(a),ty=Math.cos(a),ix=-Math.cos(a),iy=-Math.sin(a),r=radius-gap-7;
  for(let y=0;y<7;y++)for(let x=0;x<5;x++)if(glyphs[n][y][x]==='1')for(let yy=0;yy<2;yy++)for(let xx=0;xx<2;xx++){const u=(x-2.5)*2+xx,v=(y-3.5)*2+yy,px=Math.round(cx+r*Math.cos(a)+u*tx+v*ix),py=Math.round(cy+r*Math.sin(a)+u*ty+v*iy);heightMap[py*width+px]=1;}
 }
 for(let y=1;y<height-1;y++)for(let x=1;x<width-1;x++){const i=y*width+x,r=Math.hypot(x+.5-cx,y+.5-cy);let base=hasRim?(r<=radius?(r>=radius-2?210:180):40):180;const relief=60*(heightMap[i-1]-heightMap[i+1])+30*(heightMap[i-width]-heightMap[i+width]);if(relief&&hasGlyph){support[i]=1;base+=relief;}gray[i]=Math.max(0,Math.min(255,base));}
 // Border values are generated, never padding invented by recognition.
 for(let i=0;i<width;i++){gray[i]=gray[(height-1)*width+i]=hasRim?40:180;gray[i*width]=gray[i*width+width-1]=hasRim?40:180;}
 if(capture==='dim-phone')for(let i=0;i<gray.length;i++)gray[i]=Math.round(gray[i]*.65);
 const source=await sharp(gray,{raw:{width,height,channels:1}}).png().toBuffer(),bytes=capture==='lossless'?source:await sharp(source).blur(capture==='dim-phone'?1:.6).jpeg({quality:capture==='dim-phone'?38:55,chromaSubsampling:'4:2:0'}).toBuffer(),decoded=await sharp(bytes).greyscale().raw().toBuffer();
 const radii=[];for(let i=0;i<support.length;i++)if(support[i])radii.push(Math.hypot((i%width+.5-cx)/radius,(Math.floor(i/width)+.5-cy)/radius));
 return {bytes,gray:decoded,width,height,support,mask:{center:[.5,.5],radii:[radius/width,radius/height]},truth:{schema:'forward-rim-factorial/1',gap_label_pixels:gap,capture,mode,has_glyph:hasGlyph,has_rim:hasRim,radius,cx,cy,source_is_synthetic:true,geometry_supplied_by_generator_not_localized:true,known_support_before_encoding:support.reduce((s,v)=>s+v,0),support_min_radius:radii.length?Math.min(...radii):null,support_max_radius:radii.length?Math.max(...radii):null,all_known_support_inside_safe_domain:radii.length?radii.every(r=>r>=.45&&r<=.97):null,rendering:'forward_height_field_relief_fixed_light',pixels_not_given_to_classifier_as_labels:true,input_sha256:hash(bytes),decoded_gray_sha256:hash(decoded),support_sha256:hash(support)}};
}
export function residualDiagnostics(gray,w,h,support,mask){
 if(!Buffer.isBuffer(gray)||gray.length!==w*h||w>480||h>480||support.length!==gray.length)throw Error('rim_diagnostic_limit');
 const L=RADIAL_COVERAGE_LIMITS,stride=w+1,sums=new Float64Array((w+1)*(h+1)),bits=Buffer.alloc(w*h),queue=new Int32Array(w*h),seen=new Uint8Array(w*h),cx=mask.center[0]*w,cy=mask.center[1]*h,rx=mask.radii[0]*w,ry=mask.radii[1]*h;
 for(let y=0;y<h;y++){let row=0;for(let x=0;x<w;x++){row+=gray[y*w+x];sums[(y+1)*stride+x+1]=sums[y*stride+x+1]+row;}}
 const mean=(x,y)=>{const a=Math.max(0,x-5),b=Math.max(0,y-5),c=Math.min(w,x+6),d=Math.min(h,y+6);return (sums[d*stride+c]-sums[b*stride+c]-sums[d*stride+a]+sums[b*stride+a])/((c-a)*(d-b));};
 for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){const r=Math.hypot((x+.5-cx)/rx,(y+.5-cy)/ry);if(r>=L.probe_inner&&r<=L.probe_outer&&Math.abs(gray[y*w+x]-mean(x,y))>=L.residual_threshold)bits[y*w+x]=255;}
 const regions=[];let examined=0,truncated=false;for(let start=0;start<bits.length;start++){
  if(!bits[start]||seen[start])continue;if(examined===L.components){truncated=true;break;}examined++;let read=0,end=1,l=w,t=h,rr=0,b=0,glyph=0,rim=0,minR=Infinity,maxR=0;queue[0]=start;seen[start]=1;
  while(read<end){const i=queue[read++],x=i%w,y=Math.floor(i/w),r=Math.hypot((x+.5-cx)/rx,(y+.5-cy)/ry);l=Math.min(l,x);rr=Math.max(rr,x);t=Math.min(t,y);b=Math.max(b,y);minR=Math.min(minR,r);maxR=Math.max(maxR,r);if(support[i])glyph++;if(r>=.99&&r<=1.01)rim++;
   for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const xx=x+dx,yy=y+dy;if(xx<0||xx>=w||yy<0||yy>=h)continue;const j=yy*w+xx;if(bits[j]&&!seen[j]){seen[j]=1;queue[end++]=j;}}
  }
  if(regions.length<L.envelopes)regions.push({box:[l,t,rr-l+1,b-t+1],pixels:end,min_radius:minR,max_radius:maxR,overlaps_known_glyph_support:glyph,overlaps_rim_reference:rimbool(rim),rim_reference_pixels:rim,interpretation:'truth_overlap_diagnostic_not_runtime_semantic_classification'});else truncated=true;
 }
 const bridged=regions.filter(r=>r.overlaps_known_glyph_support&&r.rim_reference_pixels);
 return {bits,report:{schema:'independent-rim-residual-diagnostic/1',input_gray_sha256:hash(gray),residual_sha256:hash(bits),window:11,threshold:8,connectivity:8,components_examined:examined,regions,spatial_coverage:truncated?'unknown':'complete_for_probe',bridge_present:bridged.length?true:truncated?null:false,bridge_regions:bridged,limits:{pixels:480*480,components:L.components,records:L.envelopes},semantic_text:null,pixel_suppression_allowed:false},meanAt:mean};
}
const rimbool=n=>n>0;
export async function inspectRimControl(scene){
 const before=hash(scene.gray),production=assessRadialCoverage(scene.gray,scene.width,scene.height,scene.mask,.65,.97);validateRadialCoverage(production);const diagnostic=residualDiagnostics(scene.gray,scene.width,scene.height,scene.support,scene.mask);if(hash(scene.gray)!==before)throw Error('rim_source_modified');
 return {production,diagnostic:diagnostic.report,residual:diagnostic.bits,input_sha256:hash(scene.bytes),decoded_gray_sha256:before,ocr_calls:0,geometry_reading_calls:0,decision:'BLOCKED',identity:null};
}
export async function runRimSuite(onCase=async()=>{}){
 const records=[];for(const gap of GAPS)for(const capture of CAPTURES){const pair={};for(const mode of MODES){const s=await makeRimControl(gap,capture,mode),r=await inspectRimControl(s);pair[mode]={scene:s,result:r};records.push({id:`gap-${gap}-${capture}-${mode}`,truth:s.truth,production:r.production,diagnostic:r.diagnostic,ocr_calls:0});await onCase({id:records.at(-1).id,scene:s,result:r});}
  // Paired counterfactual differences are causal IMAGE diagnostics, not OCR
  // or linear decomposition: JPEG itself is nonlinear and context dependent.
  const withRim=Buffer.alloc(480*480),withoutRim=Buffer.alloc(480*480);for(let i=0;i<withRim.length;i++){withRim[i]=Math.abs(pair.glyph_and_rim.scene.gray[i]-pair.rim_only.scene.gray[i]);withoutRim[i]=Math.abs(pair.glyph_only.scene.gray[i]-pair.blank.scene.gray[i]);}
  await onCase({id:`gap-${gap}-${capture}-paired`,paired:{withRim,withoutRim,width:480,height:480,sha256_with_rim:hash(withRim),sha256_without_rim:hash(withoutRim),meaning:'paired decoded-pixel differences, not semantic glyph evidence'}});
 }
 return {schema:'synthetic-rim-factorial-report/1',cases:records.length,conditions:GAPS.length*CAPTURES.length,records,production_guard_changed:false,safe_outer:.97,ocr_calls:0,real_photos_used:false,identity:null,decision:'BLOCKED'};
}
