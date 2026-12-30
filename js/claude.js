/* ===== Claude (parents) : il propose, on valide. Rien n'est enregistré sans un appui sur « Ajouter » ou « Utiliser ». ===== */
let AI=false,aiImg="",aiEvents=[],aiMeals=null;
async function aiPost(action,body){const {status,j}=await api("api.php?action="+action,{method:"POST",body:JSON.stringify(body)}).catch(()=>({status:0,j:null}));
  if(status===200)return j;toast("⚠️ "+((j&&j.message)||"Claude est injoignable"));return null}
async function busy(btn,txt,fn){const old=btn.textContent;btn.disabled=true;btn.textContent=txt;try{return await fn()}finally{btn.disabled=false;btn.textContent=old}}
function fillAi(j){AI=!!j.has_key;document.body.classList.toggle("ai",AI);
  $("#aiInfo").textContent=AI?`✅ Claude est branché. Aujourd'hui : ${j.used} demande${j.used>1?"s":""} sur ${j.limit}.`:"Pas encore de clé.";$("#aiDel").hidden=!AI;$("#aiKey").value="";render()}
async function loadAi(){if(ROLE!=="parent"){AI=false;document.body.classList.remove("ai");return}
  const {status,j}=await api("api.php?action=ai_cfg").catch(()=>({status:0}));if(status===200)fillAi(j)}
$("#aiForm").onsubmit=async e=>{e.preventDefault();const key=$("#aiKey").value.trim();if(!key)return;
  await busy($("#aiSave"),"Vérification…",async()=>{const j=await aiPost("ai_cfg",{key});if(j){fillAi(j);toast("✨ Claude est branché")}})};
$("#aiDel").onclick=async()=>{const j=await aiPost("ai_cfg",{key:""});if(j){fillAi(j);toast("Clé supprimée du QG")}};

/* — Rendez-vous par phrase ou photo — */
async function shrink(file){const bmp=await createImageBitmap(file),k=Math.min(1,1568/Math.max(bmp.width,bmp.height)),c=document.createElement("canvas");
  c.width=Math.round(bmp.width*k);c.height=Math.round(bmp.height*k);c.getContext("2d").drawImage(bmp,0,0,c.width,c.height);return c.toDataURL("image/jpeg",.85).split(",")[1]}
$("#aiPhoto").onchange=async e=>{const f=e.target.files[0];e.target.value="";if(!f)return;
  try{aiImg=await shrink(f);$("#aiPhotoName").textContent="📷 Photo prête";$("#aiPhotoDel").hidden=false}catch(x){toast("⚠️ Photo illisible")}};
function dropPhoto(){aiImg="";$("#aiPhotoName").textContent="";$("#aiPhotoDel").hidden=true}
$("#aiPhotoDel").onclick=dropPhoto;
$("#aiEvForm").onsubmit=async e=>{e.preventDefault();const text=$("#aiText").value.trim();
  if(!text&&!aiImg){toast("Écris une phrase ou ajoute une photo");return}
  await busy($("#aiGo"),"Claude lit…",async()=>{const j=await aiPost("ai_event",{text,image:aiImg,people:people()});if(!j)return;
    aiEvents=j.events;drawAiEvents(j.question)})};
function drawAiEvents(q){
  const when=x=>shortDay(x.date)+(x.time?" à "+x.time:"")+(x.endDate?" → "+shortDay(x.endDate):"")+(x.endTime?" → "+x.endTime:"");
  $("#aiEvOut").innerHTML=(q?`<div class="small" style="color:var(--coral);font-weight:700;margin-top:10px">❓ ${esc(q)}</div>`:"")+
    (aiEvents.length?aiEvents.map((x,i)=>`<div class="ev"><input type="checkbox" checked data-aiev="${i}" aria-label="Garder" style="width:22px;height:22px;flex:none"><div class="what"><div style="font-weight:800">${esc(x.title)}</div><div class="who">${esc(when(x))} · ${esc(x.who.length?x.who.join(", "):"Toute la famille")}</div></div><button type="button" class="del" data-aiedit="${i}" title="Corriger">✏️</button></div>`).join("")+
      `<button type="button" class="btn" id="aiAdd" style="width:100%;margin-top:8px">✅ Ajouter à l'agenda</button>`
    :'<div class="empty">Aucun rendez-vous trouvé.</div>')}
