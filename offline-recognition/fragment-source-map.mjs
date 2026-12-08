import {sha256} from './asset-integrity.mjs';
import {sourceRegions} from './coin-region.mjs';
// Small-fragment boxes are affine ROI boxes, unlike polar OCR sectors.
export function fragmentSourceMap(coverage,working,orientation,originalSHA){
 const f=coverage?.small_boundary_fragment;if(!f)return null;
 const body={schema:'boundary-fragment-source-map/1',original_sha256:originalSHA,frame_sha256:working.sha256,unmasked_gray_sha256:working.unmasked_grayscale_sha256,coverage_sha256:coverage.sha256,fragment_sha256:f.sha256,roi_region:f.region,roi_source_region:working.source_region,exif_orientation:orientation,...sourceRegions(f.region,working,orientation),interpretation:'diagnostic_region_not_confirmed_text'};
 return {...body,sha256:sha256(Buffer.from(JSON.stringify(body)))};
}
