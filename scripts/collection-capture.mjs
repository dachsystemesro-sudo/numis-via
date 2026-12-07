// Capture annotations are collector statements, never recognition evidence.
export const CAPTURE_VIEWS=[
 ['national_full','Národná strana','Celá národná strana kolmo zhora, celý obvod, bez odlesku.'],
 ['common_full','Spoločná strana','Celá spoločná strana vrátane nominálu a celého obvodu.'],
 ['year_detail','Letopočet','Samostatné makro všetkých číslic letopočtu; nič neodhadujte.'],
 ['symbols_detail','Motív a symboly','Ostré makro hlavného motívu, štátneho znaku a drobných symbolov.'],
 ['mint_mark_detail','Mincovná značka','Makro oblasti mincovnej značky. Neprítomnosť musí doložiť overená referencia.'],
 ['engraver_mark_detail','Značka autora','Makro podpisu alebo monogramu autora. Nečitateľný znak neprepisujte podľa očakávania.'],
 ['edge','Hrana','Fotografia hrany pri šikmom svetle; celý obvod podľa potreby v ďalších záberoch.'],
 ['additional_detail','Doplnkový detail','Ďalší rozhodujúci detail, prípadne ďalšia časť hrany.']
].map(([role,label,instruction])=>({role,label,instruction,required:role!=='additional_detail'}));

export function captureCoverage(card){
 const views=CAPTURE_VIEWS.map(view=>{
  const photos=card.images.filter(p=>p.roles.includes(view.role));
  const accepted=photos.filter(p=>p.readability==='readable'&&p.captured_at&&Number.isFinite(Date.parse(p.captured_at)));
  return {...view,photo_ids:photos.map(p=>p.id),status:accepted.length?'collector_reviewed':photos.length?'review_needed':'missing',
   // A photograph of the edge does not establish coverage of its circumference.
   semantic_verification:false};
 });
 const missing=views.filter(v=>v.required&&v.status!=='collector_reviewed');
 return {profile:'conservative-sk-eurocents/1',views,missing:missing.map(v=>v.role),collector_capture_complete:missing.length===0,
  all_decisive_details_verified:false,notes:['Roly a čitateľnosť potvrdzuje používateľ; nejde o overenie obsahu, identity ani úplnosti hrany.','Nevyužiteľnosť značky sa nesmie vyhlásiť bez overenej typovej referencie.']};
}
