/* ================= MODULES : NOËL, STOCK, MAISON, SORTIES ================= */
Object.assign(state,{noel:{budget:0,gifts:[]},stock:{items:[]},maison:{tasks:[],contacts:[]},sorties:{items:[]},anniv:{items:[]}});
DOCS.push("noel","stock","maison","sorties","voeux","anniv");
const SUBVIEWS=["noel","stock","maison","sorties","voeux","anniv"];
let outFilter="todo";

function norm(s){return String(s||"").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g,"").replace(/s\b/g,"").trim()}
function inStock(name){const n=norm(name);if(n.length<3)return null;
  return state.stock.items.find(it=>{const m=norm(it.name);return m.length>=3&&(n.includes(m)||m.includes(n))})||null}
function addMonths(d,m){const x=new Date(d);x.setMonth(x.getMonth()+m);return x}
function daysTo(d){const t=new Date();t.setHours(0,0,0,0);return Math.round((d-t)/86400000)}
function xmasDate(){const n=new Date();let d=new Date(n.getFullYear(),11,25);if(daysTo(d)<0)d=new Date(n.getFullYear()+1,11,25);return d}
const GSTAT=[["idee","💡 Idée"],["trouve","🔎 Trouvé"],["commande","📦 Commandé"],["emballe","🎁 Emballé"]];
const ZONES=[["congelo","🧊 Congélo"],["frigo","🥶 Frigo"],["placard","🥫 Placard"]];
const TASK_SUGG=[["Entretien chaudière / pompe à chaleur",12],["Ramonage",12],["Entretien de la clim",12],["Piles des détecteurs de fumée",12],["Nettoyage des gouttières",12],["Filtre de la hotte",3],["Purge des radiateurs",12]];
const OUT_SUGG=[["Aquarium de La Rochelle","🎉 Sortie"],["Zoo de La Palmyre","🎉 Sortie"],["Balade à vélo sur l'île de Ré","🌳 Balade"],["Fort Boyard vu depuis Fouras","🌳 Balade"],["Nouveau parcours Terra Aventura","🧭 Terra Aventura"],["Voyage au Maroc (2-3 jours)","✈️ Voyage"]];
const fmtD=s=>parseYmd(s).toLocaleDateString("fr-FR",{day:"numeric",month:"short",year:"numeric"});
const euro=n=>(Math.round(n*100)/100).toLocaleString("fr-FR",{minimumFractionDigits:0,maximumFractionDigits:2})+" €";

