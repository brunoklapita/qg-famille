/* ===== Abonnement calendrier + résumé (parents) ===== */
let icalBase="";
$("#icalSans").addEventListener("change",()=>{if(icalBase)setIcal(icalBase)});
function setIcal(u){icalBase=u;if($("#icalSans").value)u+="&sans="+encodeURIComponent($("#icalSans").value);$("#icalUrl").value=u;
  $("#icalOutlook").href="https://outlook.live.com/calendar/0/addfromweb?url="+encodeURIComponent(u)+"&name="+encodeURIComponent("QG de la famille");
  $("#icalGoogle").href="https://calendar.google.com/calendar/r?cid="+encodeURIComponent(u.replace(/^https:/,"webcal:"));
  $("#icalApple").href=u.replace(/^https:/,"webcal:")}
async function loadIcal(){if(ROLE!=="parent")return;const {status,j}=await api("api.php?action=icalkey").catch(()=>({status:0}));if(status===200)setIcal(j.url)}
$("#icalRegen").onclick=async()=>{const b=$("#icalRegen");
  if(!b.dataset.sure){b.dataset.sure="1";b.textContent="Sûr ? L'ancien lien s'arrête";setTimeout(()=>{if(b.isConnected){delete b.dataset.sure;b.textContent="🔄 Nouveau lien"}},4000);return}
  delete b.dataset.sure;b.textContent="🔄 Nouveau lien";
  const {status,j}=await api("api.php?action=icalkey",{method:"POST",body:JSON.stringify({op:"regen"})}).catch(()=>({status:0}));
  if(status===200){setIcal(j.url);$("#icalInfo").textContent="✅ Nouveau lien créé : réabonne-toi avec celui-ci."}};
$("#digestNow").onclick=async()=>{const b=$("#digestNow");b.disabled=true;
  const {status,j}=await api("api.php?action=digest",{method:"POST",body:"{}"}).catch(()=>({status:0,j:null}));b.disabled=false;
  $("#notifyInfo").textContent=status===200?"✅ Résumé envoyé (vérifie aussi les spams).":"⚠️ "+((j&&j.message)||"Envoi impossible")};

/* ===== Sauvegarde (parents) ===== */
$("#bkMail").onclick=async()=>{const b=$("#bkMail");b.disabled=true;$("#bkInfo").textContent="Envoi…";
  const {status,j}=await api("api.php?action=backup",{method:"POST",body:"{}"}).catch(()=>({status:0,j:null}));b.disabled=false;
  $("#bkInfo").textContent=status===200?"✅ Sauvegarde envoyée par e-mail (vérifie aussi les spams).":"⚠️ "+((j&&j.message)||"Envoi impossible");};
$("#bkRestore").onclick=()=>$("#bkFile").click();
$("#bkFile").onchange=async e=>{const f=e.target.files[0];e.target.value="";if(!f)return;
  if(!confirm("Restaurer cette sauvegarde ? Les données actuelles seront REMPLACÉES."))return;
  let txt;try{txt=await f.text();JSON.parse(txt)}catch(err){$("#bkInfo").textContent="⚠️ Fichier illisible.";return}
  const {status,j}=await api("api.php?action=restore",{method:"POST",body:txt}).catch(()=>({status:0,j:null}));
  if(status===200){toast("♻️ Sauvegarde restaurée");setTimeout(()=>location.reload(),900)}else $("#bkInfo").textContent="⚠️ "+((j&&j.message)||"Restauration impossible");};

/* ===== Installation (PWA) ===== */
let deferredInstall=null;
window.addEventListener("beforeinstallprompt",e=>{e.preventDefault();deferredInstall=e;$("#installBtn").style.display=""});
$("#installBtn").onclick=async()=>{if(!deferredInstall)return;deferredInstall.prompt();await deferredInstall.userChoice.catch(()=>{});deferredInstall=null;$("#installBtn").style.display="none"};
window.addEventListener("appinstalled",()=>{$("#installCard").style.display="none"});
if(window.matchMedia("(display-mode: standalone)").matches||navigator.standalone)$("#installCard").style.display="none";
else if(/iphone|ipad|ipod/i.test(navigator.userAgent))$("#installTxt").textContent="Sur iPhone : touche le bouton Partager (le carré avec la flèche), puis « Sur l'écran d'accueil ». Le QG s'ouvre alors en plein écran, et en lecture même sans réseau.";
else $("#installTxt").textContent="Installe le QG comme une vraie appli : une icône, plein écran, et il s'ouvre même sans réseau (en lecture). Si le bouton n'apparaît pas : menu ⋮ du navigateur → « Installer l'application ».";
if("serviceWorker" in navigator)window.addEventListener("load",()=>navigator.serviceWorker.register("sw.js").catch(()=>{}));

