/* Sluttkontroll (FAT) – Reglo AS – flere skjemaer (forms.js)
   Bygget på samme mal som «Årskontroll Wall-Man» (Roy-Henning), tilpasset sluttkontroll før levering.
   Kontrollpunkter: FAT_WM_Norsk + endringer avtalt i ChatGPT-overlevering (belastningsprøver) + ID20-punkter (FORELØPIG). */
'use strict';
const SKJEMA_VER = 'digital prototyp v0.9.1 (14.12.2026) – IKKE GODKJENT SKJEMA';
/* Skjemaene ligger i forms.js (FORMS) */
const FORM=s=>{const x=s||state;const id=(x&&x.formId)||'wallman';return FORMS.find(f=>f.id===id)||FORMS[0]};
const SECS=s=>FORM(s).sections;
const ALLI=s=>SECS(s).flatMap(sec=>sec.items.map(it=>Object.assign({sec},it)));
const ITEM=nr=>ALLI().find(i=>i.nr===nr);
const lastAvviker=s=>{const f=FORM(s),n=num((s||state).meta.nyttelast);return !!(f.defLast&&n!=null&&n!==f.defLast)};

/* ---------- helpers ---------- */
const $=(s,r=document)=>r.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const pad=n=>String(n).padStart(2,'0');
const today=()=>{const d=new Date();return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())};
const fmtDate=v=>{const m=/^(\d{4})-(\d{2})-(\d{2})/.exec(v||'');return m?`${m[3]}.${m[2]}.${m[1]}`:(v||'')};
const fmtTime=v=>{if(!v)return'';const d=new Date(v);return fmtDate(v)+' '+pad(d.getHours())+':'+pad(d.getMinutes())};
const num=v=>{const n=parseFloat(String(v??'').replace(',','.'));return isFinite(n)?n:null};
const fmtNum=n=>String(Math.round(n*10)/10).replace('.',',');
const newId=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const clone=o=>JSON.parse(JSON.stringify(o));
let toastT;function toast(msg){const t=$('#toast');t.textContent=msg;t.hidden=false;clearTimeout(toastT);toastT=setTimeout(()=>t.hidden=true,3600)}
const ls={get(k,d){try{const v=localStorage.getItem(k);return v==null?d:JSON.parse(v)}catch(e){return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v));return true}catch(e){return false}}};

/* ---------- bilder i IndexedDB (localStorage er for lite til bilder) ---------- */
const IDB=(()=>{let dbp=null;const open=()=>dbp||(dbp=new Promise((res,rej)=>{const r=indexedDB.open('wm-fat-photos',1);r.onupgradeneeded=()=>r.result.createObjectStore('p');r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)}));
  const tx=(mode,fn)=>open().then(db=>new Promise((res,rej)=>{const t=db.transaction('p',mode);const st=t.objectStore('p');const out=fn(st);t.oncomplete=()=>res(out&&out.result!==undefined?out.result:out);t.onerror=()=>rej(t.error)}));
  return{put:(k,v)=>tx('readwrite',s=>{s.put(v,k)}),get:k=>tx('readonly',s=>s.get(k)),del:k=>tx('readwrite',s=>{s.delete(k)})}})();
const photoCache={};
async function photoData(id){if(photoCache[id])return photoCache[id];const v=await IDB.get(id);if(v)photoCache[id]=v;return v}
function shrink(file,max=1600){return new Promise((res,rej)=>{const url=URL.createObjectURL(file);const im=new Image();
  im.onload=()=>{const k=Math.min(1,max/Math.max(im.naturalWidth,im.naturalHeight));const c=document.createElement('canvas');c.width=Math.round(im.naturalWidth*k);c.height=Math.round(im.naturalHeight*k);
    const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(im,0,0,c.width,c.height);URL.revokeObjectURL(url);res({src:c.toDataURL('image/jpeg',0.78),w:c.width,h:c.height})};
  im.onerror=()=>{URL.revokeObjectURL(url);rej(new Error('Kunne ikke lese bildet'))};im.src=url})}

/* ---------- records (lagret på enheten) ---------- */
const REC_KEY='wm-fat-records-v1',CUR_KEY='wm-fat-current-v1';
function blank(fid){fid=fid||'wallman';const f=FORMS.find(x=>x.id===fid)||FORMS[0];const meta={dato:today(),lastBegrunnelse:''};
  f.head.forEach(h=>{if(!(h.k in meta))meta[h.k]=''});if(f.defLast)meta.nyttelast=String(f.defLast);
  return{id:newId(),formId:f.id,createdAt:new Date().toISOString(),rev:1,meta,na:{},items:{},merknad:'',frigitt:'',
  sig1:{navn:'',dato:today(),img:''},sig2:{navn:'',dato:'',img:''}}}
let records=ls.get(REC_KEY,{});
Object.values(records).forEach(r=>{if(!r.formId)r.formId='wallman';if(r.formId==='wallman'&&Object.keys(r.items||{}).some(k=>k.includes('.')))r.formId='wallman_v05'});
const curRec=records[ls.get(CUR_KEY,'')];
let picking=!curRec;
let state=curRec?Object.assign(blank(curRec.formId),clone(curRec)):blank();
const hasContent=s=>{const b=blank(s.formId).meta;
  return Object.keys(s.meta).some(k=>k!=='dato'&&String(s.meta[k]||'')!==String(b[k]||''))
    ||Object.values(s.items).some(v=>v&&(v.s||v.c||v.v||v.r||v.last||(v.photos||[]).length))
    ||Object.values(s.na).some(Boolean)||!!s.merknad||!!(s.sig1&&s.sig1.img)||!!(s.sig2&&s.sig2.img)||!!s.final};
function persistRecords(){if(!ls.set(REC_KEY,records))toast('Lagringsplassen er full. Slett gamle kontroller under «Lagrede».')}
let saveT;
function saveState(){clearTimeout(saveT);saveT=setTimeout(saveNow,350)}
function saveNow(){clearTimeout(saveT);if(!hasContent(state))return;state.updatedAt=new Date().toISOString();records[state.id]=clone(state);persistRecords();ls.set(CUR_KEY,state.id);updateCount();if(!$('#list').hidden)renderList()}
function getPath(p){return p.split('.').reduce((a,k)=>a==null?a:a[k],state)}
function setPath(p,v){const ks=p.split('.');let a=state;for(let i=0;i<ks.length-1;i++){if(a[ks[i]]==null)a[ks[i]]={};a=a[ks[i]]}a[ks[ks.length-1]]=v}
function touched(){if(state.final)return;saveState()}
const iv=nr=>state.items[nr]||(state.items[nr]={});
let sel=new Set(),shown=[];

/* ---------- vurderinger ---------- */
const nominell=s=>num((s||state).meta.nyttelast);
function measureAuto(it,v){const m=it.measure;if(!m)return null;const n=num(v);if(n==null)return null;
  if(m.tol!=null&&m.nom!=null)return Math.abs(n-m.nom)<=m.tol?'ja':'nei';
  if(m.min!=null||m.max!=null||m.gt!=null)return (m.min==null||n>=m.min)&&(m.gt==null||n>m.gt)&&(m.max==null||n<=m.max)?'ja':'nei';
  if(m.record)return 'ja';return null}
const measureManual=m=>!(m.tol!=null&&m.nom!=null)&&m.min==null&&m.max==null&&m.gt==null&&!m.record;
function measureText(m){const u=m.unit;if(m.record)return 'Registreres – ingen grense';if(m.tol!=null&&m.nom!=null)return `Krav: ${m.nom} ± ${m.tol} ${u} (${m.nom-m.tol}–${m.nom+m.tol} ${u})`;
  if(m.gt!=null&&m.max!=null)return `Krav: over ${m.gt} og høyst ${m.max} ${u}`;if(m.gt!=null)return `Krav: over ${m.gt} ${u}`;
  if(m.min!=null&&m.max!=null)return `Krav: ${m.min}–${m.max} ${u}`;if(m.max!=null)return `Krav: maks ${m.max} ${u}`;if(m.min!=null)return `Krav: min. ${m.min} ${u}`;
  return `Nominelt ${m.nom} ${u}. Toleranse ikke fastsatt – vurder og merk manuelt`}
