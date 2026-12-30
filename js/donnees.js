/* ================= ÉTAT ================= */
const state={
  menu:{weekStart:null,slots:{},custom:{}},
  courses:{checked:{},extras:[]},
  agenda:{events:[]},
  runs:{runs:[]}
};
let db=null, open={};
const $=s=>document.querySelector(s);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const uid=()=>Math.random().toString(36).slice(2,10);
function toast(t){const el=$("#toast");el.textContent=t;el.classList.remove("undo");el.classList.add("on");clearTimeout(toast._t);toast._t=setTimeout(()=>el.classList.remove("on"),2200)}

function ymd(d){return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0")}
function mondayOf(d){const x=new Date(d);x.setHours(0,0,0,0);const k=(x.getDay()+6)%7;x.setDate(x.getDate()-k);return x}
function parseYmd(s){const [y,m,d]=s.split("-").map(Number);return new Date(y,m-1,d)}
const fmtDay=d=>d.toLocaleDateString("fr-FR",{weekday:"long",day:"numeric",month:"long"});
const thisMonday=ymd(mondayOf(new Date()));

function recipe(id){return R.find(r=>r.id===id)||state.menu.custom[id]}
function shuffle(a){a=a.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
function slotType(key){return key.startsWith("sam")||key.startsWith("dim")?"weekend":"semaine"}
function allSlots(){const o=[];DAYS.forEach(([k,,s])=>s.forEach(x=>o.push(k+"_"+x)));return o}

function generateWeek(){
  const sem=weekPool(), we=shuffle(seasonPool("weekend"));
  const slots={};let i=0,j=0;
  allSlots().forEach(k=>{slots[k]=slotType(k)==="semaine"?sem[i++].id:we[j++].id});
  // garder les recettes Claude encore utilisées : aucune après une nouvelle semaine
  state.menu={weekStart:thisMonday,slots,custom:{},v:3};
  state.courses.checked={};
  save("menu");save("courses");render();
  toast("🎲 Nouvelle semaine tirée au sort !");
}
function swapSlot(key){
  const used=new Set(Object.values(state.menu.slots));
  const pool=seasonPool(slotType(key)).filter(r=>!used.has(r.id));
  const pick=pool.length?pool[Math.floor(Math.random()*pool.length)]:R.filter(r=>r.t===slotType(key))[0];
  state.menu.slots[key]=pick.id;cleanupCustom();save("menu");render();
  toast(pick.e+" Va pour : "+pick.n);
}
function cleanupCustom(){const used=new Set(Object.values(state.menu.slots));Object.keys(state.menu.custom).forEach(k=>{if(!used.has(k))delete state.menu.custom[k]})}

/* ================= SAUVEGARDE (db) ================= */
const DOCS=["menu","courses","agenda"];
const writing={},pending={};
function snapData(s){if(!s)return null;if(typeof s.data==="function")return s.data();if(s.exists===false)return null;return s.data!==undefined?s.data:s}
function menuLabels(){const o={};Object.keys(state.menu.slots||{}).forEach(k=>{const r=recipe(state.menu.slots[k]);if(r)o[k]=((r.e||"")+" "+r.n+(r.m?" · "+r.m+" min":"")).trim()});return o}
async function save(name){
  if(!db)return;
  if(name==="menu"&&ROLE==="parent")state.menu.labels=menuLabels();
  if(writing[name]){pending[name]=true;return}
  writing[name]=true;
  try{await db.doc("state/"+name).set(JSON.parse(JSON.stringify(state[name])))}
  catch(e){setPill("⚠️ Pas sauvegardé","warn");if(OFFLINE||!navigator.onLine)toast("📴 Hors ligne : modification non enregistrée")}
  writing[name]=false;
  if(pending[name]){pending[name]=false;save(name)}
}
function setPill(t,cls){const p=$("#syncPill");const ok=t.startsWith("✅");p.textContent=ok?"✅":t;p.title=t;p.className="pill"+(cls?" "+cls:"")}

/* ===== Stockage auto-hébergé (api.php) : imite l'interface db utilisée plus haut ===== */
let ROLE=null,KID=null;const VERS={},SUBS={};
let PUSHDEV="";
async function api(url,opts={}){const r=await fetch(url,{credentials:"same-origin",...opts,headers:{"X-QG":"1",...(PUSHDEV?{"X-QG-Dev":PUSHDEV}:{}),...(opts.body?{"Content-Type":"application/json"}:{}),...(opts.headers||{})}});
  let j=null;try{j=await r.json()}catch(e){}return {status:r.status,j}}
let OFFLINE=false;
const lsGet=k=>{try{return JSON.parse(localStorage.getItem(k))}catch(e){return null}},lsSet=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}};
async function pull(name,force){let r;
  try{r=await api("api.php?doc="+name)}
  catch(e){const c=lsGet("qg:"+name);if(!OFFLINE){OFFLINE=true;setPill("📴 Hors ligne : lecture seule","warn")}
    if(c&&force)return {data:()=>c.data,_skip:false};return {data:()=>null,_skip:true}}
  const {status,j}=r;
  if(OFFLINE&&status===200){OFFLINE=false;setPill("✅ Synchronisé")}
  if(status===200)lsSet("qg:"+name,j);
  if(status===401){showLogin();throw new Error("login")}
  if(status===403){VERS[name]=0;return {data:()=>null,_skip:!force}}
  if(status!==200)throw new Error(status);
  const changed=VERS[name]!==j.version;VERS[name]=j.version;return {data:()=>j.data,_skip:!force&&!changed}}
