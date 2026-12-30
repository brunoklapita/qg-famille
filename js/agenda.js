/* ===== Agenda : « Qui ? » à choix multiples ===== */
const BASE_PEOPLE=["Bruno","Sylvia","Doris","Malo"];
const whoSel=new Set();
function people(){return BASE_PEOPLE.concat((state.agenda.people||[]).filter(p=>!BASE_PEOPLE.includes(p)))}
function whoLabel(){const all=people();if(!whoSel.size||all.every(p=>whoSel.has(p)))return "Toute la famille";return all.filter(p=>whoSel.has(p)).join(", ")}
function renderWhoChips(){
  const all=people(),allOn=all.length&&all.every(p=>whoSel.has(p));
  $("#evWhoChips").innerHTML=`<button type="button" class="chip ${allOn?"on":""}" data-who="*">👨‍👩‍👧‍👦 Toute la famille</button>`+
    all.map(p=>`<button type="button" class="chip ${whoSel.has(p)?"on":""}" data-who="${esc(p)}">${esc(p)}</button>`).join("")+
    `<button type="button" class="chip" data-who="+">＋ Quelqu'un d'autre</button>`;
}
$("#evWhoChips").addEventListener("click",e=>{const b=e.target.closest("[data-who]");if(!b)return;const w=b.dataset.who;
  if(w==="*"){const all=people();const allOn=all.every(p=>whoSel.has(p));whoSel.clear();if(!allOn)all.forEach(p=>whoSel.add(p))}
  else if(w==="+"){$("#evNewWho").style.display="";$("#evNewName").focus();return}
  else whoSel.has(w)?whoSel.delete(w):whoSel.add(w);
  renderWhoChips()});
function addPerson(){const n=$("#evNewName").value.trim().slice(0,20);if(!n)return;
  state.agenda.people=state.agenda.people||[];if(!people().includes(n)){state.agenda.people.push(n);save("agenda")}
  whoSel.add(n);$("#evNewName").value="";$("#evNewWho").style.display="none";renderWhoChips()}
$("#evNewOk").onclick=addPerson;
$("#evNewName").addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();addPerson()}});
const baseRender2=render;render=function(){baseRender2();renderWhoChips()};

/* ===== Codes individuels des enfants (parents) ===== */
async function loadKids(){
  if(ROLE!=="parent")return;
  const {status,j}=await api("api.php?action=kids").catch(()=>({status:0}));if(status!==200)return;renderKids(j)}
function renderKids(j){
  $("#kidCodes").innerHTML=(j.kids.length?j.kids.map(n=>`<div class="ev"><div class="what"><b>${esc(n)}</b><div class="who">🔑 code personnel actif</div></div><button class="del" data-kdel="${esc(n)}" title="Supprimer ce code">✕</button></div>`).join(""):'<div class="empty">Aucun code personnel pour l\'instant.</div>')
    +(j.shared?`<div class="small" style="margin-top:8px">⚠️ L'ancien <b>code enfants commun</b> marche encore. Il sera désactivé automatiquement dès le premier code personnel enregistré.</div>`:"");
  const sel=$("#kName"),cur=sel.value,names=people().filter(p=>!["Bruno","Sylvia"].includes(p));
  sel.innerHTML=names.map(p=>`<option>${esc(p)}</option>`).join("");if(names.includes(cur))sel.value=cur;
}
$("#kidForm").onsubmit=async e=>{e.preventDefault();
  const {status,j}=await api("api.php?action=kids",{method:"POST",body:JSON.stringify({op:"set",name:$("#kName").value,code:$("#kCode").value})}).catch(()=>({status:0,j:null}));
  $("#kCode").value="";
  if(status===200){renderKids(j);toast("🔑 Code de "+$("#kName").value+" enregistré")}else toast("❌ "+((j&&j.message)||"Impossible d'enregistrer"))};
document.addEventListener("click",async e=>{const b=e.target.closest("[data-kdel]");if(!b)return;
  if(!b.dataset.sure){b.dataset.sure="1";b.textContent="Sûr ?";setTimeout(()=>{if(b.isConnected){delete b.dataset.sure;b.textContent="✕"}},3000);return}
  const {status,j}=await api("api.php?action=kids",{method:"POST",body:JSON.stringify({op:"delete",name:b.dataset.kdel})}).catch(()=>({status:0}));
  if(status===200){renderKids(j);toast("Code supprimé")}});

