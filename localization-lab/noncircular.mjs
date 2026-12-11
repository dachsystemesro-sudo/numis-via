// Experimental visual evidence only. A line cannot establish a coin edge.
import {createHash} from 'node:crypto';
export function inspectNoncircular(gray,w,h){
 if(!Buffer.isBuffer(gray)||!Number.isInteger(w)||!Number.isInteger(h)||w<24||h<24||w>640||h>640||gray.length!==w*h)throw Error('localization_image_limit');
 const perimeter=[];for(let x=0;x<w;x++)perimeter.push(gray[x],gray[(h-1)*w+x]);for(let y=0;y<h;y++)perimeter.push(gray[y*w],gray[y*w+w-1]);perimeter.sort((a,b)=>a-b);
 const bg=perimeter[Math.floor(perimeter.length/2)];let left=w,top=h,right=-1,bottom=-1,n=0;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(Math.abs(gray[y*w+x]-bg)>40){n++;left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);}
 const box=n?[left,top,right-left+1,bottom-top+1]:null,clipped=!!box&&(left<4||top<4||right>=w-4||bottom>=h-4),thin=!!box&&Math.min(box[2],box[3])/Math.max(box[2],box[3])<.22;
 return {schema:'noncircular-visual-experiment/1',input_gray_sha256:createHash('sha256').update(gray).digest('hex'),coordinate_space:'input_raster_pixels',box,support_pixels:n,clipped,view:'UNKNOWN',alternatives:thin?['edge_candidate','detail_candidate','unrelated_line']:clipped?['detail_candidate','partial_disk_candidate','background']:['UNKNOWN'],text_observations:[],ocr_enabled:false,semantic_classification_verified:false,coverage:'unknown',pixel_suppression_allowed:false,identity:null,valuation_allowed:false,passport_issuance_allowed:false,decision:'BLOCKED'};
}