/* ===== Alertes e-mail (parents) ===== */
let notifyWho={},notifyTags={};
function drawNotifyWho(){const m=$("#notifyEmail").value.split(/[\s,;]+/).filter(Boolean);
  $("#notifyWho").innerHTML=$("#notifyCal").checked?m.map(a=>`<label style="margin-bottom:6px">${esc(a)} reçoit<select data-nw="${esc(a)}"><option value="">Tous les rendez-vous</option>${people().map(p=>`<option value="${esc(p)}"${notifyWho[a]===p?" selected":""}>Seulement ceux de ${esc(p)} et de toute la famille</option>`).join("")}</select></label>`).join(""):"";
  const tags=Object.entries(notifyTags),sel=$("#icalSans"),cur=sel.value;
  $("#icalSansL").hidden=!tags.length||!$("#notifyCal").checked;sel.innerHTML='<option value="">personne (tout garder)</option>'+tags.map(([a,t])=>`<option value="${esc(t)}">${esc(a)}</option>`).join("");sel.value=!$("#icalSansL").hidden&&tags.some(x=>x[1]===cur)?cur:"";if(icalBase)setIcal(icalBase)}
$("#notifyWho").addEventListener("change",e=>{const a=e.target.dataset.nw;if(!a)return;if(e.target.value)notifyWho[a]=e.target.value;else delete notifyWho[a]});
$("#notifyCal").addEventListener("change",drawNotifyWho);$("#notifyEmail").addEventListener("change",drawNotifyWho);
function fillNotify(j){notifyWho=Object.assign({},j.who);notifyTags=Object.assign({},j.tags);
  $("#notifyEmail").value=j.email||"";$("#notifyCal").checked=!!j.cal;drawNotifyWho();const m=j.smtp||{};if(j.cron_url&&$("#cronUrl"))$("#cronUrl").value=j.cron_url;
  $("#smHost").value=m.host||"";$("#smPort").value=m.host?m.port:"";$("#smSec").value=m.secure||"tls";
  $("#smUser").value=m.user||"";$("#smFrom").value=m.from||"";$("#smPass").value="";
  $("#smPass").placeholder=m.has_pass?"•••••• (inchangé si vide)":"";
  $("#notifyInfo").textContent=j.email?("✅ Alertes actives"+(m.host?" via "+m.host:" (envoi OVH)")+"."):"Alertes désactivées."}
async function loadNotify(){
  if(ROLE!=="parent")return;
  const {status,j}=await api("api.php?action=notify").catch(()=>({status:0}));if(status!==200)return;fillNotify(j)}
$("#notifyForm").onsubmit=async e=>{e.preventDefault();
  const body={email:$("#notifyEmail").value.trim(),cal:$("#notifyCal").checked,who:notifyWho,smtp:{host:$("#smHost").value.trim(),port:+$("#smPort").value||0,secure:$("#smSec").value,user:$("#smUser").value.trim(),pass:$("#smPass").value,from:$("#smFrom").value.trim()}};
  const {status,j}=await api("api.php?action=notify",{method:"POST",body:JSON.stringify(body)}).catch(()=>({status:0,j:null}));
  if(status!==200){toast("❌ "+((j&&j.message)||"Impossible d'enregistrer"));return}
  fillNotify(j);
  if(j.tested){if(j.sent){$("#notifyInfo").textContent+=" Mail de test envoyé, regarde ta boîte (et les spams).";toast("📧 Mail de test envoyé")}else{$("#notifyInfo").textContent="⚠️ Enregistré, mais l'envoi a échoué : "+(j.error||"erreur inconnue");toast("⚠️ Envoi du test échoué")}}
  else toast("Alertes coupées")};

/* ===== Notifications push ===== */
const PUSH_OK="serviceWorker" in navigator&&"PushManager" in window&&"Notification" in window;
const b64uToU8=s=>{const p="=".repeat((4-s.length%4)%4),b=atob((s+p).replace(/-/g,"+").replace(/_/g,"/"));return Uint8Array.from(b,c=>c.charCodeAt(0))};
async function devIdOf(ep){const h=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(ep));return [...new Uint8Array(h)].map(b=>b.toString(16).padStart(2,"0")).join("")}
const ppBoxes=()=>[...document.querySelectorAll("[data-pp]")];
function ppRead(){const o={};ppBoxes().forEach(c=>o[c.dataset.pp]=c.checked);return o}
function ppFill(p){ppBoxes().forEach(c=>c.checked=!!(p&&p[c.dataset.pp]))}
function pushView(on,txt){
  $("#pushForm").hidden=!on;$("#pushTest").hidden=!on;$("#pushOff").hidden=!on;$("#pushOn").hidden=on;
  if(txt)$("#pushTxt").textContent=txt}