function renderNoel(){
  const d=daysTo(xmasDate()),g=state.noel.gifts;
  $("#noelCount").textContent=d===0?"🎅 C'est aujourd'hui !":"J-"+d;
  const spent=g.reduce((s,x)=>s+(+x.prix||0),0),b=+state.noel.budget||0;
  if(document.activeElement!==$("#noelBudget"))$("#noelBudget").value=b||"";
  $("#noelSpent").innerHTML=`<b>${euro(spent)}</b>${b?` / ${euro(b)}`:""}`;
  const pct=b?Math.min(100,spent/b*100):0;$("#noelBar").style.width=pct+"%";$("#noelBar").style.background=spent>b&&b?"var(--coral)":"var(--leaf)";
  const people=[...new Set(g.map(x=>x.pour))].sort((a,b)=>a.localeCompare(b));
  $("#giftList").innerHTML=people.length?people.map(p=>{const list=g.filter(x=>x.pour===p);const tot=list.reduce((s,x)=>s+(+x.prix||0),0);
    return `<div class="card"><div class="row"><h2 style="margin:0">${esc(p)}</h2><span class="spacer"></span><span class="muted small">${euro(tot)}</span></div>
    ${list.map(x=>{const st=GSTAT.find(s=>s[0]===x.statut)||GSTAT[0];
      return `<div class="ev"><div class="what"><div style="font-weight:800">${esc(x.idee)}</div><div class="who">${x.prix?euro(+x.prix):"prix à voir"}</div></div>
      <button class="stat st-${st[0]}" data-act="gstat" data-id="${esc(x.id)}">${st[1]}</button><button class="del" data-act="gdel" data-id="${esc(x.id)}" title="Supprimer">✕</button></div>`}).join("")}</div>`}).join("")
    :'<div class="card"><div class="empty">Aucun cadeau pour l\'instant. Le Père Noël attend tes instructions.</div></div>';
  const left=g.filter(x=>x.statut!=="emballe").length;
  $("#tileNoel").textContent=`J-${d} · ${g.length} cadeau${g.length>1?"x":""}`;
  return {d,left,total:g.length};
}
function renderStock(){
  const it=state.stock.items;
  $("#stockList").innerHTML=it.length?ZONES.map(([z,lbl])=>{const l=it.filter(x=>x.zone===z);if(!l.length)return"";
    return `<div class="aisle">${lbl}</div>`+l.map(x=>`<div class="check"><span class="lbl">${esc(x.name)}</span><span class="qty">${esc(x.qty||"")}</span><button class="btn tiny ghost" data-act="sdel" data-id="${esc(x.id)}">Utilisé ✓</button></div>`).join("")}).join("")
    :'<div class="empty">Rien de noté. Le congélo est un mystère… ou il est vide.</div>';
  $("#tileStock").textContent=it.length?`${it.length} article${it.length>1?"s":""} en stock`:"vide pour l'instant";
}
function taskInfo(t){const next=t.last?addMonths(parseYmd(t.last),+t.every):null;const d=next?daysTo(next):null;return {next,d}}
function renderMaison(){
  const ts=state.maison.tasks.map(t=>({t,...taskInfo(t)})).sort((a,b)=>(a.d??-9999)-(b.d??-9999));
  $("#taskList").innerHTML=ts.length?ts.map(({t,next,d})=>{
    const cls=d===null||d<0?"late":d<=30?"soon":"ok";
    const txt=d===null?"Date inconnue : à planifier":d<0?`En retard de ${-d} jour${-d>1?"s":""}`:d===0?"C'est aujourd'hui":`Dans ${d} jour${d>1?"s":""} (${next.toLocaleDateString("fr-FR",{day:"numeric",month:"short",year:"numeric"})})`;
    const ev=t.every>=12?(t.every===12?"tous les ans":`tous les ${esc(t.every/12)} ans`):(t.every===1?"tous les mois":`tous les ${esc(t.every)} mois`);
    return `<div class="ev"><span class="dot ${cls}"></span><div class="what"><div style="font-weight:800">${esc(t.name)}</div><div class="who">${txt} · ${ev}${t.last?" · fait le "+fmtD(t.last):""}</div></div>
    <button class="btn tiny" data-act="tdone" data-id="${esc(t.id)}">✅ Fait</button><button class="del" data-act="tdel" data-id="${esc(t.id)}" title="Supprimer">✕</button></div>`}).join("")
    :'<div class="empty">Aucun entretien noté. Pioche dans les suggestions juste en dessous.</div>';
  const have=new Set(state.maison.tasks.map(t=>t.name));
  $("#taskSugg").innerHTML=TASK_SUGG.filter(s=>!have.has(s[0])).map((s,i)=>`<button class="chip" data-act="tsugg" data-i="${TASK_SUGG.indexOf(s)}">+ ${esc(s[0])}</button>`).join("");
  const cs=state.maison.contacts;
  $("#contactList").innerHTML=cs.length?cs.map(c=>`<div class="ev"><div class="what"><div style="font-weight:800">${esc(c.name)} <span class="muted small">${esc(c.job||"")}</span></div><div class="who">📞 ${esc(c.tel||"—")}</div></div>
    ${c.tel?`<button class="btn tiny ghost" data-act="ccopy" data-id="${esc(c.id)}">Copier</button>`:""}<button class="del" data-act="cdel" data-id="${esc(c.id)}" title="Supprimer">✕</button></div>`).join("")
    :'<div class="empty">Aucun contact. Le jour où la chaudière lâche, tu seras content de l\'avoir noté.</div>';
  const late=ts.filter(x=>x.d===null||x.d<0).length,soon=ts.filter(x=>x.d!==null&&x.d>=0&&x.d<=30).length;
  $("#tileMaison").textContent=ts.length?(late?`⚠️ ${late} en retard`:soon?`${soon} à prévoir ce mois-ci`:"Tout est à jour 👌"):"rien de noté";
  return {ts,late,soon};
}
function renderSorties(){
  const all=state.sorties.items,list=all.filter(x=>outFilter==="done"?x.done:!x.done).sort((a,b)=>(a.date||"9999").localeCompare(b.date||"9999"));
  $("#ofTodo").className="btn tiny"+(outFilter==="todo"?"":" ghost");$("#ofDone").className="btn tiny"+(outFilter==="done"?"":" ghost");
  $("#outList").innerHTML=list.length?list.map(x=>`<div class="ev"><input type="checkbox" class="big-check" data-act="otog" data-id="${esc(x.id)}" ${x.done?"checked":""} title="Fait">
    <div class="what"><div style="font-weight:800">${esc(x.title)}</div><div class="who">${esc(x.type)}${x.date?" · 📅 "+fmtD(x.date):""}${x.note?" · "+esc(x.note):""}</div></div>
    ${x.date&&!x.done&&!state.agenda.events.some(e=>e.src===x.id)?`<button class="btn tiny ghost" data-act="oagenda" data-id="${esc(x.id)}">→ Agenda</button>`:""}
    <button class="del" data-act="odel" data-id="${esc(x.id)}" title="Supprimer">✕</button></div>`).join("")
    :`<div class="empty">${outFilter==="done"?"Aucune sortie cochée pour l'instant.":"Aucune idée en attente. Les suggestions sont là pour ça !"}</div>`;
  const have=new Set(all.map(x=>x.title));
  $("#outSugg").innerHTML=OUT_SUGG.filter(s=>!have.has(s[0])).map(s=>`<button class="chip" data-act="osugg" data-i="${OUT_SUGG.indexOf(s)}">+ ${esc(s[0])}</button>`).join("");
  const todo=all.filter(x=>!x.done).length;
  $("#tileSorties").textContent=todo?`${todo} idée${todo>1?"s":""} en attente`:"à remplir";
}
function renderHomeExtra(n,m){
  const tl=m.ts.find(x=>x.d===null||x.d<=30);
  $("#homeExtra").innerHTML=`<div class="card parent-only noel-only"><h2>🎄 Noël</h2><div class="big">J-${n.d}</div><div class="muted small">${n.total?`${n.left} cadeau${n.left>1?"x":""} pas encore emballé${n.left>1?"s":""}`:"aucun cadeau noté"}</div><div class="row" style="margin-top:10px"><button class="btn tiny ghost" data-go="noel">Ouvrir</button></div></div>
  <div class="card kid-only noel-only"><h2>🎅 Père Noël</h2><div class="big">J-${n.d}</div><div class="muted small">${(state.voeux.items||[]).length} envie${(state.voeux.items||[]).length>1?"s":""} sur la liste</div><div class="row" style="margin-top:10px"><button class="btn tiny ghost" data-go="voeux">Ma liste</button></div></div>
  <div class="card"><h2>🏠 Maison</h2>${tl?`<div style="font-weight:800">${esc(tl.t.name)}</div><div class="muted small">${tl.d===null?"à planifier":tl.d<0?"en retard !":"dans "+tl.d+" j"}</div>`:`<div class="big">👌</div><div class="muted small">${m.ts.length?"rien d'urgent":"aucun entretien noté"}</div>`}<div class="row" style="margin-top:10px"><button class="btn tiny ghost" data-go="maison">Ouvrir</button></div></div>`;
}
/* Noël n'apparaît que du 1er novembre au 31 décembre. Les listes restent enregistrées toute l'année. */
const noelSaison=()=>new Date().getMonth()>=10;
function renderExtra(){document.body.classList.toggle("noel",noelSaison());const n=renderNoel();renderStock();const m=renderMaison();renderSorties();renderVoeux();renderHomeExtra(n,m)}
const baseRender=render;render=function(){baseRender();renderExtra()};
go=function(tab){const navTab=SUBVIEWS.includes(tab)?"plus":tab;
  document.querySelectorAll("nav.tabs button").forEach(b=>b.classList.toggle("on",b.dataset.tab===navTab));
  document.querySelectorAll("section.view").forEach(s=>s.classList.toggle("on",s.id==="v-"+tab));window.scrollTo({top:0,behavior:"smooth"})};