const measureHint=(it,v)=>{const a=measureAuto(it,v);return esc(measureText(it.measure))+(a&&!it.measure.record?` · <b class="${a}">${a==='ja'?'innenfor':'UTENFOR'}</b>`:'')};
/* rekkefølge: et seq-punkt kan besvares først når forrige seq-punkt i skjemaet er besvart */
function seqPrev(it,s){s=s||state;if(!it.seq)return null;const seqs=ALLI(s).filter(i=>i.seq);const i=seqs.findIndex(x=>x.nr===it.nr);return i>0?seqs[i-1]:null}
function seqBlocked(it,s){s=s||state;const p=seqPrev(it,s);return !!(p&&!((s.items[p.nr]||{}).s))}
const photosOf=(nr,slot,s)=>(((s||state).items[nr]||{}).photos||[]).filter(p=>!slot||p.slot===slot);
const slotsFilled=(it,s)=>(it.photoSlots||[]).every(sl=>photosOf(it.nr,sl.k,s).length>0);
function loadHint(it,s){s=s||state;const L=it.load;if(!L)return'';const nl=nominell(s);
  if(L.factor){return nl?`Veiledende: ${fmtNum(L.factor)} × ${fmtNum(nl)} kg = ${fmtNum(L.factor*nl)} kg (FORELØPIG, ikke fastsatt)`:'Velg nominell nyttelast øverst for veiledende last'}
  if(L.skjema){const b=FORM(s).baseLast;return b&&nl&&nl!==b?`Skjemaets ${L.skjema} kg er satt for ${b} kg nyttelast. Denne maskinen: ${fmtNum(nl)} kg – avklar prøvelast med Teknisk`:`Skjema: ${L.skjema} kg`}
  return''}
const loadWarn=(it,s)=>{const b=FORM(s).baseLast;return !!(it.load&&it.load.skjema&&b&&nominell(s)&&nominell(s)!==b)};
function stats(s){let tot=0,done=0;const nei=[];
  SECS(s).forEach(sec=>{if(s.na[sec.nr])return;sec.items.forEach(it=>{tot++;const v=s.items[it.nr];if(v&&v.s){done++;if(v.s==='nei')nei.push(it)}})});return{tot,done,nei}}
function problems(s){const p=[];const m=s.meta;
  const F=FORM(s);
  F.head.forEach(h=>{if(h.req&&!String(m[h.k]||'').trim())p.push(`${h.l} mangler`)});
  if(lastAvviker(s)&&!String(m.lastBegrunnelse||'').trim())p.push(`Nyttelast ${m.nyttelast} kg avviker fra standard for ${F.navn} (${F.defLast} kg) – begrunnelse mangler`);
  SECS(s).forEach(sec=>{if(s.na[sec.nr])return;sec.items.forEach(it=>{const v=s.items[it.nr]||{};
    if(!v.s&&it.photoSlots){it.photoSlots.forEach(sl=>{if(!photosOf(it.nr,sl.k,s).length)p.push(`${it.nr}: bilde mangler – ${sl.l.toLowerCase()}`)});return}
    if(!v.s){p.push(it.valueOnly?`${it.nr}: ${((it.measure&&it.measure.label)||'verdi').toLowerCase()} mangler`:`${it.nr}: ikke besvart`);return}
    if(v.s==='nei'&&!String(v.c||'').trim())p.push(`${it.nr}: NEI krever avviksbeskrivelse`);
    if(v.s==='ir'&&!String(v.c||'').trim()&&(it.photo||it.load||it.measure||it.mf))p.push(`${it.nr}: I/R krever begrunnelse`);
    if(v.s==='ja'&&it.photo&&!(v.photos||[]).length)p.push(`${it.nr}: bilde mangler`);
    if(it.photoSlots)it.photoSlots.forEach(sl=>{if(!photosOf(it.nr,sl.k,s).length)p.push(`${it.nr}: bilde mangler – ${sl.l.toLowerCase()}`)});
    if(v.s==='ja'&&it.measure&&num(v.v)==null)p.push(`${it.nr}: måleverdi mangler`);
    if(v.s==='ja'&&it.load&&num(v.last)==null)p.push(`${it.nr}: faktisk prøvelast mangler`);
    if(v.s==='ja'&&it.read&&!String(v.r||'').trim())p.push(`${it.nr}: ${(it.read.label||'verdi').toLowerCase()} mangler`)})});
  const {nei}=stats(s);
  if(!F.nofrigiv){if(!s.frigitt)p.push('Frigivelse (JA/NEI) er ikke valgt');
    if(s.frigitt==='JA'&&nei.length)p.push(`Kan ikke signeres som godkjent: ${nei.length} punkt står på NEI eller utenfor grensen (${nei.map(i=>i.nr).join(', ')}) – velg NEI`)}
  F.sigs.forEach(([k,t])=>{if(!s[k]||!s[k].navn||!s[k].img)p.push(`${t}: navn eller signatur mangler`)});
  return p}

/* ---------- rendering ---------- */
const PEN='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>';
const CAM='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>';
function field(label,path,type='text',opts={}){
  return `<label class="f${opts.wide?' wide':''}"><span>${label}${opts.req?' <b class="req">*</b>':''}</span><input id="f-${path.replace(/\./g,'-')}" data-path="${path}" type="${type}" value="${esc(getPath(path))}" ${opts.attrs||''}></label>`}
function seg(path,opts){const v=getPath(path)||'';
  return `<div class="seg" data-path="${path}" role="group">${opts.map(o=>`<button type="button" data-v="${esc(o)}" aria-pressed="${v===o}">${esc(o)}</button>`).join('')}</div>`}
function photoStrip(it){const ph=(state.items[it.nr]||{}).photos||[];const sl=k=>((it.photoSlots||[]).find(x=>x.k===k)||{}).l;
  return `<div class="thumbs" data-thumbs="${it.nr}">${ph.map(p=>`<span class="th" data-pid="${p.id}"><img alt="Bilde ${it.nr}" data-src="${p.id}">${p.slot?`<i class="thl">${esc(sl(p.slot)||'')}</i>`:''}<button type="button" class="thdel" aria-label="Slett bilde">×</button></span>`).join('')}</div>`}
function camBtn(it,slot){const n=photosOf(it.nr,slot&&slot.k).length;
  return `<label class="pbtn${n?' has':''}${slot?' slot':''}" aria-label="Ta eller velg bilde${slot?': '+esc(slot.l):''} for ${it.nr}">${CAM}${slot?`<span class="pl">${esc(slot.l)}</span>`:''}<span class="pc">${n||''}</span><input type="file" accept="image/*" data-photo="${it.nr}" ${slot?`data-slot="${slot.k}"`:''} hidden></label>`}
function itemHTML(it){
  const v=state.items[it.nr]||{};const showC=!!v.c||v.s==='nei';const F=FORM();const blk=seqBlocked(it);
  const b=(s,t,c)=>`<button type="button" class="st ${c}" data-s="${s}" aria-pressed="${v.s===s}" ${blk?'disabled':''}>${t}</button>`;
  const tags=(it.safety?'<span class="tag safe">Sikkerhet</span>':'')+(it.prelim?'<span class="tag pre">FORELØPIG</span>':'')+(it.mf?'<span class="tag mf">MF</span>':'')+(it.photo||it.photoSlots?'<span class="tag">Bilde påkrevd</span>':'')+(blk?`<span class="tag wait">Etter punkt ${esc(seqPrev(it).nr)}</span>`:'');
  const irBtn=(!F.noIR||it.ir)?b('ir',it.ir&&F.noIR?'I/A':'I/R','st-ia'):'';
  const stat=it.valueOnly?`<span class="vstat s-${v.s||'none'}">${v.s==='ja'?(it.measure&&it.measure.record?'Registrert':'Godkjent'):v.s==='nei'?'Ikke godkjent':'Fyll inn verdi'}</span>`:'';
  let extra='';
  if(it.measure){const m=it.measure;
    extra+=`<div class="xrow"><label class="mini"><span>${esc(m.label||'Måleverdi')}</span><span class="unit"><input data-val="${it.nr}" data-k="v" type="text" inputmode="decimal" value="${esc(v.v)}" ${blk?'disabled':''}><em>${m.unit}</em></span></label>
      <span class="xhint ${measureManual(m)?'warn':''}">${measureHint(it,v.v)}</span></div>`}
  if(it.read){const r=it.read;
    extra+=`<div class="xrow"><label class="mini${r.text?' wide':''}"><span>${esc(r.label||'Avlest')}</span>${r.text?`<input data-val="${it.nr}" data-k="r" type="text" value="${esc(v.r)}">`:`<span class="unit"><input data-val="${it.nr}" data-k="r" type="text" inputmode="decimal" value="${esc(v.r)}"><em>${esc(r.unit||'')}</em></span>`}</label>
      ${r.hint?`<span class="xhint">${esc(r.hint)}</span>`:''}</div>`}
  if(it.lastskilt){extra+=`<div class="xrow"><span class="xhint" data-ls="1">${state.meta.nyttelast?`Forventet maks last på skiltet: <b>${esc(state.meta.nyttelast)} kg</b>`:'Fyll inn nominell nyttelast øverst'}</span></div>`}
  if(it.load){extra+=`<div class="xrow"><label class="mini"><span>Faktisk prøvelast</span><span class="unit"><input data-val="${it.nr}" data-k="last" type="text" inputmode="decimal" value="${esc(v.last)}"><em>kg</em></span></label>
      <span class="xhint${loadWarn(it)?' warn':''}" data-lh="${it.nr}">${esc(loadHint(it))}</span></div>`}
  return `<div class="item s-${v.s||'none'}" data-nr="${it.nr}"><span class="nr">${it.nr}</span><span class="lbl">${esc(it.text)}${tags?`<span class="tags">${tags}</span>`:''}</span>
    ${it.photoSlots?`<div class="slots">${it.photoSlots.map(sl=>camBtn(it,sl)).join('')}</div>`:''}
    <div class="acts${blk?' blk':''}">${it.photo?camBtn(it):''}${it.valueOnly?stat:b('ja','JA','st-ok')+b('nei','NEI','st-avvik')+irBtn}<button type="button" class="cbtn${v.c?' has':''}" aria-label="Kommentar til ${it.nr}" aria-expanded="${showC}">${PEN}</button></div>
    ${extra?`<div class="xtra">${extra}</div>`:''}
    ${it.img?`<details class="ref"><summary>Vis illustrasjon</summary><img src="${it.img}" alt="Illustrasjon ${it.nr}"></details>`:''}
    ${it.ir&&it.irHint?`<p class="xhint irh">${esc(it.irHint)}</p>`:''}
    ${it.photo||it.photoSlots?photoStrip(it):''}
    <textarea class="cmt" data-comment="${it.nr}" rows="2" placeholder="${v.s==='nei'?'Beskriv avviket (påkrevd)':'Kommentar til '+it.nr}" ${showC?'':'hidden'}>${esc(v.c)}</textarea></div>`}
