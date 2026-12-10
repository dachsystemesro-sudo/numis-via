// Preparation-only controller. Intentionally cannot open a path or accept ZIP.
export const PLAN=Object.freeze({schema:'future-blind-controller/1',enabled:false,real_input_enabled:false,attempts:0,maximum_future_batches:1,maximum_future_photos:3,semantic_view_reader_ready:false,registration_ready:false,required_before_execution:['exact reviewed engine commit','controller SHA-256','fresh explicit real-test approval','validated view and region handling','single-use durable attempt ledger'],identity:null,valuation_allowed:false,passport_issuance_allowed:false,decision:'BLOCKED'});
export function runBlind(){throw Error('real_execution_not_enabled_or_approved');}
if(process.argv[1]?.endsWith('blind-controller.mjs'))console.log(JSON.stringify(PLAN));