/* ===== Anniversaires ===== */
function nextBday(x){
  const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(x.date||"");if(!m)return null;
  const y=+m[1],mo=+m[2]-1,da=+m[3],t=new Date();t.setHours(0,0,0,0);
  for(let yr=t.getFullYear();yr<=t.getFullYear()+1;yr++){
    const d=(mo===1&&da===29&&new Date(yr,1,29).getMonth()!==1)?new Date(yr,1,28):new Date(yr,mo,da);
    if(d>=t)return{d,days:Math.round((d-t)/86400000),age:x.noyear?null:yr-y}}
  return null}
function bdayWhen(n){return n.days===0?"🎉 Aujourd'hui !":n.days===1?"demain":"dans "+n.days+" jours"}
function renderAnniv(){
  const list=(state.anniv.items||[]).map(x=>({x,n:nextBday(x)})).filter(o=>o.n).sort((a,b)=>a.n.days-b.n.days);
  $("#annivList").innerHTML=list.length?list.map(({x,n})=>`<div class="ev"><span class="dot ${n.days<=7?"warn":""}"></span><div class="what"><div style="font-weight:800">🎂 ${esc(x.name)}${n.age!==null?` <span class="muted small">${n.age} ans</span>`:""}</div><div class="who">${n.d.toLocaleDateString("fr-FR",{weekday:"long",day:"numeric",month:"long"})} · ${bdayWhen(n)}</div></div>
    <button class="del" data-act="adel" data-id="${esc(x.id)}" title="Supprimer">✕</button></div>`).join(""):'<div class="empty">Aucun anniversaire noté. Ajoute Mamie avant qu\'elle ne te le reproche. 😄</div>';
  const nx=list[0];
  $("#tileAnniv").textContent=nx?`${nx.x.name} · ${nx.n.days===0?"aujourd'hui":"J-"+nx.n.days}`:"à remplir";
  const card=document.getElementById("homeAnniv");
  const soon=list.filter(o=>o.n.days<=30).slice(0,3);
  const html=soon.length?`<div class="card" id="homeAnniv" style="${soon[0].n.days===0?"border:2px solid var(--sun,#f2a33a)":""}"><h2>🎂 Anniversaires</h2>${soon.map(({x,n})=>`<div style="font-weight:800">${esc(x.name)}${n.age!==null?` <span class="muted small">${n.age} ans</span>`:""}</div><div class="muted small" style="margin-bottom:6px">${bdayWhen(n)}</div>`).join("")}<div class="row" style="margin-top:6px"><button class="btn tiny ghost" data-go="anniv">Voir la liste</button></div></div>`:"";
  if(card)card.remove();if(html)$("#v-home").insertAdjacentHTML("afterbegin",html)}
const baseRender3=render;render=function(){baseRender3();renderAnniv()};
$("#addAnniv").onsubmit=e=>{e.preventDefault();
  state.anniv.items.push({id:uid(),name:$("#aName").value.trim().slice(0,60),date:$("#aDate").value,noyear:$("#aNoYear").checked});
  $("#aName").value="";$("#aDate").value="";$("#aNoYear").checked=false;save("anniv");render();toast("🎂 Anniversaire ajouté !")};
document.addEventListener("click",e=>{const t=e.target.closest("[data-act=adel]");if(!t)return;
  const _b=snap("anniv");state.anniv.items=state.anniv.items.filter(x=>x.id!==t.dataset.id);save("anniv");render();undoToast("Anniversaire supprimé","anniv",_b)});

/* ===== Course à pied (lit les événements kind:"run" de l'agenda) ===== */
function runRow(e,past){const link=safeUrl(e.lien),d=parseYmd(e.date);
  return `<div class="ev"><div class="when"><span>${d.toLocaleDateString("fr-FR",{month:"short"})}</span><b>${d.getDate()}</b><span>${d.getFullYear()}</span></div>
  <div class="what"><div style="font-weight:800">${esc(e.title)}</div><div class="who">${[runFacts(e),e.time?"🕒 "+esc(e.time):"",esc(e.who)].filter(Boolean).join(" · ")}</div>${link&&!past?`<a class="small" href="${esc(link)}" target="_blank" rel="noopener">🔗 Site de la course</a>`:""}${past?runResult(e):""}</div>
  <button class="del" data-editev="${esc(e.id)}" title="Modifier">✏️</button><button class="del" data-delev="${esc(e.id)}" title="Supprimer">✕</button></div>`}