function sectionHTML(sec){const na=!!state.na[sec.nr];
  return `<section class="sec${na?' is-na':''}${sec.prelim?' prelim':''}" data-sec="${sec.nr}"><header class="sec-h"><span class="sec-nr">${sec.nr}</span><h2>${sec.title}${sec.prelim?' <span class="tag pre">FORELØPIG</span>':''}</h2>
    <span class="sec-count" data-count="${sec.nr}"></span><div class="sec-tools">${sec.optional?`<button type="button" class="chip na-toggle" aria-pressed="${na}">Ikke utført</button>`:''}</div></header>
    ${sec.note?`<p class="secnote">${esc(sec.note)}</p>`:''}
    <div class="sec-body">${sec.items.map(itemHTML).join('')}</div></section>`}
function sigHTML(k,title){const n=k.slice(3);
  return `<div class="sigcol"><h3>${title}</h3><div class="grid">${field('Navn',k+'.navn','text',{req:1})}${field('Dato',k+'.dato','date')}</div>
    <div class="sigbox"><canvas id="${k}" data-sig="${k}" aria-label="Signaturfelt ${n}"></canvas><div class="sigline"></div><span class="sigl">Signer med fingeren</span><button type="button" class="chip sigclr" data-clr="${k}">Tøm</button></div></div>`}
function headHTML(){const F=FORM();return F.head.map(h=>{const p='meta.'+h.k,req=h.req?' <b class="req">*</b>':'';
  if(h.k==='nyttelast'){return `<label class="f"><span>${esc(h.l)}${req}</span><span class="unit"><input data-path="${p}" type="text" inputmode="decimal" value="${esc(state.meta.nyttelast)}"><em>kg</em></span><span class="xhint">${F.defLast?`Standard for ${esc(F.navn)}: ${F.defLast} kg`:'Fyll inn iht. ordre/typeskilt'}</span></label>
    <label class="f" id="lastBegr" ${lastAvviker()?'':'hidden'}><span>Begrunnelse for avvikende nyttelast <b class="req">*</b></span><input data-path="meta.lastBegrunnelse" type="text" placeholder="F.eks. spesialversjon iht. ordre" value="${esc(state.meta.lastBegrunnelse)}"></label>`}
  if(h.seg)return `<div class="f${h.seg.length>2?' wide':''}"><span class="lbl-s">${esc(h.l)}${req}</span>${seg(p,h.seg)}</div>`;
  if(h.area)return `<label class="f wide"><span>${esc(h.l)}${req}</span><textarea data-path="${p}" rows="2">${esc(state.meta[h.k])}</textarea></label>`;
  if(h.unit)return `<label class="f"><span>${esc(h.l)}${req}</span><span class="unit"><input data-path="${p}" type="text" inputmode="decimal" value="${esc(state.meta[h.k])}"><em>${esc(h.unit)}</em></span></label>`;
  return field(esc(h.l),p,h.type||'text',{req:h.req,wide:h.wide,attrs:h.num?'inputmode="numeric"':''})}).join('')}
function pickerHTML(){const kats=[...new Set(FORMS.filter(f=>!f.hidden).map(f=>f.kat))];
  return `<div class="picker"><p class="note" style="margin:0 0 6px">Velg skjema for ny kontroll</p>${kats.map(k=>`<h2 class="pk">${esc(k)}</h2><div class="pgrid">${FORMS.filter(f=>f.kat===k&&!f.hidden).map(f=>`<button type="button" class="pcard" data-form="${f.id}"><b>${esc(f.navn)}</b></button>`).join('')}</div>`).join('')}</div>`}
function renderForm(){
  if(picking){$('h1').textContent='NY KONTROLL';$('#progRow').hidden=true;$('#form').classList.remove('locked');$('#form').innerHTML=pickerHTML();return}
  const F=FORM();$('h1').textContent=F.tittel;if($('#form').hidden===false)$('#progRow').hidden=false;
  const f=state.final;
  $('#form').innerHTML=`
  ${f?`<div class="lockbar"><span><b>Fullført og låst</b> ${esc(fmtTime(state.finalAt))} · Revisjon ${state.rev}. Rettelser gjøres som ny revisjon, ikke ved å endre denne.</span><button class="btn small" type="button" data-act="rev">Lag rettet revisjon</button></div>`:''}
  <p class="formsrc">Skjema: <b>${esc(F.navn)}</b> · mal: ${esc(F.kilde)}</p>
  ${F.note?`<p class="secnote">${esc(F.note)}</p>`:''}
  <div class="card"><div class="grid">${headHTML()}</div></div>
  ${SECS().map(sectionHTML).join('')}
  <section class="sec"><header class="sec-h"><h2>Merknader</h2></header>
    <label class="f"><textarea data-path="merknad" rows="3" placeholder="Andre merknader, utført retting av avvik …">${esc(state.merknad)}</textarea></label></section>
  <section class="sec"><header class="sec-h"><h2>${F.nofrigiv?'Signatur':'Frigivelse og signatur'}</h2></header>
    <div class="concl">
      <div class="avvlist" id="avvList" hidden></div>
      ${F.nofrigiv?'':`<div class="row"><span>Alle kontrollpunkter utført – produktet frigis for levering</span>${seg('frigitt',['JA','NEI'])}</div>`}
      <div class="sigs${F.sigs.length===1?' one':''}">${F.sigs.map(([k,t])=>sigHTML(k,t)).join('')}</div>
    </div>
    <div class="problist" id="probList" hidden></div>
    <div class="endacts">${f?'':'<button class="btn" type="button" data-act="test" style="border-style:dashed">Fyll ut testdata</button><button class="btn" type="button" data-act="check">Sjekk utfylling</button><button class="btn primary" type="button" data-act="finish">Fullfør og lås</button>'}
      ${F.d5?'<button class="btn" type="button" data-act="d5">Kunderapport D-5</button>':''}${f?'<button class="btn primary" type="button" data-act="pdf">'+(F.d5?'Send FAT + D-5 på e-post':'Send PDF på e-post')+'</button>':''}</div>
    <p class="note" id="spNote"></p>
  </section>`;
  Object.keys(sigRedraw).forEach(k=>delete sigRedraw[k]);F.sigs.forEach(([k])=>initSignature(k));loadThumbs();updateProgress();renderSpNote();
  if(f)$('#form').querySelectorAll('input,textarea,button,.seg button').forEach(el=>{if(!el.closest('.endacts')&&!el.closest('.lockbar'))el.disabled=true});
  $('#form').classList.toggle('locked',!!f);
}
async function loadThumbs(){for(const img of document.querySelectorAll('img[data-src]')){const d=await photoData(img.dataset.src);if(d)img.src=d.src;img.removeAttribute('data-src')}}
function updateItem(nr){
  const el=$(`.item[data-nr="${nr}"]`);if(!el)return;const v=state.items[nr]||{};
  el.className='item s-'+(v.s||'none');
  el.querySelectorAll('.st').forEach(b=>b.setAttribute('aria-pressed',String(v.s===b.dataset.s)));
  const ta=el.querySelector('.cmt'),cb=el.querySelector('.cbtn');
  if(v.s==='nei'&&ta.hidden){ta.hidden=false;cb.setAttribute('aria-expanded','true')}
  ta.placeholder=v.s==='nei'?'Beskriv avviket (påkrevd)':'Kommentar til '+nr;
  cb.classList.toggle('has',!!v.c)}
