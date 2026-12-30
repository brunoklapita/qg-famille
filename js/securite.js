/* ===== Code parents, déconnexion générale, historique (parents) ===== */
$("#pcForm").onsubmit=async e=>{e.preventDefault();const n=$("#pcNew").value;
  if(n!==$("#pcNew2").value){toast("Les deux nouveaux codes sont différents");return}
  const {status,j}=await api("api.php?action=parentcode",{method:"POST",body:JSON.stringify({old:$("#pcOld").value,new:n})}).catch(()=>({status:0,j:null}));
  if(status!==200){toast("❌ "+((j&&j.message)||"Impossible de changer le code"));return}
  ["#pcOld","#pcNew","#pcNew2"].forEach(s=>$(s).value="");$("#pcInfo").textContent="✅ Code changé. Les autres appareils des parents doivent se reconnecter avec le nouveau."};
function sure(b,txt){if(b.dataset.sure){delete b.dataset.sure;b.textContent=b.dataset.old;return true}
  b.dataset.old=b.textContent;b.dataset.sure="1";b.textContent=txt;setTimeout(()=>{if(b.isConnected&&b.dataset.sure){delete b.dataset.sure;b.textContent=b.dataset.old}},4000);return false}
$("#outAll").onclick=async()=>{const b=$("#outAll");if(!sure(b,"Sûr ? Tout le monde devra remettre son code"))return;
  const {status}=await api("api.php?action=logoutall",{method:"POST",body:"{}"}).catch(()=>({status:0}));
  $("#pcInfo").textContent=status===200?"✅ Tous les autres appareils sont déconnectés.":"⚠️ La déconnexion a échoué."};

const HDOCS=[["agenda","📅 Agenda"],["menu","🍝 Menus"],["courses","🛒 Courses"],["stock","🧊 Congélo et placards"],["maison","🏠 Maison"],["sorties","🗺️ Sorties"],["anniv","🎂 Anniversaires"],["voeux","🎅 Envies des enfants"],["noel","🎁 Coin Noël"]];
$("#hDoc").innerHTML=HDOCS.map(([k,l])=>`<option value="${k}">${esc(l)}</option>`).join("");
async function loadHistory(){const {status,j}=await api("api.php?action=history&name="+$("#hDoc").value).catch(()=>({status:0}));
  $("#hList").innerHTML=status!==200?'<div class="empty">Historique indisponible.</div>':j.list.length?j.list.map(v=>`<div class="ev"><div class="what"><div style="font-weight:800">${esc(new Date(v.at*1000).toLocaleString("fr-FR",{weekday:"short",day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"}))}</div><div class="who">${v.count} élément${v.count>1?"s":""}${v.more.length?" · en plus : "+esc(v.more.join(", ")):""}</div></div><button type="button" class="btn tiny ghost" data-hback="${esc(v.id)}">Revenir ici</button></div>`).join(""):'<div class="empty">Pas encore de version précédente : elles se créent au fil des modifications.</div>'}
$("#hShow").onclick=loadHistory;$("#hDoc").onchange=loadHistory;
$("#hList").addEventListener("click",async e=>{const b=e.target.closest("[data-hback]");if(!b||!sure(b,"Sûr ?"))return;const name=$("#hDoc").value;
  const {status,j}=await api("api.php?action=history",{method:"POST",body:JSON.stringify({name,id:b.dataset.hback})}).catch(()=>({status:0,j:null}));
  if(status!==200){toast("⚠️ "+((j&&j.message)||"Retour impossible"));return}
  const s=await pull(name,true).catch(()=>null);if(s&&SUBS[name])SUBS[name](s);toast("🕰️ Version restaurée. L'état d'avant est gardé aussi.");loadHistory()});
