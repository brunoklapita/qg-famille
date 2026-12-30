/* ================= RENDU ================= */
function todaySlotKey(){
  const k=["dim","lun","mar","mer","jeu","ven","sam"][new Date().getDay()];
  const h=new Date().getHours();
  if((k==="sam"||k==="dim")&&h<14)return [k+"_m","Ce midi, on mange…"];
  return [k+"_d","Ce soir, on mange…"];
}
function mealCard(key,r,showSlot){
  const isOpen=open[key];
  return `<div class="meal">
    <div class="emo">${esc(r.e)}</div>
    <div class="info">
      ${showSlot?`<div class="slot">${SLOTNAME[key.split("_")[1]]}</div>`:""}
      <div class="name">${esc(r.n)}</div>
      <div class="meta">⏱️ ${esc(r.m)} min · ${esc(r.a)} ${r.claude?'<span class="tag claude">idée de Claude</span>':""}${r.url?'<span class="tag">Cookidoo</span>':""}${typeof inStock==="function"&&(inStock(r.n)||r.ing.some(x=>inStock(x[0])))?'<span class="tag">🧊 en stock</span>':""}</div>
      ${isOpen?`<div class="recipe"><b>Ingrédients (pour 4)</b><ul>${r.ing.map(i=>`<li>${esc(i[0])}${i[1]?" – "+esc(i[1]):""}</li>`).join("")}</ul>${r.url&&/^https:\/\/cookidoo\.fr\//.test(r.url)?`<a class="btn tiny" style="display:inline-block;margin-top:8px;text-decoration:none" href="${esc(r.url)}" target="_blank" rel="noopener">🤖 Ouvrir la recette guidée sur Cookidoo</a><div class="muted small" style="margin-top:4px">≈ 10 min de prépa, le Thermomix fait le reste.</div>`:`<b>Recette</b><ol>${r.st.map(s=>`<li>${esc(s)}</li>`).join("")}</ol>`}</div>`:""}
    </div>
    <div class="acts">
      <button class="iconbtn" title="Voir la recette" data-open="${key}">${isOpen?"▴":"📖"}</button>
      <button class="iconbtn" title="Changer" data-swap="${key}">🎲</button>
      ${AI?`<button class="iconbtn" title="Demander une idée à Claude" data-claude="${key}">✨</button>`:""}
    </div>
  </div>`;
}
function renderMenus(){
  const S_=SEASONS[SEASON];$("#seasonInfo").innerHTML=`<span class="pill">${S_.e} Menus ${S_.n==="printemps"?"de printemps":"d'"+S_.n}</span> <span>De saison en ce moment : ${S_.prod}.</span>`;
  const ws=state.menu.weekStart;
  const lbl=$("#weekLabel");
  if(!ws){lbl.textContent="";$("#weekList").innerHTML='<div class="empty">On prépare la première semaine…</div>';return}
  const mon=parseYmd(ws);
  lbl.innerHTML="Semaine du "+mon.toLocaleDateString("fr-FR",{day:"numeric",month:"long"})+(ws<thisMonday?' · <b style="color:var(--coral)">ancienne semaine, tire une nouvelle !</b>':ws>thisMonday?' · <b style="color:var(--leaf)">semaine prochaine, déjà prête 😎</b>':"");
  const todayK=["dim","lun","mar","mer","jeu","ven","sam"][new Date().getDay()];
  $("#weekList").innerHTML=DAYS.map(([k,name,sl],idx)=>{
    const d=new Date(mon);d.setDate(d.getDate()+idx);
    return `<div class="day ${k===todayK&&ws===thisMonday?"today":""}"><div class="dname">${name} ${d.getDate()}${k===todayK&&ws===thisMonday?" · aujourd'hui":""}</div>
      ${sl.map(s=>{const key=k+"_"+s,r=recipe(state.menu.slots[key]);return r?mealCard(key,r,sl.length>1):""}).join("")}</div>`;
  }).join("");
}
function shoppingItems(){
  const map={};
  Object.values(state.menu.slots).forEach(id=>{const r=recipe(id);if(!r)return;
    r.ing.forEach(([n,q,ray])=>{if(/^(baguette|pain)/i.test(n))return;const key=n.toLowerCase();if(!map[key])map[key]={key:"i:"+key,n,ray,q:[],from:[]};if(q)map[key].q.push(q);map[key].from.push(r.n)})});
  return Object.values(map);
}
function renderCourses(){
  const items=shoppingItems();
  const order=[F,V,C,B,E,S];
  let html="",caddie="",left=0,total=0,inCaddie=0;
  const row=(cls,attr,checked,name,right)=>`<label class="check ${cls}"><input type="checkbox" ${attr} ${checked?"checked":""}><span class="lbl">${esc(name)}</span>${right}</label>`;
  order.forEach(ray=>{
    const list=items.filter(i=>i.ray===ray).sort((a,b)=>a.n.localeCompare(b.n));
    let part="";
    list.forEach(i=>{const st=typeof inStock==="function"&&inStock(i.n);if(st)return;
      total++;const done=!!state.courses.checked[i.key];
      const r=row(done?"done":"",`data-chk="${esc(i.key)}"`,done,i.n,`<span class="qty">${esc(i.q.join(" + "))}</span>`);
      if(done){inCaddie++;caddie+=r}else{left++;part+=r}});
    if(part)html+=`<div class="aisle">${ray}</div>`+part;
  });
  let extra="";
  state.courses.extras.forEach(x=>{total++;const r=row(x.done?"done":"",`data-extra="${esc(x.id)}"`,x.done,x.name,`<button class="del" data-delextra="${esc(x.id)}" title="Supprimer">✕</button>`);
    if(x.done){inCaddie++;caddie+=r}else{left++;extra+=r}});
  if(extra)html+=`<div class="aisle">Ajouts à la main</div>`+extra;
  const stocked=items.filter(i=>typeof inStock==="function"&&inStock(i.n));
  if(stocked.length)html+=`<div class="aisle">🧊 Déjà à la maison</div>`+stocked.map(i=>`<div class="check instock"><span>🧊</span><span class="lbl">${esc(i.n)}</span><span class="qty">${esc(inStock(i.n).name)}</span></div>`).join("");
  if(!left)html=`<div class="empty">🎉 Tout est dans le caddie ! Direction la caisse.</div>`+html;
  if(inCaddie)html+=`<details class="caddie"><summary>✅ Dans le caddie (${inCaddie})</summary>${caddie}${state.courses.extras.some(x=>x.done)?'<div class="row" style="margin-top:8px"><button class="btn tiny ghost" id="clearDone">🧹 Effacer les ajouts cochés</button></div>':""}</details>`;
  $("#shopList").innerHTML=html;
  const pct=total?Math.round(inCaddie/total*100):0;
  $("#shopBar").style.width=pct+"%";$("#homeShopBar").style.width=pct+"%";
  $("#shopCount").textContent=`${inCaddie} / ${total}`;
  $("#navShop").textContent=left?String(left):"";
  $("#homeShopCount").textContent=left;
  $("#homeShopTxt").textContent=left>1?"articles à acheter":left===1?"article à acheter":"tout est dans le caddie 🎉";
}
function upcoming(){
  const t=ymd(new Date());
  return state.agenda.events.filter(e=>(e.endDate||e.date)>=t)
    .map(e=>Object.assign({},e,{_day:e.date<t?t:e.date}))
    .sort((a,b)=>(a._day+(a.date<t?"00":(a.time||"99"))).localeCompare(b._day+(b.date<t?"00":(b.time||"99"))));
}
const shortDay=s=>parseYmd(s).toLocaleDateString("fr-FR",{weekday:"short",day:"numeric",month:"short"});
function evHour(e){const t=ymd(new Date());if(e.date<t)return'<span class="muted small">en cours</span>';
  const sameDay=!e.endDate||e.endDate===e.date;
  const start=e.time?esc(e.time):'<span class="muted small">journée</span>';
  return sameDay&&e.endTime?`${start}<div class="muted small">→ ${esc(e.endTime)}</div>`:start}
function evRange(e){
  if(!e.endDate||e.endDate===e.date)return"";
  return `jusqu'au ${esc(shortDay(e.endDate))}${e.endTime?" "+esc(e.endTime):""}`;
}
function evHtml(e,del){
  const d=parseYmd(e.date);
  return `<div class="ev"><div class="when"><span>${d.toLocaleDateString("fr-FR",{weekday:"short"})}</span><b>${d.getDate()}</b><span>${d.toLocaleDateString("fr-FR",{month:"short"})}</span></div>
  <div class="what"><div style="font-weight:800">${esc(e.title)}</div><div class="who">${e.time?"🕒 "+esc(e.time)+" · ":""}${esc(e.who)}</div></div>
  ${del?`<button class="del" data-delev="${esc(e.id)}" title="Supprimer">✕</button>`:""}</div>`;
}
function dayLabel(s){const d=daysTo(parseYmd(s));if(d===0)return"Aujourd'hui";if(d===1)return"Demain";const t=parseYmd(s).toLocaleDateString("fr-FR",{weekday:"long",day:"numeric",month:"long"});return t}
/* Une course à pied = un événement d'agenda avec kind:"run" (rien n'est copié : agenda et onglet Running lisent la même donnée) */
const isRun=e=>e.kind==="run";
const frNum=n=>Number(n).toLocaleString("fr-FR",{maximumFractionDigits:2});
function runFacts(e){return isRun(e)?[e.km>0?frNum(e.km)+" km":"",e.dplus>0?frNum(e.dplus)+" m D+":"",e.place?"📍 "+esc(e.place):""].filter(Boolean).join(" · "):""}
const RUN_RE=/\b(trail|semi-marathon|marathon|cross|foulées?|corrida|ekiden|\d+([.,]\d+)?\s?km)\b/i;
function renderAgenda(){
  const up=upcoming();let html="",last="";
  up.forEach(e=>{if(e._day!==last){last=e._day;html+=`<div class="daytitle ${daysTo(parseYmd(e._day))===0?"today":""}">${esc(dayLabel(e._day))}</div>`}
    html+=`<div class="ev"><div class="hour">${evHour(e)}</div><div class="what"><div style="font-weight:800">${isRun(e)?"🏃 ":""}${esc(e.title)}</div><div class="who">${esc(e.who)}${runFacts(e)?" · "+runFacts(e):""}${evRange(e)?' · <span style="color:var(--sea);font-weight:700">'+(e.date<ymd(new Date())?"depuis "+esc(shortDay(e.date))+", ":"")+evRange(e)+'</span>':""}</div></div><button class="del" data-shareev="${esc(e.id)}" title="Ajouter à Outlook / mon agenda">📤</button><button class="del" data-editev="${esc(e.id)}" title="Modifier">✏️</button><button class="del" data-delev="${esc(e.id)}" title="Supprimer">✕</button></div>`});
  $("#agendaList").innerHTML=html||'<div class="empty">Agenda vide. Soit c\'est les vacances, soit personne n\'a rien noté.</div>';
  let hh="",hl="";up.slice(0,4).forEach(e=>{if(e._day!==hl){hl=e._day;hh+=`<div class="daytitle ${daysTo(parseYmd(e._day))===0?"today":""}">${esc(dayLabel(e._day))}</div>`}
    hh+=`<div class="ev"><div class="hour">${evHour(e)}</div><div class="what"><div style="font-weight:800">${isRun(e)?"🏃 ":""}${esc(e.title)}</div><div class="who">${esc(e.who)}${runFacts(e)?" · "+runFacts(e):""}${evRange(e)?' · <span style="color:var(--sea);font-weight:700">'+evRange(e)+'</span>':""}</div></div></div>`});
  $("#homeAgenda").innerHTML=up.length?hh+(up.length>4?`<div class="row" style="margin-top:8px"><button class="btn tiny ghost" data-go="agenda">+ ${up.length-4} autre(s)</button></div>`:""):'<div class="empty">Rien de prévu pour l\'instant.</div>';
}
function renderHome(){
  const [key,title]=todaySlotKey();
  $("#homeMealTitle").textContent=title;
  const ws=state.menu.weekStart;
  if(ws&&ws>thisMonday){$("#homeMealTitle").textContent="Menus de la semaine prochaine";const first=recipe(state.menu.slots.lun_d);
    $("#homeMeal").innerHTML=`<div class="muted small">Prêts pour la semaine du ${parseYmd(ws).toLocaleDateString("fr-FR",{day:"numeric",month:"long"})}${first?` · lundi : ${esc(first.e)} ${esc(first.n)}`:""}</div><div class="row" style="margin-top:12px"><button class="btn tiny" data-go="menus">Voir la semaine</button></div>`;
  } else {
  const r=recipe(state.menu.slots[key]);
  $("#homeMeal").innerHTML=r?`<div class="hero-meal"><div class="emo">${esc(r.e)}</div><div><div style="font-weight:800;font-size:1.15rem">${esc(r.n)}</div><div class="muted small">⏱️ ${esc(r.m)} min · ${esc(r.a)}</div></div></div>
    <div class="row" style="margin-top:12px"><button class="btn tiny" data-go="menus">Voir la semaine</button><button class="btn tiny ghost" data-swap="${key}">🎲 Pas envie, autre chose</button></div>`
    :'<div class="empty">Menu en préparation…</div>';
  }
  const h=new Date().getHours();
  $("#hello").textContent=(h<12?"Bonjour":h<18?"Bon après-midi":"Bonsoir")+(ROLE==="enfant"?" "+(KID||"la team")+" 👋 · ":" 👋 · ")+fmtDay(new Date());
}
function render(){renderHome();renderMenus();renderCourses();renderAgenda()}


/* ===== Annuler une suppression ===== */
const snap=doc=>JSON.parse(JSON.stringify(state[doc]));
function undoToast(msg,doc,before){const el=$("#toast");el.innerHTML=`<span>${esc(msg)}</span><button type="button">Annuler</button>`;el.classList.add("on","undo");
  el.querySelector("button").onclick=()=>{state[doc]=before;save(doc);render();el.classList.remove("on","undo");toast("↩️ C'est revenu !")};
  clearTimeout(toast._t);toast._t=setTimeout(()=>el.classList.remove("on","undo"),5000)}
/* ================= INTERACTIONS ================= */
function go(tab){document.querySelectorAll("nav.tabs button").forEach(b=>b.classList.toggle("on",b.dataset.tab===tab));
  document.querySelectorAll("section.view").forEach(s=>s.classList.toggle("on",s.id==="v-"+tab));window.scrollTo({top:0,behavior:"smooth"})}
document.addEventListener("click",e=>{
  const t=e.target.closest("[data-tab],[data-go],[data-open],[data-swap],[data-claude],[data-delev],[data-delextra]");if(!t)return;
  if(t.dataset.tab)go(t.dataset.tab);
  else if(t.dataset.go){e.preventDefault();go(t.dataset.go)}
  else if(t.dataset.open){open[t.dataset.open]=!open[t.dataset.open];renderMenus()}
  else if(t.dataset.swap)swapSlot(t.dataset.swap);
  else if(t.dataset.claude)claudeSlot(t.dataset.claude,t);
  else if(t.dataset.delev){const _b=snap("agenda");state.agenda.events=state.agenda.events.filter(x=>x.id!==t.dataset.delev);save("agenda");render();undoToast("Événement supprimé","agenda",_b)}
  else if(t.dataset.delextra){e.preventDefault();const _b=snap("courses");state.courses.extras=state.courses.extras.filter(x=>x.id!==t.dataset.delextra);save("courses");render();undoToast("Article supprimé","courses",_b)}
});
document.addEventListener("change",e=>{
  const t=e.target;
  if(t.dataset.chk){if(t.checked)state.courses.checked[t.dataset.chk]=true;else delete state.courses.checked[t.dataset.chk];save("courses");render()}
  if(t.dataset.extra){const x=state.courses.extras.find(x=>x.id===t.dataset.extra);if(x){x.done=t.checked;save("courses");render()}}
});
$("#genWeek").onclick=()=>{if(state.menu.weekStart>thisMonday&&!genWeek._ok){genWeek._ok=true;$("#genWeek").textContent="⚠️ Sûr ? Ça remplace le menu calé sur Cookidoo";setTimeout(()=>{genWeek._ok=false;$("#genWeek").textContent="🎲 Nouvelle semaine"},4000);return}genWeek._ok=false;$("#genWeek").textContent="🎲 Nouvelle semaine";generateWeek()};
const genWeek={_ok:false};
document.addEventListener("click",e=>{if(e.target.id!=="clearDone")return;
  state.courses.extras=state.courses.extras.filter(x=>!x.done);
  // les articles du menu cochés restent cochés (ils sont achetés) : on ne fait que vider les ajouts manuels cochés
  save("courses");render();toast("🧹 Liste rangée");
});
$("#addExtra").onsubmit=e=>{e.preventDefault();const v=$("#extraName").value.trim();if(!v)return;
  state.courses.extras.push({id:uid(),name:v.slice(0,80),done:false});$("#extraName").value="";save("courses");render();toast("🛒 Ajouté !")};
$("#evDate").value=ymd(new Date());
$("#evDate").addEventListener("change",()=>{const s=$("#evDate").value,f=$("#evEndDate").value;$("#evEndDate").min=s;if(f&&f<s)$("#evEndDate").value=s});
$("#addEvent").onsubmit=e=>{e.preventDefault();
  const date=$("#evDate").value,time=$("#evTime").value;let endDate=$("#evEndDate").value,endTime=$("#evEndTime").value;
  if(endDate===date)endDate="";
  if((endDate||date)+(endTime||"99")<date+(time||"00")){toast("⏰ La fin est avant le début !");return}
  if(evKind==="run"&&!$("#evRes").hidden&&parseChrono($("#evChrono").value)===null){toast("⏱️ Chrono illisible. Écris 1h45'30 ou 45:30");$("#evChrono").focus();return}
  const data={title:$("#evTitle").value.trim().slice(0,100),date,time,endDate,endTime,who:whoLabel(),whos:[...whoSel],remind:$("#evRemind").value,...runFields()};
  const ed=editingEv&&state.agenda.events.find(x=>x.id===editingEv);
  if(ed)Object.assign(ed,data);else state.agenda.events.push(Object.assign({id:uid()},data));
  const wasEdit=!!ed;resetEvForm();openEvForm(false);save("agenda");render();toast(wasEdit?"✏️ Modifié !":"📅 C'est noté !")};
let editingEv=null;
let evKind="",kindTouched=false;
/* "1h45'30", "1:45:30", "45:30", "45'30", "1h45" → secondes ; 0 si vide, null si illisible */
function parseChrono(t){t=String(t||"").trim().toLowerCase();if(!t)return 0;
  const m=t.match(/^(?:(\d{1,2})\s*[h:]\s*)?(\d{1,2})(?:\s*(?:'|’|:|mn|min|m)\s*(\d{1,2})?\s*(?:''|"|”|s)?)?$/);if(!m)return null;
  let h=+(m[1]||0),mi=+m[2],se=+(m[3]||0);
  if(m[1]!==undefined&&m[3]===undefined&&!t.includes("h")){se=mi;mi=h;h=0}
  if(se>59||(h&&mi>59))return null;const r=h*3600+mi*60+se;return r>0?r:null}
function fmtChrono(s){const h=Math.floor(s/3600),m=Math.floor(s%3600/60),c=String(s%60).padStart(2,"0");return h?`${h}h${String(m).padStart(2,"0")}'${c}`:`${m}'${c}`}
function showRes(){$("#evRes").hidden=!($("#evDate").value&&$("#evDate").value<=ymd(new Date()))}
$("#evDate").addEventListener("change",showRes);
function setKind(k){evKind=k;$("#evRun").hidden=k!=="run";showRes();
  document.querySelectorAll("#evKind [data-kind]").forEach(b=>{const on=b.dataset.kind===k;b.classList.toggle("on",on);b.setAttribute("aria-pressed",on)});
  $("#evTitle").placeholder=k==="run"?"Semi de Royan, trail de Pons…":"Entraînement, dentiste, match…"}
function runFields(){const r=evKind==="run",n=i=>r?Math.max(0,parseFloat($("#"+i).value)||0)||"":"";
  return {kind:evKind,km:n("evKm"),dplus:n("evDplus"),place:r?$("#evPlace").value.trim().slice(0,80):"",lien:r?safeUrl($("#evLien").value.trim()):"",sec:r&&!$("#evRes").hidden?parseChrono($("#evChrono").value)||"":"",rank:$("#evRes").hidden?"":n("evRank")}}
$("#evKind").addEventListener("click",e=>{const b=e.target.closest("[data-kind]");if(b){kindTouched=true;setKind(b.dataset.kind)}});
$("#evTitle").addEventListener("input",()=>{if(!kindTouched)setKind(RUN_RE.test($("#evTitle").value)?"run":"")});
function resetEvForm(){editingEv=null;$("#evRemind").value="15";setKind("");kindTouched=false;["evKm","evDplus","evPlace","evLien","evChrono","evRank"].forEach(i=>$("#"+i).value="");$("#evTitle").value="";$("#evDate").value=ymd(new Date());showRes();$("#evTime").value="";$("#evEndDate").value="";$("#evEndTime").value="";$("#evEndDate").min="";whoSel.clear();renderWhoChips();$("#evSubmit").textContent="➕ Ajouter au planning"}
function editEvent(id){const e=state.agenda.events.find(x=>x.id===id);if(!e)return;
  editingEv=id;$("#evRemind").value=e.remind||"15";setKind(e.kind||"");kindTouched=true;$("#evKm").value=e.km||"";$("#evDplus").value=e.dplus||"";$("#evPlace").value=e.place||"";$("#evLien").value=e.lien||"";$("#evChrono").value=e.sec>0?fmtChrono(e.sec):"";$("#evRank").value=e.rank||"";$("#evTitle").value=e.title||"";$("#evDate").value=e.date||"";$("#evTime").value=e.time||"";$("#evEndDate").value=e.endDate||"";$("#evEndTime").value=e.endTime||"";$("#evEndDate").min=e.date||"";showRes();
  whoSel.clear();const all=people();
  if(Array.isArray(e.whos)&&e.whos.length)e.whos.forEach(p=>{if(all.includes(p))whoSel.add(p)});
  else if(e.who&&e.who!=="Toute la famille")String(e.who).split(/,\s*| et /).forEach(p=>{if(all.includes(p.trim()))whoSel.add(p.trim())});
  renderWhoChips();$("#evSubmit").textContent="💾 Enregistrer les modifications";
  go("agenda");openEvForm(true);$("#evToggle").textContent="✕ Annuler";window.scrollTo({top:0,behavior:"smooth"})}
document.addEventListener("click",e=>{const b=e.target.closest("[data-editev]");if(b)editEvent(b.dataset.editev)});
