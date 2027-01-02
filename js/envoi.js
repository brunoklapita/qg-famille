/* ===== Agenda : formulaire repliable ===== */
function openEvForm(open){$("#evFormWrap").classList.toggle("open",open);$("#evToggle").textContent=open?"✕ Fermer":"＋ Nouvel événement";if(open)setTimeout(()=>$("#evTitle").focus(),50)}
$("#evToggle").onclick=()=>{const open=$("#evFormWrap").classList.contains("open");if(open&&editingEv)resetEvForm();openEvForm(!open)};
document.addEventListener("click",e=>{if(e.target.closest("[data-newev]"))setTimeout(()=>openEvForm(true),60)});

/* ===== Agenda : envoyer vers Outlook / .ics ===== */
const pad=n=>String(n).padStart(2,"0");
function addDays(s,n){const d=parseYmd(s);d.setDate(d.getDate()+n);return ymd(d)}
function evBounds(e){
  const allDay=!e.time;
  if(allDay)return {allDay,start:e.date,end:addDays(e.endDate||e.date,1)};
  const s=new Date(e.date+"T"+e.time);
  let en=e.endTime?new Date((e.endDate||e.date)+"T"+e.endTime):(e.endDate?new Date(e.endDate+"T"+e.time):new Date(s.getTime()+3600000));
  if(en<=s)en=new Date(s.getTime()+3600000);
  return {allDay,start:s,end:en};
}
function outlookUrl(e){const b=evBounds(e);
  const p=new URLSearchParams({path:"/calendar/action/compose",rru:"addevent",subject:e.title||"",body:"Ajouté depuis le QG de la famille · "+(e.who||"")});
  if(b.allDay){p.set("allday","true");p.set("startdt",b.start);p.set("enddt",b.end)}
  else{p.set("allday","false");p.set("startdt",b.start.toISOString());p.set("enddt",b.end.toISOString())}
  return "https://outlook.live.com/calendar/0/deeplink/compose?"+p.toString()}
function icsAlarm(e,allDay){const r=e.remind||"15";if(r==="none")return[];   // même règle que icalTrigger() dans api.php
  const t=allDay?(r==="1440"?"-PT6H":"PT8H"):(r==="0"?"PT0S":"-PT"+r+"M");
  return["BEGIN:VALARM","ACTION:DISPLAY","DESCRIPTION:Rappel","TRIGGER:"+t,"END:VALARM"]}
function icsText(e){const b=evBounds(e);
  const esc2=s=>String(s||"").replace(/\\/g,"\\\\").replace(/([,;])/g,"\\$1").replace(/\r?\n/g,"\\n");
  const utc=d=>d.getUTCFullYear()+pad(d.getUTCMonth()+1)+pad(d.getUTCDate())+"T"+pad(d.getUTCHours())+pad(d.getUTCMinutes())+"00Z";
  const L=["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//QG de la famille//FR","CALSCALE:GREGORIAN","BEGIN:VEVENT",
    "UID:"+e.id+"@qg-famille","DTSTAMP:"+utc(new Date()),
    b.allDay?"DTSTART;VALUE=DATE:"+b.start.replace(/-/g,""):"DTSTART:"+utc(b.start),
    b.allDay?"DTEND;VALUE=DATE:"+b.end.replace(/-/g,""):"DTEND:"+utc(b.end),
    "SUMMARY:"+esc2(e.title),"DESCRIPTION:"+esc2("Ajouté depuis le QG de la famille · "+(e.who||"")),...icsAlarm(e,b.allDay),"END:VEVENT","END:VCALENDAR"];
  return L.join("\r\n")+"\r\n"}
let shareEv=null;
function openShare(id){shareEv=state.agenda.events.find(x=>x.id===id);if(!shareEv)return;
  $("#shareWhat").textContent=shareEv.title+" · "+dayLabel(shareEv.date)+(shareEv.time?" à "+shareEv.time:"");
  $("#shareOutlook").href=outlookUrl(shareEv);$("#shareSheet").hidden=false}
document.addEventListener("click",e=>{const b=e.target.closest("[data-shareev]");if(b)openShare(b.dataset.shareev)});
$("#shareClose").onclick=()=>{$("#shareSheet").hidden=true};
$("#shareSheet").addEventListener("click",e=>{if(e.target.id==="shareSheet")$("#shareSheet").hidden=true});
$("#shareOutlook").addEventListener("click",()=>setTimeout(()=>{$("#shareSheet").hidden=true},300));
$("#shareIcs").onclick=()=>{if(!shareEv)return;
  const blob=new Blob([icsText(shareEv)],{type:"text/calendar;charset=utf-8"});const a=document.createElement("a");
  a.href=URL.createObjectURL(blob);a.download=(shareEv.title||"evenement").replace(/[^\p{L}\p{N} _-]/gu,"").trim().slice(0,40)+".ics";
  document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1000);$("#shareSheet").hidden=true;toast("📎 Fichier prêt : ouvre-le pour l'ajouter")};

/* ===== Impression ===== */
function printTitle(){const v=document.querySelector("section.view.on");const id=v?v.id:"";
  const what={"v-agenda":"Planning familial","v-menus":"Menus de la semaine","v-courses":"Liste de courses"}[id]||"";
  $("#printTitle").textContent=(what?what+" · ":"")+"imprimé le "+new Date().toLocaleDateString("fr-FR",{weekday:"long",day:"numeric",month:"long",year:"numeric"})}
window.addEventListener("beforeprint",printTitle);
document.addEventListener("click",e=>{if(e.target.closest("[data-print]")){printTitle();window.print()}});

boot();

document.addEventListener("click",e=>{if(e.target.matches("[data-select]"))e.target.select()});