function updateProgress(){
  const {tot,done,nei}=stats(state);
  SECS().forEach(sec=>{const c=$(`[data-count="${sec.nr}"]`);if(!c)return;if(state.na[sec.nr]){c.textContent='';return}
    c.textContent=`${sec.items.filter(i=>state.items[i.nr]&&state.items[i.nr].s).length}/${sec.items.length}`});
  $('#progTxt').textContent=`${done} av ${tot} punkter`;$('#progFill').style.width=(tot?done/tot*100:0)+'%';
  $('#progAvv').textContent=nei.length?`${nei.length} NEI / avvik`:'';$('#progAvv').className=nei.length?'avv':'';
  const al=$('#avvList');if(al){al.hidden=!nei.length;al.innerHTML=nei.length?`<b>Avvik:</b> ${nei.map(it=>esc(it.nr+' '+it.text)).join(' · ')}`:''}}
function showProblems(){const p=problems(state);const el=$('#probList');el.hidden=false;
  el.innerHTML=p.length?`<b>${p.length} ting må ordnes før kontrollen kan fullføres:</b><ul>${p.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`:'<b class="okt">Alt er utfylt. Kontrollen kan fullføres.</b>';
  el.scrollIntoView({behavior:'smooth',block:'center'});return p}

/* ---------- events ---------- */
const form=$('#form');
form.addEventListener('input',e=>{const t=e.target;if(state.final)return;
  if(t.dataset.path){setPath(t.dataset.path,t.value);if(/^meta\.(prodordre|serienr|dato)$/.test(t.dataset.path))renderSpNote();if(t.dataset.path==='meta.nyttelast')refreshLast()}
  else if(t.dataset.comment){const nr=t.dataset.comment;iv(nr).c=t.value;t.closest('.item').querySelector('.cbtn').classList.toggle('has',!!t.value)}
  else if(t.dataset.val){const nr=t.dataset.val,it=ITEM(nr);iv(nr)[t.dataset.k]=t.value;
    if(it.measure&&t.dataset.k==='v'){const a=measureAuto(it,t.value);const before=iv(nr).s||'';
      if(a)iv(nr).s=a;else if(it.valueOnly)iv(nr).s='';
      t.closest('.xrow').querySelector('.xhint').innerHTML=measureHint(it,t.value);
      if((iv(nr).s||'')!==before){updateItem(nr);updateProgress();refreshSeq()}}}
  touched()});
form.addEventListener('change',async e=>{const t=e.target;if(!t.dataset.photo||state.final)return;const nr=t.dataset.photo,it=ITEM(nr),slot=t.dataset.slot||'';const files=[...t.files];t.value='';
  if(seqBlocked(it)){toast(`Utføres etter punkt ${seqPrev(it).nr}`);return}
  for(const file of files){try{const d=await shrink(file);const id='p'+newId();await IDB.put(id,d);photoCache[id]=d;const v=iv(nr);(v.photos=v.photos||[]).push(Object.assign({id,t:new Date().toISOString()},slot?{slot}:{}));
    if(it.autoJa&&!v.s&&(!it.photoSlots||slotsFilled(it)))v.s='ja'}catch(err){toast('Bildet kunne ikke lagres: '+err.message)}}
  rerenderItem(nr);updateProgress();saveNow();refreshSeq();
  toast(it.autoJa?(iv(nr).s==='ja'?'Bilde lagret – punktet er merket JA':'Bilde lagret – ta også de andre bildene'):'Bilde lagret. Merk resultatet selv – bilde alene er ikke bestått prøve')});
function rerenderItem(nr){const el=$(`.item[data-nr="${nr}"]`);if(!el)return;el.outerHTML=itemHTML(ITEM(nr));loadThumbs()}
function refreshSeq(){if(!ALLI().some(i=>i.seq))return;ALLI().filter(i=>i.seq).forEach(it=>{const el=$(`.item[data-nr="${it.nr}"]`);if(!el)return;const want=seqBlocked(it);if(want!==el.querySelector('.acts').classList.contains('blk'))rerenderItem(it.nr)})}
form.addEventListener('click',e=>{
  const pc=e.target.closest('[data-form]');
  if(pc){state=blank(pc.dataset.form);picking=false;ls.set(CUR_KEY,'');renderForm();$('#progRow').hidden=false;window.scrollTo(0,0);pushFormState();return}
  const act=e.target.closest('[data-act]');
  if(act){const a=act.dataset.act;if(a==='pdf')sharePdf();else if(a==='test')fillTest();else if(a==='d5')shareD5();else if(a==='check')showProblems();else if(a==='finish')finish();else if(a==='rev')newRevision();return}
  if(state.final)return;
  const sb=e.target.closest('.seg button');
  if(sb){const sg=sb.parentElement,p=sg.dataset.path,v=sb.dataset.v,nv=getPath(p)===v?'':v;setPath(p,nv);sg.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.v===nv)));
    updateProgress();touched();return}
  const st=e.target.closest('.st');
  if(st){const nr=st.closest('.item').dataset.nr,it=ITEM(nr),v=iv(nr);if(seqBlocked(it)){toast(`Utføres etter punkt ${seqPrev(it).nr}`);return}
    v.s=v.s===st.dataset.s?'':st.dataset.s;updateItem(nr);updateProgress();refreshSeq();touched();return}
  const cb=e.target.closest('.cbtn');
  if(cb){const ta=cb.closest('.item').querySelector('.cmt');ta.hidden=!ta.hidden;cb.setAttribute('aria-expanded',String(!ta.hidden));if(!ta.hidden)ta.focus();return}
  const td=e.target.closest('.thdel');
  if(td){const th=td.closest('.th'),nr=th.closest('.item').dataset.nr,pid=th.dataset.pid;if(!confirmArm(td,'Slett?'))return;
    const it=ITEM(nr);iv(nr).photos=(iv(nr).photos||[]).filter(p=>p.id!==pid);IDB.del(pid).catch(()=>{});
    if(it.photoSlots&&it.autoJa&&!slotsFilled(it))iv(nr).s='';rerenderItem(nr);updateProgress();touched();return}
  const na=e.target.closest('.na-toggle');
  if(na){const s=na.closest('.sec'),nr=s.dataset.sec;state.na[nr]=!state.na[nr];s.classList.toggle('is-na',state.na[nr]);na.setAttribute('aria-pressed',String(state.na[nr]));updateProgress();touched();return}
  const clr=e.target.closest('[data-clr]');if(clr){state[clr.dataset.clr].img='';sigRedraw[clr.dataset.clr]();touched();return}
});
function refreshLast(){ALLI().filter(i=>i.load).forEach(it=>{const h=$(`[data-lh="${it.nr}"]`);if(h){h.textContent=loadHint(it);h.classList.toggle('warn',loadWarn(it))}});const b=$('#lastBegr');if(b)b.hidden=!lastAvviker();document.querySelectorAll('[data-ls]').forEach(x=>{x.innerHTML=state.meta.nyttelast?`Forventet maks last på skiltet: <b>${esc(state.meta.nyttelast)} kg</b>`:'Fyll inn nominell nyttelast øverst'})}
function confirmArm(btn,txt){if(btn.dataset.arm){return true}btn.dataset.arm='1';const o=btn.textContent;btn.textContent=txt;btn.classList.add('armed');setTimeout(()=>{if(btn.isConnected){btn.textContent=o;delete btn.dataset.arm;btn.classList.remove('armed')}},3000);return false}
function finish(){saveNow();const p=showProblems();if(p.length)return;
  state.final=true;state.finalAt=new Date().toISOString();records[state.id]=clone(state);persistRecords();renderForm();toast('Kontrollen er fullført og låst');
  setTimeout(()=>$('#spNote').scrollIntoView({behavior:'smooth',block:'center'}),100)}
async function newRevision(){saveNow();const old=state;const n=clone(old);
  Object.assign(n,{id:newId(),createdAt:new Date().toISOString(),rev:(old.rev||1)+1,parentId:old.id,final:false,finalAt:null,frigitt:'',sharedAt:null,
    sig1:{navn:'',dato:today(),img:''},sig2:{navn:'',dato:'',img:''}});
  for(const nr in n.items){for(const p of (n.items[nr].photos||[])){const d=await photoData(p.id);const id='p'+newId();if(d){await IDB.put(id,d);photoCache[id]=d}p.id=id}}
  state=n;saveNow();renderForm();showTab('form');toast(`Revisjon ${n.rev} opprettet. Ny signering kreves.`)}

