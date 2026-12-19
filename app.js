
// Elaka Report BD - local civic reporting demo
const STATUSES=['pending','progress','resolved'];
function norm(s){return (s||'').trim().toLowerCase().replace(/\s+/g,' ');}
function isDuplicate(list,cat,area){
 return list.some(r=>r.cat===cat&&norm(r.area)===norm(area)&&r.status!=='resolved');}
function filterReports(list,query,status){
 const q=norm(query);
 return list.filter(r=>(status==='all'||r.status===status)
  &&(!q||norm(r.area+' '+r.desc+' '+r.cat).includes(q)));}
function stats(list){
 const s={total:list.length,pending:0,progress:0,resolved:0};
 list.forEach(r=>{if(s[r.status]!==undefined)s[r.status]++;});return s;}
function nextStatus(s){const i=STATUSES.indexOf(s);return STATUSES[Math.min(i+1,STATUSES.length-1)];}
function validReport(cat,area,desc){return Boolean(cat&&norm(area).length>=3&&norm(desc).length>=5);}
if(typeof module!=='undefined')module.exports={isDuplicate,filterReports,stats,nextStatus,validReport,norm};
if(typeof document!=='undefined'){
 let lang=localStorage.getItem('elaka-lang')||'en';const $=id=>document.getElementById(id);
 const esc=s=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 function load(){try{return JSON.parse(localStorage.getItem('elaka-reports')||'[]');}catch(e){return[];}}
 function save(l){localStorage.setItem('elaka-reports',JSON.stringify(l));}
 function applyLang(){document.querySelectorAll('[data-en]').forEach(el=>el.textContent=el.dataset[lang]);
  $('subtitle').textContent=lang==='bn'?'এলাকার সমস্যা জানাও — রাস্তা, পানি, বিদ্যুৎ, ময়লা ও নিরাপত্তা — অবস্থা ট্র্যাক করো, ডুপ্লিকেট ধরো।':'Report local civic problems — roads, water, electricity, waste and safety — track their status, and spot duplicates. Bangla and English, offline-first.';
  localStorage.setItem('elaka-lang',lang);}
 $('langBtn').onclick=()=>{lang=lang==='en'?'bn':'en';applyLang();render();};
 $('photo').onchange=()=>{const f=$('photo').files[0];if(!f)return;
  const r=new FileReader();r.onload=()=>{$('preview').src=r.result;$('preview').hidden=false;};r.readAsDataURL(f);};
 function checkDup(){const dup=isDuplicate(load(),$('cat').value,$('area').value);
  $('dup').hidden=!dup;$('dup').textContent=lang==='bn'?'সতর্কতা: একই ধরনের রিপোর্ট এই এলাকায় আগেই আছে।':'Warning: a similar open report already exists for this area.';}
 $('area').oninput=checkDup;$('cat').onchange=checkDup;
 $('addBtn').onclick=()=>{
  if(!validReport($('cat').value,$('area').value,$('desc').value)){alert(lang==='bn'?'এলাকা ও বিবরণ ঠিকমতো দাও':'Please add a proper area and description');return;}
  const l=load();l.unshift({id:Date.now(),cat:$('cat').value,area:$('area').value.trim(),desc:$('desc').value.trim(),status:'pending',date:new Date().toISOString().slice(0,10)});
  save(l);$('area').value='';$('desc').value='';$('preview').hidden=true;checkDup();render();};
 $('search').oninput=render;$('filter').onchange=render;
 function render(){
  const all=load(),s=stats(all);
  $('stats').innerHTML='<span class="pill">Total '+s.total+'</span><span class="pill">Pending '+s.pending+'</span><span class="pill">In progress '+s.progress+'</span><span class="pill">Resolved '+s.resolved+'</span>';
  const list=filterReports(all,$('search').value,$('filter').value);
  $('list').innerHTML=list.length?list.map(r=>'<div class="item"><strong>'+esc(r.cat)+'</strong> · '+esc(r.area)
   +'<br><span class="muted">'+esc(r.desc)+' · '+r.date+' · '+r.status+'</span>'
   +(r.status!=='resolved'?' <button type="button" data-next="'+r.id+'">'+(lang==='bn'?'পরের অবস্থা':'Next status')+'</button>':'')
   +' <button type="button" data-del="'+r.id+'">✕</button></div>').join('')
   :'<p class="muted">'+(lang==='bn'?'কোনো রিপোর্ট নেই।':'No reports found.')+'</p>';
  document.querySelectorAll('[data-next]').forEach(b=>b.onclick=()=>{const l=load();const r=l.find(x=>x.id==b.dataset.next);if(r)r.status=nextStatus(r.status);save(l);render();});
  document.querySelectorAll('[data-del]').forEach(b=>b.onclick=()=>{save(load().filter(x=>x.id!=b.dataset.del));render();});}
 applyLang();render();
}