function runResult(e){if(!(e.sec>0)&&!(e.rank>0))return`<button class="btn tiny ghost" style="margin-top:6px" data-editev="${esc(e.id)}">⏱️ Noter le chrono</button>`;
  const p=e.sec>0&&e.km>0?Math.round(e.sec/e.km):0;
  return `<div style="font-weight:800;color:var(--sea)">${[e.sec>0?"⏱️ "+fmtChrono(e.sec):"",e.rank>0?"🏅 "+frNum(e.rank)+(+e.rank===1?"er":"e"):""].filter(Boolean).join(" · ")}${p?` <span class="muted small">(${fmtChrono(p)}/km)</span>`:""}</div>`}
const REC_DIST=[["5 km",5,.05],["10 km",10,.1],["15 km",15,.1],["20 km",20,.1],["Semi",21.1,.1],["Marathon",42.195,.2]];
function runRecords(past){const best={};
  past.forEach(e=>{if(!(e.sec>0)||e.dplus>=300||/\b(trail|cross)\b/i.test(e.title||""))return;
    const i=REC_DIST.findIndex(d=>Math.abs(e.km-d[1])<=d[2]+1e-9);if(i<0)return;
    const k=i+"|"+e.who;if(!best[k]||e.sec<best[k].e.sec)best[k]={i,e}});
  return Object.values(best).sort((a,b)=>a.i-b.i||a.e.sec-b.e.sec)}
function renderRun(){
  const t=ymd(new Date()),by=(a,b)=>(a.date+(a.time||"")).localeCompare(b.date+(b.time||"")),evs=state.agenda.events||[];
  const all=evs.filter(isRun),next=all.filter(e=>(e.endDate||e.date)>=t).sort(by),past=all.filter(e=>(e.endDate||e.date)<t).sort(by).reverse();
  const n=next[0],j=n?daysTo(parseYmd(n.date)):0;
  $("#runNext").innerHTML=n?`<div class="muted small">Prochain dossard</div><div class="big">${j<=0?"C'est aujourd'hui !":"J-"+j}</div><div style="font-weight:800">${esc(n.title)}</div><div class="muted small">${[esc(shortDay(n.date)),runFacts(n)].filter(Boolean).join(" · ")}</div>`:'<div class="empty">Aucune course prévue. Les baskets prennent la poussière. 👟</div>';
  $("#runList").innerHTML=next.map(e=>runRow(e)).join("")||'<div class="empty">Ajoute une course ici ou depuis l\'agenda.</div>';
  $("#runPastCard").hidden=!past.length;$("#runPast").innerHTML=past.map(e=>runRow(e,true)).join("");
  const rec=runRecords(past);$("#runRecCard").hidden=!rec.length;
  $("#runRec").innerHTML=rec.map(({i,e})=>`<div class="ev"><div class="hour" style="min-width:76px">${REC_DIST[i][0]}</div><div class="what"><div style="font-weight:800">${fmtChrono(e.sec)} <span class="muted small">(${fmtChrono(Math.round(e.sec/e.km))}/km)</span></div><div class="who">${esc(e.who)} · ${esc(e.title)}, ${parseYmd(e.date).getFullYear()}</div></div></div>`).join("");
  const guess=evs.filter(e=>e.kind===undefined&&RUN_RE.test(e.title||"")).sort(by);
  $("#runGuessCard").hidden=!guess.length;
  $("#runGuess").innerHTML=guess.map(e=>`<div class="ev"><div class="what"><div style="font-weight:800">${esc(e.title)}</div><div class="who">${esc(shortDay(e.date))}</div></div><button class="btn tiny" data-torun="${esc(e.id)}">🏃 Oui</button><button class="btn tiny ghost" data-notrun="${esc(e.id)}">Non</button></div>`).join("")}