/* ---------- signatur ---------- */
const sigRedraw={};
function initSignature(key){
  const cv=document.getElementById(key);if(!cv)return;const ctx=cv.getContext('2d');
  sigRedraw[key]=()=>{const r=cv.getBoundingClientRect(),dpr=Math.min(window.devicePixelRatio||1,2);
    cv.width=Math.round(r.width*dpr);cv.height=Math.round(r.height*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);
    ctx.lineWidth=2.4;ctx.lineCap='round';ctx.lineJoin='round';ctx.strokeStyle='#111';ctx.fillStyle='#111';
    if(state[key].img){const im=new Image();im.onload=()=>ctx.drawImage(im,0,0,r.width,r.height);im.src=state[key].img}};
  sigRedraw[key]();
  let drawing=false,last=null;
  const pt=e=>{const r=cv.getBoundingClientRect();return{x:e.clientX-r.left,y:e.clientY-r.top}};
  cv.addEventListener('pointerdown',e=>{if(state.final)return;drawing=true;try{cv.setPointerCapture(e.pointerId)}catch(_){}last=pt(e);ctx.beginPath();ctx.arc(last.x,last.y,1.2,0,Math.PI*2);ctx.fill();e.preventDefault()});
  cv.addEventListener('pointermove',e=>{if(!drawing)return;const p=pt(e);ctx.beginPath();ctx.moveTo(last.x,last.y);ctx.lineTo(p.x,p.y);ctx.stroke();last=p;e.preventDefault()});
  const end=()=>{if(!drawing)return;drawing=false;state[key].img=cv.toDataURL('image/png');if(!state[key].dato)state[key].dato=today();touched()};
  cv.addEventListener('pointerup',end);cv.addEventListener('pointercancel',end);
}
let rzT,lastW=window.innerWidth;window.addEventListener('resize',()=>{if(window.innerWidth===lastW)return;lastW=window.innerWidth;clearTimeout(rzT);rzT=setTimeout(()=>Object.values(sigRedraw).forEach(f=>f()),200)});

/* ---------- faner, ny, liste ---------- */
function showTab(which){const f=which==='form';
  $('#tab-form').setAttribute('aria-selected',String(f));$('#tab-list').setAttribute('aria-selected',String(!f));
  $('#form').hidden=!f;$('#list').hidden=f;$('#progRow').hidden=!f||picking;if(!f)renderList();window.scrollTo(0,0)}
$('#tab-form').onclick=()=>showTab('form');$('#tab-list').onclick=()=>{saveNow();showTab('list')};
function openRecord(s){saveNow();picking=false;state=Object.assign(blank(s.formId),clone(s));ls.set(CUR_KEY,state.id);renderForm();showTab('form');pushFormState()}
/* ---------- tilbake til skjemavalg: sveip fra venstre kant eller tilbake-knapp ---------- */
function pushFormState(){try{if(!(history.state&&history.state.v==='form'))history.pushState({v:'form'},'')}catch(e){}}
function backToPicker(){if(picking)return;const had=hasContent(state);if(had)saveNow();picking=true;ls.set(CUR_KEY,'');showTab('form');renderForm();
  if(had)toast(state.final?'Tilbake til skjemavalg':'Utkastet er lagret under «Lagrede»')}
window.addEventListener('popstate',()=>{if(!picking)backToPicker()});
(function edgeSwipe(){let sx=null,sy=0,st=0;
  document.addEventListener('touchstart',e=>{const t=e.touches[0];sx=(e.touches.length===1&&t.clientX<28&&!picking&&!$('#form').hidden&&!e.target.closest('canvas'))?t.clientX:null;sy=t.clientY;st=Date.now()},{passive:true});
  document.addEventListener('touchend',e=>{if(sx==null)return;const t=e.changedTouches[0],dx=t.clientX-sx,dy=Math.abs(t.clientY-sy);sx=null;
    if(dx>70&&dy<60&&Date.now()-st<800){if(history.state&&history.state.v==='form')history.back();else backToPicker()}},{passive:true})})();
$('#btnNew').onclick=()=>{saveNow();picking=true;ls.set(CUR_KEY,'');showTab('form');renderForm()};
function updateCount(){const n=Object.keys(records).length;$('#savedCount').textContent=n?`(${n})`:''}
function recStatus(r){return !r.final?['wip','Ikke ferdig']:r.frigitt==='JA'?['ok','Frigitt']:['no','Ikke frigitt']}
let delArm=null;
function renderList(){
  updateCount();
  const q=$('#search').value.trim().toLowerCase();
  const all=Object.values(records).sort((a,b)=>String(b.updatedAt||'').localeCompare(String(a.updatedAt||'')));
  const rs=all.filter(r=>!q||[FORM(r).navn,r.meta.kunde,r.meta.serienr,r.meta.type,r.meta.prodordre,r.meta.salgsordre,r.sig1&&r.sig1.navn].join(' ').toLowerCase().includes(q));
  
  shown=rs.filter(r=>r.final).map(r=>r.id);[...sel].forEach(id=>{if(!records[id]||!records[id].final)sel.delete(id)});updateBatch(all.some(r=>r.final));
  if(!all.length){$('#recs').innerHTML='<p class="empty">Ingen sluttkontroller på denne enheten ennå. Start en ny under «Kontroll».</p>';return}
  if(!rs.length){$('#recs').innerHTML='<p class="empty">Ingen treff.</p>';return}
  $('#recs').innerHTML=rs.map(r=>{const [c,t]=recStatus(r);const m=r.meta;const {nei}=stats(r);
    const sp=r.final?(r.sharedAt?'<span class="pill ok">PDF delt</span>':'<span class="pill wip">PDF ikke delt</span>'):'';
    return `<div class="rec" data-id="${esc(r.id)}"><div><h3>${esc(FORM(r).navn)}${m.serienr?' · SN '+esc(m.serienr):''}${r.rev>1?` · rev ${r.rev}`:''}</h3>
      <div class="meta">${[m.prodordre&&'PO '+m.prodordre,m.salgsordre&&'SO '+m.salgsordre,m.kunde,fmtDate(m.dato),r.sig1&&r.sig1.navn].filter(Boolean).map(esc).join(' · ')}${nei.length?` · <b style="color:var(--warn)">${nei.length} avvik</b>`:''}</div></div>
      <div class="pills">${r.test?'<span class="pill no">TEST</span>':''}<span class="pill ${c}">${t}</span>${sp}</div>
      <div class="ra">${r.final?`<label class="pick"><input type="checkbox" data-sel="${esc(r.id)}" ${sel.has(r.id)?'checked':''}>Velg</label>`:''}<button class="btn small" data-r="open">Åpne</button><button class="btn small danger" data-r="del">${delArm===r.id?'Bekreft sletting':'Slett fra enheten'}</button></div></div>`}).join('');
}
$('#search').addEventListener('input',renderList);
function ensureUi(){
  if(!$('#batchBar')){const d=document.createElement('div');d.className='batchbar';d.id='batchBar';d.hidden=true;d.innerHTML='<span id="batchInfo"></span><span class="bb"><button class="btn small" type="button" id="btnSelAll">Velg alle viste</button><button class="btn small primary" type="button" id="btnSendSel" disabled>Send valgte</button></span>';$('#recs').before(d)}
  if(!$('#sendNow')){const d=document.createElement('div');d.className='sendnow';d.id='sendNow';d.hidden=true;d.innerHTML='<span id="sendNowTxt"></span><button class="btn primary" type="button" id="btnSendNow">Send nå</button><button class="btn small" type="button" id="btnSendNowX">Avbryt</button>';document.body.append(d)}
  $('#btnSelAll').onclick=()=>{const all=shown.length&&shown.every(id=>sel.has(id));shown.forEach(id=>all?sel.delete(id):sel.add(id));renderList()};
  $('#btnSendSel').onclick=()=>{const list=[...sel].map(id=>records[id]).filter(r=>r&&r.final);if(list.length)shareRecords(list)};
  $('#btnSendNow').onclick=()=>{if(pendingShare)doShare(pendingShare)};$('#btnSendNowX').onclick=hideSendNow}
function updateBatch(any){ensureUi();$('#batchBar').hidden=!any;const n=sel.size;
  const sos=[...new Set([...sel].map(id=>records[id]&&records[id].meta.salgsordre).filter(Boolean))];
  $('#batchInfo').textContent=n?`${n} valgt${sos.length===1?' · SO '+sos[0]:sos.length>1?' · '+sos.length+' ulike SO':''}`:'Velg ferdige kontroller for å sende flere samtidig';
  const b=$('#btnSendSel');b.disabled=!n;b.textContent=n?`Send valgte (${n})`:'Send valgte'}
$('#recs').addEventListener('change',e=>{const c=e.target.closest('[data-sel]');if(!c)return;c.checked?sel.add(c.dataset.sel):sel.delete(c.dataset.sel);updateBatch(true)});

