const unique=items=>[...new Set(items)];
export function parseTsv(tsv,width,height){
 if(typeof tsv!=='string'||tsv.length>2*1024*1024)throw Error('ocr_output_limit');
 const words=[];
 for(const row of tsv.split('\n').slice(1)){
  const c=row.split('\t');if(c[0]!=='5')continue;
  const [x,y,w,h,score]=c.slice(6,11).map(Number),text=c.slice(11).join('\t').trim().normalize('NFC');
  if(!text)continue;
  if(words.length>=128)throw Error('ocr_word_limit');
  if(text.length>80)throw Error('ocr_text_limit');
  if(![x,y,w,h,score].every(Number.isFinite)||x<0||y<0||w<1||h<1||x+w>width||y+h>height)throw Error('ocr_region_invalid');
  words.push({text,score,box:{x,y,width:w,height:h},region:[x/width,y/height,w/width,h/height],line:c.slice(1,5).join('-'),status:score>=80?'tentative':'uncertain'});
 }
 return words;
}
export function summarize(words,opponentWords,quality,{geometryComplete=true}={}){
 const conflicts=[],eligible=words.filter(w=>quality.usable&&w.status==='tentative');
 const supported=geometryComplete?eligible.filter(w=>w.verifier?.text===w.text.toUpperCase()):[];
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
   text:words.map(w=>({text:w.text,region:w.region,status:quality.usable?w.status:'uncertain',corroborated:geometryComplete&&quality.usable&&w.status==='tentative'&&w.verifier?.text===w.text.toUpperCase()})),
   marks:eligible.filter(w=>/^[A-Z]{1,3}$/.test(w.text)).map(w=>({literal:w.text,region:w.region,semantic_identity:null,status:'unverified_literal'})),
   motif:null,mint_mark_identity:null,engraver_mark_identity:null,edge_type:null},
  conflicts,missing_evidence:[...(!geometryComplete?['complete_geometric_verification']:[]),...(!quality.usable?['readable_image']:[]),...(!year?['unambiguous_corroborated_year']:[]),...(!denomination?['unambiguous_corroborated_denomination']:[]),'second_independent_photograph','independent_expert_review','verified_specimen_references','semantic_symbol_and_mark_evidence','edge_and_physical_measurements','independent_blind_real_photo_test'],
  identity:null,valuation_allowed:false,passport_issuance_allowed:false,accuracy:{status:'NOT_MEASURED',real_blind_test_completed:false},decision:'BLOCKED'
 };
}