/* Import : une course par ligne. Une course déjà notée (même jour, même personne) est complétée, pas doublée. */
function parseRuns(txt){return txt.split(/\r?\n/).map(l=>l.trim()).filter(Boolean).map(line=>{
  const c=line.split(";").map(x=>x.trim()),num=v=>Math.max(0,parseFloat(String(v||"").replace(",","."))||0)||"";
  const fr=(c[0]||"").match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/),date=fr?`${fr[3]}-${fr[2].padStart(2,"0")}-${fr[1].padStart(2,"0")}`:c[0];
  const okDate=/^\d{4}-\d{2}-\d{2}$/.test(date)&&ymd(parseYmd(date))===date,sec=parseChrono(c[4]);
  if(!okDate)return{line,err:"date illisible"};if(!c[1])return{line,err:"nom manquant"};if(sec===null)return{line,err:"chrono illisible"};
  const who=(c[7]||"Toute la famille").slice(0,60);
  const data={title:c[1].slice(0,100),date,kind:"run",km:num(c[2]),dplus:num(c[3]),sec:sec||"",rank:num(c[5]),place:(c[6]||"").slice(0,80),who,whos:people().includes(who)?[who]:[]};
  const same=state.agenda.events.find(e=>e.date===date&&(isRun(e)||RUN_RE.test(e.title||""))&&(e.who===who||(e.whos||[]).includes(who)||e.who==="Toute la famille"));
  return{data,same}})}
$("#runImpTxt").addEventListener("input",()=>{$("#runImpOut").innerHTML=""});
$("#runImpCheck").onclick=()=>{const r=parseRuns($("#runImpTxt").value),bad=r.filter(x=>x.err).length,out=$("#runImpOut");
  if(!r.length){out.innerHTML='<div class="empty">Colle d\'abord ta liste.</div>';return}
  out.innerHTML=r.map(x=>x.err?`<div class="ev"><div class="what"><div style="color:var(--coral);font-weight:800">⚠️ ${esc(x.err)}</div><div class="who">${esc(x.line)}</div></div></div>`:
    `<div class="ev"><div class="what"><div style="font-weight:800">${esc(x.data.title)}</div><div class="who">${[esc(parseYmd(x.data.date).toLocaleDateString("fr-FR")),runFacts(x.data),x.data.sec?"⏱️ "+fmtChrono(x.data.sec):"",esc(x.data.who)].filter(Boolean).join(" · ")}</div>${x.same?`<div class="small" style="color:var(--sea);font-weight:700">↻ complète « ${esc(x.same.title)} »</div>`:""}</div></div>`).join("")+
    (bad?`<div class="small" style="color:var(--coral);font-weight:800;margin-top:8px">Corrige ${bad>1?"les lignes signalées":"la ligne signalée"} avant d'importer.</div>`:`<button type="button" class="btn" id="runImpGo" style="width:100%;margin-top:8px">✅ Importer ${r.length} course${r.length>1?"s":""}</button>`)};
$("#runImpOut").addEventListener("click",e=>{if(e.target.id!=="runImpGo")return;
  const r=parseRuns($("#runImpTxt").value);if(!r.length||r.some(x=>x.err))return;const before=snap("agenda");
  r.forEach(({data,same})=>{if(same)Object.keys(data).forEach(k=>{if(data[k]!==""&&!(Array.isArray(data[k])&&!data[k].length))same[k]=data[k]});
    else state.agenda.events.push(Object.assign({id:uid(),time:"",endDate:"",endTime:"",lien:""},data))});
  $("#runImpTxt").value="";$("#runImpOut").innerHTML="";$("#runImp").open=false;save("agenda");render();window.scrollTo({top:0,behavior:"smooth"});undoToast(`${r.length} course${r.length>1?"s":""} importée${r.length>1?"s":""}`,"agenda",before)});
const baseRender4=render;render=function(){baseRender4();renderRun()};
document.addEventListener("click",e=>{
  if(e.target.closest("[data-newrun]")){resetEvForm();kindTouched=true;setKind("run");go("agenda");openEvForm(true);return}
  const b=e.target.closest("[data-torun],[data-notrun]");if(!b)return;
  const yes=!!b.dataset.torun,x=state.agenda.events.find(v=>v.id===(b.dataset.torun||b.dataset.notrun));if(!x)return;
  x.kind=yes?"run":"";const m=yes&&String(x.title).match(/(\d+(?:[.,]\d+)?)\s?km/i);if(m&&!x.km)x.km=parseFloat(m[1].replace(",","."));
  save("agenda");render();toast(yes?"🏃 Rangé avec les courses !":"👌 Il reste dans l'agenda")});