$('#recs').addEventListener('click',e=>{
  const b=e.target.closest('[data-r]');if(!b)return;const id=b.closest('.rec').dataset.id;const r=records[id];if(!r)return;
  if(b.dataset.r==='open'){openRecord(r)}
  else if(b.dataset.r==='del'){
    if(r.final&&!r.sharedAt&&delArm!==id){toast('PDF-en er ikke sendt. Send den på e-post før du sletter.')}
    if(delArm!==id){delArm=id;renderList();setTimeout(()=>{if(delArm===id){delArm=null;renderList()}},4000);return}
    delArm=null;const used=new Set(Object.values(records).filter(x=>x.id!==id).flatMap(x=>Object.values(x.items).flatMap(v=>(v.photos||[]).map(p=>p.id))));
    Object.values(r.items).forEach(v=>(v.photos||[]).forEach(p=>{if(!used.has(p.id))IDB.del(p.id).catch(()=>{})}));
    delete records[id];persistRecords();if(state.id===id){state=blank();picking=true;renderForm()}renderList();toast('Kontroll slettet fra enheten')}
});

/* ---------- PDF ---------- */
let logoJpg=null;
function toJpeg(src,w,h){return new Promise(res=>{const im=new Image();im.onload=()=>{const c=document.createElement('canvas');c.width=w||im.naturalWidth;c.height=h||im.naturalHeight;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(im,0,0,c.width,c.height);try{res(c.toDataURL('image/jpeg',0.85))}catch(e){res(null)}};im.onerror=()=>res(null);im.src=src})}
const logoReady=toJpeg('data:image/svg+xml;charset=utf-8,'+encodeURIComponent($('#logo').outerHTML),600,235).then(d=>logoJpg=d);
const RES={ja:'JA',nei:'NEI',ir:'I/R'};
async function buildPdf(s){
  await logoReady;
  const F=FORM(s);const sigImg={};for(const [k] of F.sigs)sigImg[k]=s[k]&&s[k].img?await toJpeg(s[k].img,560,140):null;
  const {jsPDF}=window.jspdf;const doc=new jsPDF({unit:'mm',format:'a4',compress:true});
  const W=210,M=14,m=s.meta,GREY=[107,107,107],LINE=[208,208,208],WARN=[194,65,12];
  if(logoJpg)doc.addImage(logoJpg,'JPEG',W-M-40,10,40,40*86.469/220.503);
  doc.setFont('helvetica','normal');doc.setFontSize(7.5);doc.setTextColor(...GREY);doc.text(doc.splitTextToSize(`Skjema: ${F.navn} (mal: ${F.kilde}) – ${SKJEMA_VER}`,110),M,13);
  doc.setTextColor(17);doc.setFont('helvetica','bold');doc.setFontSize(F.tittel.length>34?13:17);doc.text(F.tittel,W/2,34,{align:'center'});
  const cells=F.head.filter(h=>!h.area).map(h=>{let v=m[h.k]||'';if(h.k==='dato')v=fmtDate(v);if(v&&h.unit)v+=' '+h.unit;if(h.k==='nyttelast'&&lastAvviker(s))v+=' (avvik: '+(m.lastBegrunnelse||'')+')';return[h.l,v]});
  cells.push(['Kontrollrevisjon',String(s.rev||1)+(s.final?' · låst '+fmtTime(s.finalAt):' · IKKE FULLFØRT')]);
  const info=[];for(let i=0;i<cells.length;i+=2)info.push([...cells[i],...(cells[i+1]||['',''])]);
  doc.setDrawColor(...LINE);doc.setLineWidth(0.2);doc.line(M,40,W-M,40);
  doc.autoTable({startY:41,body:info,theme:'plain',margin:{left:M,right:M},styles:{font:'helvetica',fontSize:9,cellPadding:{top:1.1,bottom:1.1,left:1,right:1},textColor:17},
    columnStyles:{0:{textColor:GREY,cellWidth:30},1:{cellWidth:60},2:{textColor:GREY,cellWidth:36}}});
  let y=doc.lastAutoTable.finalY+1;doc.line(M,y,W-M,y);y+=5;
  F.head.filter(h=>h.area&&m[h.k]).forEach(h=>{doc.setFontSize(9);doc.setTextColor(...GREY);doc.text(h.l.split(' (')[0]+':',M,y);doc.setTextColor(17);const l=doc.splitTextToSize(m[h.k],W-2*M-30);doc.text(l,M+30,y);y+=l.length*4+3});
  const body=[];
  SECS(s).forEach(sec=>{const na=s.na[sec.nr];
    body.push([{content:`${sec.nr}   ${sec.title}${sec.prelim?'  (FORELØPIG – ikke godkjent prøvemetode)':''}${na?'  – ikke utført':''}`,colSpan:5,styles:{fontStyle:'bold',fillColor:[245,247,242]}}]);
    if(na)return;
    sec.items.forEach(it=>{const v=s.items[it.nr]||{};const val=[];
      if(it.measure&&v.v)val.push(`${v.v} ${it.measure.unit}`+(measureManual(it.measure)?' (tol. ikke fastsatt)':` (${measureText(it.measure).replace('Krav: ','')})`));
      if(it.read&&v.r)val.push(`${v.r}${it.read.unit?' '+it.read.unit:''}`);
      if(it.load&&v.last)val.push(`Last ${v.last} kg`);
      if((v.photos||[]).length)val.push(`${v.photos.length} bilde${v.photos.length>1?'r':''}`);
      if(it.valueOnly&&v.s==='nei')val.push('UTENFOR GRENSE');
      body.push([it.nr,(it.mf?'[MF] ':'')+(it.safety?'[S] ':'')+it.text,(v.s==='ir'&&F.noIR)?'IKKE AKTUELT':(it.valueOnly&&v.s==='ja'?(it.measure&&it.measure.record?'REG.':'OK'):RES[v.s]||''),val.join('\n'),v.c||''])})});
  doc.autoTable({startY:y,head:[['Nr','Kontrollpunkt','Resultat','Verdi / evidens','Kommentar / avvik']],body,theme:'grid',margin:{left:M,right:M,bottom:18},
    styles:{font:'helvetica',fontSize:8,cellPadding:1.5,lineColor:LINE,lineWidth:0.15,textColor:17,valign:'middle'},
    headStyles:{fillColor:[255,255,255],textColor:17,fontStyle:'bold',lineColor:[17,17,17]},
    columnStyles:{0:{cellWidth:10},1:{cellWidth:80},2:{cellWidth:16,halign:'center'},3:{cellWidth:30},4:{}},
    didParseCell:d=>{if(d.section==='body'&&d.column.index===2){if(d.cell.raw==='NEI'){d.cell.styles.textColor=WARN;d.cell.styles.fontStyle='bold'}else if(d.cell.raw==='JA')d.cell.styles.fontStyle='bold'}}});
  y=doc.lastAutoTable.finalY+(ALLI(s).some(i=>i.safety)?4:7);
  if(ALLI(s).some(i=>i.safety)){doc.setFontSize(7.5);doc.setTextColor(...GREY);doc.text('[S] = sikkerhetsrad. Nei eller verdi utenfor grensen betyr at FAT-en ikke er godkjent.',M,y);doc.setTextColor(17);y+=5}
  const need=h=>{if(y+h>278){doc.addPage();y=20}};
  doc.setFontSize(10);
  if(s.merknad){const l=doc.splitTextToSize(s.merknad,W-2*M);need(8+l.length*4.2);doc.setFont('helvetica','bold');doc.text('Merknader',M,y);y+=5;doc.setFont('helvetica','normal');doc.setFontSize(9);doc.text(l,M,y);y+=l.length*4.2+5;doc.setFontSize(10)}
  need(58);doc.setDrawColor(...LINE);doc.line(M,y-2,W-M,y-2);y+=3;
  if(!F.nofrigiv){doc.setFont('helvetica','normal');doc.setTextColor(...GREY);doc.text('Alle kontrollpunkter utført – frigitt for levering:',M,y);doc.setTextColor(17);doc.setFont('helvetica','bold');doc.text(s.frigitt||'–',M+82,y);y+=8}
  const sigBlock=(x,title,sg,img)=>{doc.setFontSize(9);doc.setFont('helvetica','bold');doc.setTextColor(17);doc.text(title,x,y);doc.setFont('helvetica','normal');
    doc.text(`${sg.navn||'–'}   ${fmtDate(sg.dato)}`,x,y+5);if(img){try{doc.addImage(img,'JPEG',x,y+7,72,18)}catch(e){}}
    doc.setDrawColor(...GREY);doc.line(x,y+26,x+80,y+26);doc.setFontSize(7.5);doc.setTextColor(...GREY);doc.text('Signatur',x,y+29.5)};
  F.sigs.forEach(([k,t],i)=>sigBlock(i?W/2+2:M,t,s[k]||{},sigImg[k]));y+=36;
  /* bildevedlegg */
  const phs=[];SECS(s).forEach(sec=>{if(s.na[sec.nr])return;sec.items.forEach(it=>((s.items[it.nr]||{}).photos||[]).forEach(p=>phs.push({it,p})))});
  if(phs.length){doc.addPage();y=18;doc.setFont('helvetica','bold');doc.setFontSize(12);doc.setTextColor(17);doc.text(`Bildevedlegg – ${F.kort}${m.serienr?' SN '+m.serienr:''}`,M,y);y+=6;
    const cw=(W-2*M-6)/2;let col=0,rowH=0;
    for(const {it,p} of phs){const d=await photoData(p.id);if(!d)continue;const h=Math.min(cw*d.h/d.w,95);const w=h*d.w/d.h;
      if(col===0&&y+h+10>282){doc.addPage();y=18}
      const x=M+col*(cw+6);try{doc.addImage(d.src,'JPEG',x,y,w,h)}catch(e){}
      doc.setFont('helvetica','normal');doc.setFontSize(7.5);doc.setTextColor(...GREY);const slotL=p.slot&&it.photoSlots?((it.photoSlots.find(z=>z.k===p.slot)||{}).l+': '):'';doc.text(doc.splitTextToSize(`${it.nr} ${slotL}${it.text} · ${fmtTime(p.t)}`,cw),x,y+h+3.5);
      rowH=Math.max(rowH,h+10);col++;if(col===2){col=0;y+=rowH;rowH=0}}
  }
  const pages=doc.getNumberOfPages();
  for(let i=1;i<=pages;i++){doc.setPage(i);doc.setDrawColor(...LINE);doc.line(M,284,W-M,284);doc.setFontSize(7);doc.setTextColor(...GREY);
    doc.text([F.kort,m.serienr&&'SN '+m.serienr,m.prodordre&&'PO '+m.prodordre,m.salgsordre&&!m.prodordre&&'Ordre '+m.salgsordre,'rev '+(s.rev||1),'Reglo AS, Halumveien 11, 3158 Andebu · Org.nr. 983 148 336 MVA'].filter(Boolean).join(' · '),W/2,288,{align:'center'});
    doc.text(`Side ${i} av ${pages}`,W-M,292,{align:'right'})}
  if(s.test)testMark(doc);
  return doc.output('blob');
}
const spName=s=>String(s||'').replace(/["*:<>?\/\\|#%]/g,'').replace(/\s+/g,' ').trim().replace(/\.+$/,'');
const isoDate=s=>(s.meta.dato||today()).slice(0,10);
/* Filnavn: «<Serial no> - <SO No> <Customer>.pdf» (Lasse 14.12.2026). D-5 får « D-5» til slutt, ny revisjon « rev N». */
const baseName=s=>{const m=s.meta;const sn=spName(m.serienr)||'uten serienr';const rest=[spName(m.salgsordre),spName(m.kunde)].filter(Boolean).join(' ');
  return (rest?`${sn} - ${rest}`:sn)+((s.rev||1)>1?' rev '+s.rev:'')};
const pdfName=s=>baseName(s)+'.pdf';
const d5Name=s=>baseName(s)+' D-5.pdf';
/* ---------- Deling: FAT + D-5 i samme e-post, én eller flere kontroller ----------
   iOS krever at delingen startes rett etter et trykk. Tar PDF-ene lang tid å lage, vises «Send nå». */
async function filesFor(r){const out=[new File([await buildPdf(r)],pdfName(r),{type:'application/pdf'})];
  if(FORM(r).d5&&!d5Problems(r).length)out.push(new File([await buildD5(r)],d5Name(r),{type:'application/pdf'}));return out}
function markSharedIds(ids){const t=new Date().toISOString();ids.forEach(id=>{if(records[id]&&records[id].final){records[id].sharedAt=t;if(state.id===id)state.sharedAt=t}});
  persistRecords();renderSpNote();if(!$('#list').hidden)renderList()}
let pendingShare=null;
async function doShare(p){
  if(navigator.canShare&&navigator.canShare({files:p.files})){
    try{await navigator.share({files:p.files,title:p.title});markSharedIds(p.ids);hideSendNow()}
    catch(e){if(e&&e.name==='NotAllowedError'){pendingShare=p;showSendNow()}}return}
  p.files.forEach((f,k)=>setTimeout(()=>{const url=URL.createObjectURL(f);const a=document.createElement('a');a.href=url;a.download=f.name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000)},k*400));
  markSharedIds(p.ids)}
function showSendNow(){ensureUi();const p=pendingShare;if(!p)return;$('#sendNowTxt').textContent=`${p.files.length} PDF-${p.files.length>1?'er':''} er klare.`;$('#sendNow').hidden=false}
function hideSendNow(){pendingShare=null;const e=$('#sendNow');if(e)e.hidden=true}
async function shareRecords(list){
  if(!window.jspdf){toast('PDF-verktøyet er ikke lastet. Åpne appen med nett én gang først.');return}
  saveNow();list=list.slice().sort((a,b)=>String(a.meta.serienr||'').localeCompare(String(b.meta.serienr||''),'nb',{numeric:true}));
  toast(list.length>1?`Lager PDF-er for ${list.length} kontroller …`:'Lager PDF …');const t0=Date.now();
  const files=[];for(const r of list)files.push(...await filesFor(r));
  const sos=[...new Set(list.map(r=>r.meta.salgsordre).filter(Boolean))];
  const title=list.length===1?pdfName(list[0]).replace(/\.pdf$/,''):`Sluttkontroll ${list.length} stk${sos.length===1?' – SO '+sos[0]:''}`;
  const p={files,title,ids:list.map(r=>r.id)};
  if(Date.now()-t0>3000&&navigator.canShare){pendingShare=p;showSendNow();return}
  await doShare(p)}
function sharePdf(){return shareRecords([state])}

/* ---------- Kunderapport D-5 (engelsk, én side) ---------- */
function d5Problems(s){const p=[];const F=FORM(s);
  if(!s.final)p.push('FAT-en må være fullført, signert og låst først');
  if(s.frigitt!=='JA')p.push('FAT-en er ikke signert som godkjent (frigivelse JA)');
  const {nei}=stats(s);nei.forEach(it=>p.push(`${it.nr}: ${it.valueOnly?'verdi utenfor grensen':'NEI'} – ${it.text.slice(0,70)}${it.text.length>70?'…':''}`));
  problems(s).forEach(x=>{if(!p.includes(x))p.push(x)});return p}
async function buildD5(s){
  await logoReady;const F=FORM(s),m=s.meta,V=nr=>((s.items[nr]||{}).v||'');
  const sigImg={};for(const [k] of F.sigs)sigImg[k]=s[k]&&s[k].img?await toJpeg(s[k].img,560,140):null;
  const {jsPDF}=window.jspdf;const doc=new jsPDF({unit:'mm',format:'a4',compress:true});
  const W=210,M=16,GREY=[107,107,107],LINE=[208,208,208],GREEN=[122,185,41];
  if(logoJpg)doc.addImage(logoJpg,'JPEG',W-M-40,12,40,40*86.469/220.503);
  doc.setFont('helvetica','bold');doc.setFontSize(18);doc.setTextColor(17);doc.text('Final inspection record – WALL-MAN',W/2,40,{align:'center'});
  doc.setFont('helvetica','normal');doc.setFontSize(10);doc.setTextColor(...GREY);doc.text('D-5 Load, overload and function tests',W/2,46.5,{align:'center'});
  doc.setDrawColor(...LINE);doc.setLineWidth(0.2);doc.line(M,52,W-M,52);
  doc.autoTable({startY:53,body:[['Model','WALL-MAN','Serial no.',m.serienr||''],['Order no. (SO)',m.salgsordre||'','Customer',m.kunde||''],['Date of test',isoDate(s),'Rated load','150 kg (1 person + 70 kg)']],
    theme:'plain',margin:{left:M,right:M},styles:{font:'helvetica',fontSize:9.5,cellPadding:{top:1.2,bottom:1.2,left:1,right:1},textColor:17},columnStyles:{0:{textColor:GREY,cellWidth:30},1:{cellWidth:55},2:{textColor:GREY,cellWidth:27}}});
  let y=doc.lastAutoTable.finalY+1;doc.line(M,y,W-M,y);
  const rows=[
    ['Static test','225 kg (1.5 × rated load), 30 min, no permanent deformation','Passed'],
    ['Dynamic test','165 kg (1.1 × rated load), all movements, full stroke','Passed'],
    ['Overload device','Trips at: inner position '+V('35')+' kg, outer position '+V('36')+' kg (requirement: above 150 kg and max. 180 kg)','Passed'],
    ['Overload warning','Acoustic, lifting blocked','Passed'],
    ['Lowering with overload activated','Control lever and emergency lowering','Passed'],
    ['Sealing','Overload setting and pressure regulator sealed with locking lacquer','Yes'],
    ['Leak test','150 kg, 30 min, sink '+V('41')+' mm (requirement: no sink, 0 mm)','Passed'],
    ['Function checks','Emergency lowering, chain slack device, brake and self-closing gate checked','Passed']];
  doc.autoTable({startY:y+5,head:[['Test','Result / value','Status']],body:rows,theme:'grid',margin:{left:M,right:M},
    styles:{font:'helvetica',fontSize:9.5,cellPadding:2.2,lineColor:LINE,lineWidth:0.15,textColor:17,valign:'middle'},
    headStyles:{fillColor:[255,255,255],textColor:17,fontStyle:'bold',lineColor:[17,17,17]},
    columnStyles:{0:{cellWidth:44,fontStyle:'bold'},1:{},2:{cellWidth:22,halign:'center',fontStyle:'bold',textColor:GREEN}}});
  y=doc.lastAutoTable.finalY+14;
  const sb=(x,title,sg,img)=>{doc.setFontSize(9);doc.setFont('helvetica','bold');doc.setTextColor(17);doc.text(title,x,y);doc.setFont('helvetica','normal');
    doc.text(`${sg.navn||''}   ${sg.dato||''}`,x,y+5);if(img){try{doc.addImage(img,'JPEG',x,y+7,72,18)}catch(e){}}
    doc.setDrawColor(...GREY);doc.line(x,y+27,x+80,y+27);doc.setFontSize(7.5);doc.setTextColor(...GREY);doc.text('Name, date and signature',x,y+30.5)};
  sb(M,'Tested by',s.sig1||{},sigImg.sig1);sb(W/2+4,'Approved by',s.sig2||{},sigImg.sig2);
  y+=44;doc.setFontSize(8.5);doc.setTextColor(...GREY);
  doc.text(doc.splitTextToSize('This record shows the results of the final inspection at Reglo AS. Repeat the overload test once a year, and after every major modification or repair, as described in the user manual, section 6.1.4.',W-2*M),M,y);
  doc.setDrawColor(...LINE);doc.line(M,282,W-M,282);doc.setFontSize(7.5);
  doc.text('Reglo AS · Halumveien 11, 3158 Andebu, Norway · Tlf. +47 33 43 02 80 · info@reglo.no · www.reglo.no · Org.nr. 983 148 336 MVA',W/2,286.5,{align:'center'});
  doc.text(`FAT record rev ${s.rev||1} · form FAT WM Norsk 6`,W/2,290.5,{align:'center'});
  if(s.test)testMark(doc);
  return doc.output('blob')}
async function shareD5(){
  if(!window.jspdf){toast('PDF-verktøyet er ikke lastet. Åpne appen med nett én gang først.');return}
  saveNow();const p=d5Problems(state);const el=$('#probList');
  if(p.length){el.hidden=false;el.innerHTML=`<b>Kunderapport D-5 kan ikke lages ennå:</b><ul>${p.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`;el.scrollIntoView({behavior:'smooth',block:'center'});return}
  toast('Lager kunderapport …');const blob=await buildD5(state);const name=d5Name(state);
  const file=new File([blob],name,{type:'application/pdf'});
  if(navigator.canShare&&navigator.canShare({files:[file]})){try{await navigator.share({files:[file],title:name})}catch(e){}return}
  const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000)}