const apiDb={doc(path){const name=path.split("/")[1];return{
  onSnapshot(cb,err){SUBS[name]=cb;pull(name,true).then(cb).catch(e=>err&&err(e))},
  async set(data){const {status,j}=await api("api.php?doc="+name,{method:"POST",body:JSON.stringify({data,version:VERS[name]||0})});
    if(status===200){VERS[name]=j.version;setPill("✅ Synchronisé");return}
    if(status===409){VERS[name]=j.version;writing[name]=false;if(j.data)Object.assign(state[name],j.data);render();toast("🔄 Quelqu'un a modifié en même temps : c'est rechargé, refais ta modif");return}
    if(status===401){showLogin()}
    if(status===403){toast("🔒 "+((j&&j.message)||"Réservé aux parents"));pull(name,true).then(s=>{if(SUBS[name])SUBS[name](s)}).catch(()=>{});return}
    throw new Error(status)}}}};
async function poll(){if(!ROLE||document.hidden)return;for(const name of DOCS){if(writing[name])continue;
  try{const s=await pull(name,false);if(!s._skip&&SUBS[name])SUBS[name](s)}catch(e){if(e.message==="login")return;setPill("⚠️ Hors ligne","warn")}}}
function showLogin(msg){ROLE=null;document.body.classList.add("locked");$("#loginErr").textContent=msg||"";setTimeout(()=>$("#loginCode").focus(),50)}
async function boot(){
  render();
  const {status,j}=await api("api.php?action=me").catch(()=>({status:0}));
  if(status===503){showLogin("Le QG n'est pas encore installé : ouvre setup.php.");return}
  if(status===0){const me=lsGet("qg:me");if(me&&me.role){OFFLINE=true;start(me.role,me.kid);setTimeout(()=>setPill("📴 Hors ligne : lecture seule","warn"),400);return}}
  if(status!==200||!j.role){showLogin();return}
  lsSet("qg:me",{role:j.role,kid:j.kid||null});
  start(j.role,j.kid);
}
function start(role,kid){
  ROLE=role;KID=kid||null;if(!OFFLINE)lsSet("qg:me",{role,kid:KID});document.body.classList.remove("locked");document.body.classList.toggle("kid",role==="enfant");
  db=apiDb;PUSHDEV=lsGet("qg:pushdev")||"";setTimeout(initPush,1100);
  let loaded=0;
  DOCS.forEach(name=>{
    let first=true;
    db.doc("state/"+name).onSnapshot(s=>{
      const d=snapData(s);
      if(d&&typeof d==="object"&&!writing[name])Object.assign(state[name],d);
      if(first){first=false;loaded++;if(loaded===DOCS.length){setPill("✅ Synchronisé");if(ROLE==="parent"&&state.menu.weekStart&&JSON.stringify(state.menu.labels||{})!==JSON.stringify(menuLabels()))setTimeout(()=>save("menu"),600);if(ROLE==="parent"&&(!state.menu.weekStart||state.menu.v!==3)){generateWeekSilently();state.courses.checked={};save("menu");save("courses")}}}
      render();
    },err=>{if(err&&err.message!=="login")setPill("⚠️ Hors ligne","warn")});
  });
  if(role==="parent")setTimeout(()=>checkUpdate(true),2500);
  if(role==="parent"){setTimeout(loadKids,800);setTimeout(loadNotify,900);setTimeout(loadIcal,1000)}
  loadAi();
  if(!start._t){start._t=setInterval(poll,15000);document.addEventListener("visibilitychange",()=>{if(!document.hidden)poll()})}
}
$("#loginForm").onsubmit=async e=>{e.preventDefault();const code=$("#loginCode").value;$("#loginBtn").disabled=true;
  const {status,j}=await api("api.php?action=login",{method:"POST",body:JSON.stringify({code})}).catch(()=>({status:0,j:null}));
  $("#loginBtn").disabled=false;$("#loginCode").value="";
  if(status===200){start(j.role,j.kid);toast(j.role==="parent"?"👋 Bienvenue au QG !":"👋 Salut "+(j.kid||"la team")+" !")}
  else showLogin((j&&j.message)||"Serveur injoignable")};

