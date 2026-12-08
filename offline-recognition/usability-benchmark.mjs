import sharp from 'sharp';
import fs from 'node:fs';
import {sha256} from './asset-integrity.mjs';
import {makeContext,deriveCoinRegion} from './coin-region.mjs';
import {localizeDisk} from './coin-localizer.mjs';
import {localizeDisk as baselineDisk} from './benchmarks/pr40-localizer.mjs';
import {verifyCoinBoundary as baselineBoundary,validateCoinBoundary as validateBaselineBoundary} from './pr40-boundary-baseline.mjs';
import {selectRadialBand as baselineBand} from './pr40-polar-baseline.mjs';
import {verifyCoinBoundary,validateCoinBoundary} from './boundary-verification.mjs';
import {selectRadialBand} from './polar-planning.mjs';
import {evaluateStages,summarizeStages,groupedStages} from './usability-metrics.mjs';
import {makeUsabilityScene,usabilitySpecs} from './usability-fixtures.mjs';
export function verifyBenchmarkBaselines(){
 const pins={'benchmarks/pr40-localizer.mjs':'fdd989784dc9b3e6884a431e1f245a97c52fd29e19aff629052301776f58c855','pr40-boundary-baseline.mjs':'849c3109ca4f3b1a83d12cda77b63ce393ca1ded940176002e7380d39925f82c','pr40-polar-baseline.mjs':'9716322cd85c7a174687166f58ee95a6bd4311c9ee48eae7a440d9313836a547'};
 for(const [name,expected]of Object.entries(pins))if(sha256(Buffer.from(fs.readFileSync(new URL(name,import.meta.url),'utf8').replace(/\r\n/g,'\n')))!==expected)throw Error('benchmark_baseline_integrity_failed');return pins;
}
export async function inspectScene(scene,localizer=localizeDisk){
 const before=sha256(scene.bytes),c=await makeContext(scene.bytes),l=localizer(c.gray,c.width,c.height);let roi=null,boundary=null,band=null;
 if(l.status==='localized'){
  const legacy=localizer===baselineDisk;roi=await deriveCoinRegion(scene.bytes,await sharp(scene.bytes).metadata(),c,l,{boundaryProbe:true});boundary=(legacy?baselineBoundary:verifyCoinBoundary)(roi.unmasked_gray,roi.working.width,roi.working.height,roi.working.derivation.mask);(legacy?validateBaselineBoundary:validateCoinBoundary)(boundary);
  // Diagnostic stage assessment, NOT permission to run OCR after a failed
  // boundary. Production surface-job retains the original strict gate order.
  band=(legacy?baselineBand:selectRadialBand)(roi.gray,roi.working.width,roi.working.height,roi.working.derivation.mask,roi.unmasked_gray);
 }
 if(before!==sha256(scene.bytes))throw Error('synthetic_source_changed');
 const metrics=evaluateStages(scene.truth,scene.support,l,roi?.working,boundary,band);
 return {input_sha256:before,localization:l,working:roi?.working??null,boundary,band,metrics,ocr_started:false,glyph_reading_started:false,identity:null,valuation_allowed:false,passport_issuance_allowed:false,decision:'BLOCKED'};
}
export async function runUsabilityBenchmark({specs=usabilitySpecs(),onScene=async()=>{},onCase=async()=>{}}={}){
 const pins=verifyBenchmarkBaselines();
 const records=[],baseline=[];
 for(const spec of specs){const scene=await makeUsabilityScene(spec);await onScene(scene);const old=await inspectScene(scene,baselineDisk),current=await inspectScene(scene),r={id:spec.id,truth:scene.truth,metrics:current.metrics};records.push(r);baseline.push({id:spec.id,truth:scene.truth,metrics:old.metrics});await onCase({scene,current,baseline:old});}
 return {schema:'coinprint-usability-benchmark/1',cases:records.length,source:'forward_synthetic_only',ocr_started:false,real_accuracy:'NOT_MEASURED',real_photos_used:false,multiphoto_runtime_implemented:false,preliminary_reading_runtime_implemented:false,baseline:{commit:'73d8afbb0a6e81b91c0ef2e40067f7a5f6c04af0',canonical_lf_source_sha256:pins,summary:summarizeStages(baseline),by_condition:groupedStages(baseline)},current:{summary:summarizeStages(records),by_condition:groupedStages(records)},records,baseline_records:baseline,limitations:['Synthetic geometry and spatial stencil coverage are measured, not OCR correctness or real phone accuracy.','Each rate records its numerator and denominator; unavailable character coverage is null, never 100 percent.','Blank disks have no expected inscription and are not failed text recognitions.','Boundary and radial diagnostics are computed separately for evaluation; a failed production boundary STILL prevents OCR.','All images are generated and encoded locally. Phone artifacts are emulated, not a held-out real-phone dataset.','No final identity acceptance exists; unsafe_gate_completion measures only premature geometric/text-region readiness.'],decision:'BLOCKED',identity:null,valuation_allowed:false,passport_issuance_allowed:false};
}