/* ---------- TESTUTFYLLING (kun for utprøving – fjernes før drift) ----------
   Fyller hele skjemaet med gyldige verdier, testbilder og testsignaturer.
   Posten merkes test:true, og alle PDF-er får vannmerket «TESTDATA – IKKE GYLDIG». */
function testImg(txt,w=640,h=480){const c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d');
  g.fillStyle='#e8e8e8';g.fillRect(0,0,w,h);g.strokeStyle='#c0392b';g.lineWidth=8;g.strokeRect(4,4,w-8,h-8);
  g.fillStyle='#c0392b';g.font='bold 44px sans-serif';g.textAlign='center';g.fillText('TESTBILDE',w/2,h/2-20);
  g.fillStyle='#333';g.font='28px sans-serif';g.fillText(txt,w/2,h/2+30);return{src:c.toDataURL('image/jpeg',0.7),w,h}}
function testSig(txt){const c=document.createElement('canvas');c.width=600;c.height=170;const g=c.getContext('2d');
  g.fillStyle='#c0392b';g.font='italic bold 56px serif';g.textAlign='center';g.fillText(txt,300,105);return c.toDataURL('image/png')}
function testMeasure(m){if(m.tol!=null&&m.nom!=null)return m.nom;if(m.gt!=null&&m.max!=null)return Math.round((m.gt+m.max)/2);
  if(m.max!=null)return m.max;if(m.min!=null)return m.min;if(m.nom!=null)return m.nom;return 1}