function aiReset(){aiEvents=[];$("#aiEvOut").innerHTML="";$("#aiText").value="";dropPhoto()}
$("#aiEvOut").addEventListener("click",e=>{
  const ed=e.target.closest("[data-aiedit]");
  if(ed){const x=aiEvents.splice(+ed.dataset.aiedit,1)[0];resetEvForm();$("#evTitle").value=x.title;$("#evDate").value=x.date;$("#evTime").value=x.time;$("#evEndDate").value=x.endDate;$("#evEndTime").value=x.endTime;
    x.who.forEach(p=>whoSel.add(p));renderWhoChips();if(RUN_RE.test(x.title))setKind("run");showRes();aiEvents.length?drawAiEvents(""):aiReset();openEvForm(true);return}
  if(e.target.id!=="aiAdd")return;
  const keep=[...document.querySelectorAll("[data-aiev]:checked")].map(c=>aiEvents[+c.dataset.aiev]);if(!keep.length){toast("Coche au moins un rendez-vous");return}
  const before=snap("agenda");
  keep.forEach(x=>state.agenda.events.push({id:uid(),title:x.title,date:x.date,time:x.time,endDate:x.endDate,endTime:x.endTime,who:x.who.length?x.who.join(", "):"Toute la famille",whos:x.who,remind:"15",kind:RUN_RE.test(x.title)?"run":""}));
  save("agenda");aiReset();render();undoToast(keep.length>1?keep.length+" rendez-vous ajoutés":"Rendez-vous ajouté","agenda",before)});

/* — Semaine de menus — */
function aiWeek(){const d=mondayOf(new Date());if(new Date().getDay()%6===0||new Date().getDay()===5)d.setDate(d.getDate()+7);return d}   // dès le vendredi, on prépare la semaine suivante
const aiPool=()=>R.filter(r=>r.s.includes(SEASON)).length>=12?R.filter(r=>r.s.includes(SEASON)):R;
$("#aiWeek").onclick=async()=>{const mon=aiWeek();
  const slots=allSlots().map(key=>{const i=DAYS.findIndex(d=>d[0]===key.slice(0,3)),d=new Date(mon);d.setDate(d.getDate()+i);return {key,date:ymd(d),label:DAYS[i][1]+" "+SLOTNAME[key.slice(4)].toLowerCase(),type:slotType(key)}});
  const recipes=aiPool().map(r=>({id:r.id,n:r.n,m:r.m,type:r.t,ing:r.ing.map(x=>x[0]).join(", ")}));
  await busy($("#aiWeek"),"Claude réfléchit…",async()=>{const j=await aiPost("ai_menu",{slots,recipes,wish:$("#aiWish").value.trim()});if(!j)return;
    aiMeals={mon:ymd(mon),meals:j.meals};
    $("#aiMenuOut").innerHTML=`<div class="muted small" style="margin-top:8px">Semaine du ${esc(fmtDay(mon))}</div>`+slots.map(s=>{const m=j.meals[s.key],r=m&&recipe(m.id);return `<div class="ev"><div class="hour" style="min-width:92px;font-size:.8rem">${esc(s.label)}</div><div class="what"><div style="font-weight:800">${r?esc(r.e+" "+r.n):"au hasard"}</div>${m?`<div class="who">${esc(m.why)}</div>`:""}</div></div>`}).join("")+
      `<div class="row" style="margin-top:8px"><button type="button" class="btn" id="aiUse">✅ Utiliser ces menus</button><button type="button" class="btn ghost" id="aiDrop">Non merci</button></div>`})};
$("#aiMenuOut").addEventListener("click",e=>{if(e.target.id==="aiDrop"){aiMeals=null;$("#aiMenuOut").innerHTML="";return}
  if(e.target.id!=="aiUse"||!aiMeals)return;const before=snap("menu"),used=new Set(Object.values(aiMeals.meals).map(m=>m.id)),slots={};
  allSlots().forEach(k=>{const m=aiMeals.meals[k];if(m){slots[k]=m.id;return}
    const p=shuffle(seasonPool(slotType(k)).filter(r=>!used.has(r.id)))[0]||R.find(r=>r.t===slotType(k));used.add(p.id);slots[k]=p.id});
  state.menu={weekStart:aiMeals.mon,slots,custom:{},v:3};state.courses.checked={};aiMeals=null;$("#aiMenuOut").innerHTML="";
  save("menu");save("courses");render();undoToast("Menus de Claude en place","menu",before)});

/* — Une seule recette (bouton ✨ d'un repas) — */
async function claudeSlot(key,btn){const type=slotType(key),avoid=Object.values(state.menu.slots).map(id=>recipe(id)?.n).filter(Boolean).join(", ");
  await busy(btn,"…",async()=>{const o=await aiPost("ai_recipe",{type,avoid,season:SEASONS[SEASON].n+", "+SEASONS[SEASON].prod});if(!o)return;
    const id="c_"+uid();state.menu.custom[id]={id,t:type,claude:true,...o};state.menu.slots[key]=id;cleanupCustom();save("menu");render();toast("✨ Claude propose : "+o.n)})}