/* ===== Liste au Père Noël ===== */
state.voeux={items:[]};
const safeUrl=u=>/^https?:\/\/[^\s"'<>]+$/i.test(u||"")?u:"";
function giftForWish(id){return state.noel.gifts.find(g=>g.voeu===id)}
function renderVoeux(){
  const it=state.voeux.items||[];
  $("#wPourLbl").style.display=KID?"none":"";
  const sel=$("#wPour"),cur=sel.value;const opts=people();sel.innerHTML=opts.map(p=>`<option>${esc(p)}</option>`).join("");if(opts.includes(cur))sel.value=cur;else if(opts.includes("Doris"))sel.value="Doris";
  $("#voeuxCount").textContent="J-"+daysTo(xmasDate());
  const who=[...new Set(it.map(x=>x.pour))].sort((a,b)=>a.localeCompare(b));
  const line=(x,parent)=>{const g=parent&&giftForWish(x.id),u=safeUrl(x.lien);
    return `<div class="ev"><div class="what"><div style="font-weight:800">${x.star?'<span class="wish-star">⭐</span> ':""}${esc(x.titre)}</div><div class="who">${x.prix?"≈ "+euro(+x.prix):"prix inconnu"}${u?` · <a href="${esc(u)}" target="_blank" rel="noopener noreferrer" style="color:var(--sea);font-weight:800">voir le lien</a>`:""}</div></div>
      ${parent?(g?`<span class="stat st-${esc(g.statut)}">${(GSTAT.find(s=>s[0]===g.statut)||GSTAT[0])[1]}</span>`:`<button class="btn tiny" data-act="wtake" data-id="${esc(x.id)}">🎁 Je m'en occupe</button>`)
        :`<button class="del" data-act="wdel" data-id="${esc(x.id)}" title="Retirer">✕</button>`}</div>`};
  $("#wishList").innerHTML=who.length?who.map(p=>`<div class="card"><h2>${esc(p)}</h2>${it.filter(x=>x.pour===p).sort((a,b)=>(b.star?1:0)-(a.star?1:0)).map(x=>line(x,false)).join("")}</div>`).join("")
    :'<div class="card"><div class="empty">La liste est vide. Le Père Noël attend ta lettre ! ✉️</div></div>';
  $("#wishParent").innerHTML=`<h2>🎅 Les listes des enfants</h2>`+(who.length?who.map(p=>`<div class="aisle">${esc(p)}</div>`+it.filter(x=>x.pour===p).sort((a,b)=>(b.star?1:0)-(a.star?1:0)).map(x=>line(x,true)).join("")).join("")
    :'<div class="empty">Pas encore de liste. Les enfants l\'écrivent dans ✨ Plus → 🎅 Liste au Père Noël.</div>');
  $("#tileVoeux").textContent=it.length?`${it.length} envie${it.length>1?"s":""}`:"à écrire !";
}
$("#addWish").onsubmit=e=>{e.preventDefault();const lien=$("#wLien").value.trim();
  if(lien&&!safeUrl(lien)){toast("Le lien doit commencer par https://");return}
  state.voeux.items=state.voeux.items||[];
  state.voeux.items.push({id:uid(),pour:(KID||$("#wPour").value).slice(0,20),titre:$("#wTitre").value.trim().slice(0,100),prix:parseFloat($("#wPrix").value)||0,lien:lien.slice(0,300),star:$("#wStar").checked});
  ["#wTitre","#wPrix","#wLien"].forEach(s=>$(s).value="");$("#wStar").checked=false;save("voeux");render();toast("🛷 Envoyé au Père Noël !")};
document.addEventListener("click",e=>{const t=e.target.closest("[data-act=wdel],[data-act=wtake]");if(!t)return;const id=t.dataset.id;
  if(t.dataset.act==="wdel"){{const _b=snap("voeux");state.voeux.items=state.voeux.items.filter(x=>x.id!==id);save("voeux");render();undoToast("Envie retirée","voeux",_b)}}
  else{const w=state.voeux.items.find(x=>x.id===id);if(!w||giftForWish(id))return;state.noel.gifts.push({id:uid(),pour:w.pour,idee:w.titre,prix:+w.prix||0,statut:"idee",voeu:w.id});save("noel");render();toast("🎁 Ajouté à tes cadeaux (chut !)")}
});
document.addEventListener("click",async e=>{
  const t=e.target.closest("[data-act],[data-outf]");if(!t)return;
  if(t.dataset.outf){outFilter=t.dataset.outf;renderSorties();return}
  const id=t.dataset.id,a=t.dataset.act;
  if(a==="gstat"){const g=state.noel.gifts.find(x=>x.id===id);const i=GSTAT.findIndex(s=>s[0]===g.statut);g.statut=GSTAT[(i+1)%GSTAT.length][0];save("noel");render();if(g.statut==="emballe")toast("🎁 Emballé, c'est pesé !")}
  else if(a==="gdel"){{const _b=snap("noel");state.noel.gifts=state.noel.gifts.filter(x=>x.id!==id);save("noel");render();undoToast("Cadeau supprimé","noel",_b)}}
  else if(a==="sdel"){const it=state.stock.items.find(x=>x.id===id);const _b=snap("stock");state.stock.items=state.stock.items.filter(x=>x.id!==id);save("stock");render();undoToast(`${it?it.name:"Article"} : utilisé`,"stock",_b)}
  else if(a==="tdone"){const tk=state.maison.tasks.find(x=>x.id===id);tk.last=ymd(new Date());save("maison");render();toast("✅ Noté. Rendez-vous au prochain !")}
  else if(a==="tdel"){{const _b=snap("maison");state.maison.tasks=state.maison.tasks.filter(x=>x.id!==id);save("maison");render();undoToast("Entretien supprimé","maison",_b)}}
  else if(a==="tsugg"){const s=TASK_SUGG[+t.dataset.i];state.maison.tasks.push({id:uid(),name:s[0],every:s[1],last:""});save("maison");render();toast("Ajouté : indique la date du dernier passage avec ✅ ou en le recréant")}
  else if(a==="cdel"){{const _b=snap("maison");state.maison.contacts=state.maison.contacts.filter(x=>x.id!==id);save("maison");render();undoToast("Contact supprimé","maison",_b)}}
  else if(a==="ccopy"){const c=state.maison.contacts.find(x=>x.id===id);try{await navigator.clipboard.writeText(c.tel);toast("📋 Numéro copié")}catch(err){toast("Copie impossible ici : "+c.tel)}}
  else if(a==="osugg"){const s=OUT_SUGG[+t.dataset.i];state.sorties.items.push({id:uid(),title:s[0],type:s[1],date:"",note:"",done:false});save("sorties");render();toast("🗺️ Ajouté aux idées")}
  else if(a==="odel"){{const _b=snap("sorties");state.sorties.items=state.sorties.items.filter(x=>x.id!==id);save("sorties");render();undoToast("Sortie supprimée","sorties",_b)}}
  else if(a==="oagenda"){const o=state.sorties.items.find(x=>x.id===id);state.agenda.events.push({id:uid(),src:o.id,title:o.title,date:o.date,time:"",who:"Toute la famille"});save("agenda");render();toast("📅 Ajouté à l'agenda familial")}
});
document.addEventListener("change",e=>{const t=e.target;
  if(t.dataset.act==="otog"){const o=state.sorties.items.find(x=>x.id===t.dataset.id);o.done=t.checked;save("sorties");render();if(o.done)toast("🎉 Encore un bon souvenir !")}
});
$("#noelBudget").onchange=e=>{state.noel.budget=Math.max(0,+e.target.value||0);save("noel");render()};
$("#addGift").onsubmit=e=>{e.preventDefault();state.noel.gifts.push({id:uid(),pour:$("#gPour").value.trim().slice(0,40),idee:$("#gIdee").value.trim().slice(0,100),prix:parseFloat($("#gPrix").value)||0,statut:"idee"});
  $("#gIdee").value="";$("#gPrix").value="";save("noel");render();toast("🎁 Noté pour le Père Noël")};
$("#addStock").onsubmit=e=>{e.preventDefault();state.stock.items.push({id:uid(),name:$("#sName").value.trim().slice(0,60),qty:$("#sQty").value.trim().slice(0,30),zone:$("#sZone").value});
  $("#sName").value="";$("#sQty").value="";save("stock");render();toast("🧊 Rangé !")};
$("#addTask").onsubmit=e=>{e.preventDefault();state.maison.tasks.push({id:uid(),name:$("#tName").value.trim().slice(0,80),every:+$("#tEvery").value,last:$("#tLast").value||""});
  $("#tName").value="";$("#tLast").value="";save("maison");render();toast("🏠 Entretien ajouté")};
$("#addContact").onsubmit=e=>{e.preventDefault();state.maison.contacts.push({id:uid(),name:$("#cName").value.trim().slice(0,60),job:$("#cJob").value.trim().slice(0,40),tel:$("#cTel").value.trim().slice(0,30)});
  ["#cName","#cJob","#cTel"].forEach(s=>$(s).value="");save("maison");render();toast("📇 Contact ajouté")};
$("#addOut").onsubmit=e=>{e.preventDefault();state.sorties.items.push({id:uid(),title:$("#oTitle").value.trim().slice(0,80),type:$("#oType").value,date:$("#oDate").value||"",note:$("#oNote").value.trim().slice(0,120),done:false});
  ["#oTitle","#oDate","#oNote"].forEach(s=>$(s).value="");save("sorties");render();toast("🗺️ Bonne idée !")};