async function addTestPhoto(nr,label,slot){const id='p'+newId();const d=testImg(label);await IDB.put(id,d);photoCache[id]=d;
  const v=iv(nr);(v.photos=v.photos||[]).push(Object.assign({id,t:new Date().toISOString()},slot?{slot}:{}))}
async function fillTest(){if(state.final)return;const F=FORM();
  F.head.forEach(h=>{const m=state.meta;if(String(m[h.k]||'').trim())return;
    if(h.type==='date')m[h.k]=today();else if(h.k==='nyttelast')m[h.k]=String(F.defLast||F.baseLast||150);
    else if(h.num)m[h.k]='300';else if(h.area)m[h.k]='TEST';else m[h.k]='TEST-'+h.k.toUpperCase()});
  state.na={};
  for(const sec of SECS(state))for(const it of sec.items){const v=iv(it.nr);v.s='ja';v.c='';
    if(it.measure)v.v=String(testMeasure(it.measure));
    if(it.load){const L=it.load,nl=nominell(state);v.last=String(L.skjema||(L.factor&&nl?Math.round(L.factor*nl):nl)||150)}
    if(it.read)v.r='TEST';
    if(it.photo&&!(v.photos||[]).length)await addTestPhoto(it.nr,'Punkt '+it.nr);
    if(it.photoSlots)for(const sl of it.photoSlots)if(!photosOf(it.nr,sl.k).length)await addTestPhoto(it.nr,sl.l,sl.k)}
  if(!F.nofrigiv)state.frigitt='JA';
  F.sigs.forEach(([k])=>{state[k]={navn:'TEST',dato:today(),img:testSig('TEST')}});
  state.test=true;saveNow();renderForm();toast('Testdata fylt inn – PDF-ene merkes TESTDATA')}
function testMark(doc){const n=doc.getNumberOfPages();for(let i=1;i<=n;i++){doc.setPage(i);doc.setTextColor(220,90,80);doc.setFont('helvetica','bold');doc.setFontSize(36);
  doc.text('TESTDATA – IKKE GYLDIG',105,160,{align:'center',angle:35})}}

/* ---------- Ingen SharePoint-kobling (besluttet 14.12.2026) ----------
   Appen sender ikke data noe sted. Ferdig PDF deles via enhetens delingsmeny (e-post). */
function renderSpNote(){const n=$('#spNote');if(!n)return;
  if(!state.final){n.textContent='PDF blir tilgjengelig når kontrollen er fullført og låst.';return}
  n.textContent=state.sharedAt?`PDF delt ${fmtDate(state.sharedAt.slice(0,10))}. Appen lagrer ingenting utenfor denne enheten.`:'Send PDF-en på e-post. Appen lagrer ingenting utenfor denne enheten.'}

/* ---------- nett, installering, oppstart ---------- */
function netState(){$('#offlineTip').hidden=navigator.onLine}
window.addEventListener('online',netState);window.addEventListener('offline',netState);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')saveNow()});
window.addEventListener('pagehide',saveNow);
(function installTip(){
  const ios=/iphone|ipad|ipod/i.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
  const standalone=window.navigator.standalone||matchMedia('(display-mode: standalone)').matches;
  if(ios&&!standalone&&!ls.get('wm-fat-tip-closed',false))$('#installTip').hidden=false;
  $('#tipClose').onclick=()=>{$('#installTip').hidden=true;ls.set('wm-fat-tip-closed',true)};
})();
if('serviceWorker' in navigator&&location.protocol==='https:'){
  const hadCtrl=!!navigator.serviceWorker.controller;let reloaded=false;
  navigator.serviceWorker.addEventListener('controllerchange',()=>{if(!hadCtrl||reloaded)return;reloaded=true;saveNow();location.reload()});
  navigator.serviceWorker.register('sw.js',{updateViaCache:'none'}).then(r=>{r.update().catch(()=>{})}).catch(()=>{})}
renderForm();updateCount();netState();if(!picking)pushFormState();
