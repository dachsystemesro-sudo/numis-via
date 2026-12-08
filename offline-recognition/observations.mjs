import {createHash} from 'node:crypto';
const unique=items=>[...new Set(items)];
export const OCR_WORD_LIMIT=128;
export const OCR_TSV_BYTES=2*1024*1024;
const digest=b=>createHash('sha256').update(b).digest('hex');
export function boundedRaw(text,limit=64*1024){
 if(typeof text!=='string')throw Error('ocr_output_invalid');
 const bytes=Buffer.from(text),cut=Math.min(bytes.length,limit);
 // Never end a diagnostic prefix halfway through a UTF-8 code point.
 let end=cut;while(end>0&&end<bytes.length&&(bytes[end]&0xc0)===0x80)end--;
 const prefix=bytes.subarray(0,end);
 return {sha256:digest(bytes),bytes:bytes.length,prefix:prefix.toString('utf8'),prefix_sha256:digest(prefix),prefix_bytes:prefix.length,complete:prefix.length===bytes.length};
}
export function parseTsv(tsv,width,height){
 if(typeof tsv!=='string'||Buffer.byteLength(tsv)>OCR_TSV_BYTES)throw Error('ocr_output_limit');
 if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||width>1600||height>1600)throw Error('ocr_region_invalid');
 const rows=tsv.split('\n');
 const header='level\tpage_num\tblock_num\tpar_num\tline_num\tword_num\tleft\ttop\twidth\theight\tconf\ttext';
 // Tesseract.js supplies headerless TSV; standard exported TSV has a header.
 if(rows[0]?.trim()===header)rows.shift();
 else if(!/^[1-5]\t/.test(rows[0]??''))throw Error('ocr_tsv_header_invalid');
 const words=[];let count=0;
 for(const row of rows){
  if(!row.trim())continue;const c=row.split('\t');if(!/^[1-5]$/.test(c[0]))throw Error('ocr_tsv_row_invalid');if(c[0]!=='5')continue;
  const [x,y,w,h,score]=c.slice(6,11).map(Number),text=c.slice(11).join('\t').trim().normalize('NFC');
  if(!text)continue;
  if(text.length>80)throw Error('ocr_text_limit');
  // Validate the entire bounded TSV, including every omitted word. A corrupt
  // tail must not be hidden behind a valid diagnostic prefix.
  if(c.length<12||![x,y,w,h].every(Number.isInteger)||!Number.isFinite(score)||score< -1||score>100||x<0||y<0||w<1||h<1||x+w>width||y+h>height)throw Error('ocr_region_invalid');
  count++;
  if(words.length<OCR_WORD_LIMIT)words.push({text,score,box:{x,y,width:w,height:h},region:[x/width,y/height,w/width,h/height],line:c.slice(1,5).join('-'),status:score>=80?'tentative':'uncertain'});
 }
 const complete=count<=OCR_WORD_LIMIT;
 return {words,status:complete?'complete':'partial',reason:complete?null:'ocr_word_limit',coverage_complete:complete,word_limit:OCR_WORD_LIMIT,word_count:count,retained_word_count:words.length,discarded_word_count:count-words.length,raw_tsv:boundedRaw(tsv)};
}
export function summarize(words,opponentWords,quality,{geometryComplete=true,ocrComplete=true,localizationComplete=true}={}){
 const evidenceComplete=geometryComplete&&ocrComplete&&localizationComplete;
 const conflicts=[],eligible=words.filter(w=>quality.usable&&w.status==='tentative');
 const supported=evidenceComplete?eligible.filter(w=>w.verifier?.text===w.text.toUpperCase()):[];
 const years=unique(eligible.filter(w=>/^\d{4}$/.test(w.text)).map(w=>w.text));
 const opponentYears=unique(opponentWords.filter(w=>w.score>=80&&/^\d{4}$/.test(w.text)).map(w=>w.text));
 if(years.length>1)conflicts.push({code:'multiple_visible_years',values:years});
 if(opponentYears.some(y=>!years.includes(y))||years.some(y=>opponentYears.length&&!opponentYears.includes(y)))conflicts.push({code:'same_engine_opponent_disagrees_on_year',values:unique([...years,...opponentYears])});
 const mismatch=eligible.filter(w=>w.verifier?.text&&w.verifier.text!==w.text.toUpperCase());
 for(const w of mismatch)conflicts.push({code:'algorithm_text_disagreement',region:w.region,values:[w.text,w.verifier.text]});
 const units=eligible.filter(w=>/^CENTS?$/i.test(w.text));
 const denominations=[];
 for(const number of eligible.filter(w=>/^[125]$/.test(w.text)))for(const unit of units){
  const a=number.box,b=unit.box;
  if(Math.abs((a.y+a.height/2)-(b.y+b.height/2))<Math.max(a.height,b.height)*.6&&b.x>=a.x+a.width&&b.x-a.x-a.width<Math.max(a.height,b.height)*3)denominations.push(number.text+' cent');
 }
 const denom=unique(denominations);if(denom.length>1)conflicts.push({code:'multiple_visible_denominations',values:denom});
 const warnings=eligible.filter(w=>/^(COPY|FAKE|REPLICA|SLOVENIJA)$/i.test(w.text));
 if(warnings.length)conflicts.push({code:'misleading_or_non_target_text',values:unique(warnings.map(w=>w.text))});
 const year=years.length===1&&supported.some(w=>w.text===years[0])&&!conflicts.some(c=>/year|disagreement/.test(c.code))?years[0]:null;
 const denomination=denom.length===1&&supported.some(w=>w.text+' cent'===denom[0])&&supported.some(w=>/^CENTS?$/i.test(w.text))&&!conflicts.length?denom[0]:null;
 return {
  observations:{year:{value:year,alternatives:years,status:year?'tentative_agreement':'uncertain'},denomination:{value:denomination,alternatives:denom,status:denomination?'tentative_agreement':'uncertain'},
   text:words.map(w=>({text:w.text,region:w.region,status:evidenceComplete&&quality.usable?w.status:'uncertain',corroborated:evidenceComplete&&quality.usable&&w.status==='tentative'&&w.verifier?.text===w.text.toUpperCase()})),
   marks:eligible.filter(w=>/^[A-Z]{1,3}$/.test(w.text)).map(w=>({literal:w.text,region:w.region,semantic_identity:null,status:'unverified_literal'})),
   motif:null,mint_mark_identity:null,engraver_mark_identity:null,edge_type:null},
  conflicts,missing_evidence:[...(!localizationComplete?['unambiguous_coin_region']:[]),...(!ocrComplete?['complete_ocr_coverage']:[]),...(!geometryComplete?['complete_geometric_verification']:[]),...(!quality.usable?['readable_image']:[]),...(!year?['unambiguous_corroborated_year']:[]),...(!denomination?['unambiguous_corroborated_denomination']:[]),'second_independent_photograph','independent_expert_review','verified_specimen_references','semantic_symbol_and_mark_evidence','edge_and_physical_measurements','independent_blind_real_photo_test'],
  identity:null,valuation_allowed:false,passport_issuance_allowed:false,accuracy:{status:'NOT_MEASURED',real_blind_test_completed:false},decision:'BLOCKED'
 };
}