/* ===== Mises à jour (GitHub) ===== */
function verCmp(a,b){const x=String(a).split(".").map(Number),y=String(b).split(".").map(Number);for(let i=0;i<3;i++){const d=(x[i]||0)-(y[i]||0);if(d)return d}return 0}
async function checkUpdate(silent){
  if(ROLE!=="parent")return;
  if(!silent){$("#updCheck").disabled=true;$("#updInfo").textContent="Je regarde sur GitHub…"}
  const {status,j}=await api("api.php?action=version").catch(()=>({status:0}));
  $("#updCheck").disabled=false;
  if(status!==200){$("#updInfo").textContent="Impossible de vérifier pour le moment.";return}
  if(j.git){$("#updInfo").textContent="Version installée : "+j.local+" · déployée automatiquement par OVH depuis GitHub 🚀";$("#updGo").style.display="none";$("#updCheck").style.display="none";return}
  $("#updInfo").textContent="Version installée : "+j.local+(j.remote?" · dernière version : "+j.remote:"");
  const newer=j.remote&&verCmp(j.remote,j.local)>0;
  $("#updGo").style.display=newer?"":"none";
  $("#updGo").textContent=newer?"⬆️ Installer la "+j.remote:"";
  $("#updNotes").textContent=newer&&j.notes?"Nouveautés : "+j.notes:"";
  if(newer&&silent)toast("🆕 Nouvelle version du QG dispo (onglet ✨ Plus)");
  else if(!newer&&!silent)toast(j.remote?"👌 Le QG est à jour":"GitHub ne répond pas, réessaie plus tard");
}
$("#updCheck").onclick=()=>checkUpdate(false);
$("#updGo").onclick=async()=>{
  $("#updGo").disabled=true;$("#updGo").textContent="⏳ Installation…";
  const {status,j}=await api("api.php?action=update",{method:"POST"}).catch(()=>({status:0,j:null}));
  if(status===200){toast("✅ Mise à jour installée ("+j.files+" fichiers), redémarrage…");setTimeout(()=>location.reload(),1500)}
  else{$("#updGo").disabled=false;$("#updGo").textContent="⬆️ Réessayer";toast("❌ "+((j&&j.message)||"Mise à jour impossible"))}
};
$("#logoutBtn").onclick=async()=>{await api("api.php?action=logout",{method:"POST"}).catch(()=>{});try{Object.keys(localStorage).filter(k=>k.startsWith("qg:")).forEach(k=>localStorage.removeItem(k))}catch(e){}location.reload()};
function generateWeekSilently(){
  const sem=weekPool(),we=shuffle(seasonPool("weekend"));const slots={};let i=0,j=0;
  allSlots().forEach(k=>{slots[k]=slotType(k)==="semaine"?sem[i++].id:we[j++].id});
  state.menu={weekStart:thisMonday,slots,custom:{},v:3};
}
