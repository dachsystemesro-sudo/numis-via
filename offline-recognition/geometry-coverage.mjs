import {sha256} from './asset-integrity.mjs';
import {mappedRegion} from './surface-transforms.mjs';
const hash=v=>sha256(Buffer.from(JSON.stringify(v)));
// Positions of already located, quota-discarded candidates, WITHOUT text or
// glyph scores. No additional segmentation/recognition is performed. <=128
// coordinate tuples per derivative; retained semantic group limit stays 128.
export function geometryCoverage(g,quota,binding){
 if(!Array.isArray(g.words)||g.words.length>128||!Number.isInteger(quota)||quota<0||quota>g.words.length)throw Error('geometry_coverage_input_invalid');
 const regions=g.words.slice(quota).map(w=>w.region);
 const body={schema:'geometry-omissions/1',diagnostic_only:true,known_omitted_count:regions.length,regions,regions_sha256:hash(regions),binding_sha256:hash(binding),candidate_scan_complete:g.status==='complete',unknown_coverage:g.status!=='complete',coverage:g.status!=='complete'?'unknown':regions.length?'located_omissions':'no_known_omissions',max_regions:128,coordinate_space:'derivative_normalized_xywh',text_included:false};
 return {...body,sha256:hash(body)};
}
export function validateGeometryCoverage(g,binding){
 const d=g.spatial_diagnostics;
 const keys=['schema','diagnostic_only','known_omitted_count','regions','regions_sha256','binding_sha256','candidate_scan_complete','unknown_coverage','coverage','max_regions','coordinate_space','text_included','sha256'];
 if(!d||Object.keys(d).sort().join()!==keys.sort().join()||d.max_regions!==128||d.coordinate_space!=='derivative_normalized_xywh')throw Error('geometry_coverage_integrity_failed');
 if(!d||d.schema!=='geometry-omissions/1'||d.diagnostic_only!==true||d.text_included!==false||!Array.isArray(d.regions)||d.regions.length>128||!Number.isInteger(g.word_count)||g.word_count<g.words.length||g.word_count>128||d.regions.length!==g.word_count-g.words.length||d.known_omitted_count!==d.regions.length||d.binding_sha256!==hash(binding)||d.regions_sha256!==hash(d.regions)||d.unknown_coverage!==(g.algorithm_status!=='complete')||d.candidate_scan_complete!==(g.algorithm_status==='complete')||d.coverage!==(d.unknown_coverage?'unknown':d.regions.length?'located_omissions':'no_known_omissions'))throw Error('geometry_coverage_integrity_failed');
 const {sha256:stored,...body}=d;if(stored!==hash(body))throw Error('geometry_coverage_integrity_failed');
 for(const r of d.regions)mappedRegion(r,binding);
 if((d.unknown_coverage||d.regions.length)&& (g.status!=='incomplete'||g.coverage_complete!==false))throw Error('geometry_coverage_integrity_failed');return true;
}