async function initPush(){
  const sel=$("#pushName");if(!sel)return;
  const names=ROLE==="enfant"?[KID||"?"]:people();
  sel.innerHTML=names.map(n=>`<option>${esc(n)}</option>`).join("");sel.disabled=ROLE==="enfant";
  const saved=lsGet("qg:pushname");if(ROLE!=="enfant"&&saved&&names.includes(saved))sel.value=saved;
  if(!PUSH_OK){const ios=/iphone|ipad/i.test(navigator.userAgent);
    pushView(false,ios?"Sur iPhone / iPad : ajoute d'abord le QG à l'écran d'accueil (Partager → Sur l'écran d'accueil), puis rouvre-le depuis l'icône. Il faut iOS 16.4 ou plus.":"Ce navigateur ne sait pas recevoir de notifications.");
    $("#pushOn").hidden=true;return}
  if(Notification.permission==="denied"){pushView(false,"Les notifications sont bloquées pour ce site dans ton navigateur : autorise-les dans les réglages du site (le cadenas à côté de l'adresse), puis reviens ici.");$("#pushOn").hidden=true;return}
  try{
    const reg=await navigator.serviceWorker.ready,sub=await reg.pushManager.getSubscription();
    if(!sub){PUSHDEV="";lsSet("qg:pushdev","");pushView(false);return}
    PUSHDEV=await devIdOf(sub.endpoint);lsSet("qg:pushdev",PUSHDEV);
    const {status,j}=await api("api.php?action=push_cfg&id="+PUSHDEV);
    if(status===200&&j.sub){ppFill(j.sub.prefs);if(ROLE!=="enfant"&&j.sub.name&&names.includes(j.sub.name))sel.value=j.sub.name;pushView(true,"Notifications actives sur cet appareil ✅")}
    else pushView(false)}
  catch(e){pushView(false)}}
async function pushSaveSettings(){
  if(!PUSHDEV)return;
  const reg=await navigator.serviceWorker.ready,sub=await reg.pushManager.getSubscription();if(!sub)return;
  const name=$("#pushName").value;if(ROLE!=="enfant")lsSet("qg:pushname",name);
  const {status}=await api("api.php?action=push_sub",{method:"POST",body:JSON.stringify({endpoint:sub.endpoint,name,prefs:ppRead()})}).catch(()=>({status:0}));
  toast(status===200?"✅ Réglages enregistrés":"❌ Réglages non enregistrés")}
$("#pushOn").onclick=async()=>{
  try{
    if(await Notification.requestPermission()!=="granted"){toast("🔕 Autorisation refusée");initPush();return}
    const {status,j}=await api("api.php?action=push_cfg");
    if(status!==200){toast("❌ "+((j&&j.message)||"Erreur du serveur"));return}
    const reg=await navigator.serviceWorker.ready;let sub=await reg.pushManager.getSubscription();
    if(!sub)sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:b64uToU8(j.pub)});
    const name=$("#pushName").value;if(ROLE!=="enfant")lsSet("qg:pushname",name);
    const r=await api("api.php?action=push_sub",{method:"POST",body:JSON.stringify({endpoint:sub.endpoint,name,prefs:j.defaults})});
    if(r.status!==200){toast("❌ "+((r.j&&r.j.message)||"Abonnement refusé"));return}
    PUSHDEV=r.j.id;lsSet("qg:pushdev",PUSHDEV);ppFill(j.defaults);pushView(true,"Notifications actives sur cet appareil ✅");
    await api("api.php?action=push_test",{method:"POST",body:JSON.stringify({id:PUSHDEV})});toast("🔔 Activé : un test arrive")}
  catch(e){toast("❌ Impossible d'activer les notifications");console.warn(e)}};
$("#pushTest").onclick=async()=>{const {status,j}=await api("api.php?action=push_test",{method:"POST",body:JSON.stringify({id:PUSHDEV})}).catch(()=>({status:0}));
  toast(status===200?"🔔 Test envoyé":"❌ "+((j&&j.message)||"Test impossible"))};
$("#pushOff").onclick=async()=>{
  try{const reg=await navigator.serviceWorker.ready,sub=await reg.pushManager.getSubscription();
    await api("api.php?action=push_unsub",{method:"POST",body:JSON.stringify({id:PUSHDEV})});if(sub)await sub.unsubscribe()}catch(e){}
  PUSHDEV="";lsSet("qg:pushdev","");pushView(false,"Notifications coupées sur cet appareil.");toast("🔕 Désactivé")};
let _ppT;$("#pushCard").addEventListener("change",e=>{if(e.target.matches("[data-pp],#pushName")){clearTimeout(_ppT);_ppT=setTimeout(pushSaveSettings,400)}});
