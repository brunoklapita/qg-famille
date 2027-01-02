/* ===== Liste de courses : remplie à la main, rangée par rayon =====
   Chaque geste est une petite opération gardée sur l'appareil puis rejouée sur la dernière version du serveur.
   On peut donc cocher sans réseau dans le magasin, et à deux en même temps, sans rien perdre. */
const RAYONS=[["fl","🥕 Fruits & légumes"],["pain","🥖 Boulangerie & pâtisserie"],["viande","🥩 Boucherie & volaille"],["poisson","🐟 Poissonnerie"],["charc","🥓 Frais : charcuterie"],["traiteur","🍕 Frais : traiteur, pizzas & pâtes"],["fromage","🧀 Frais : fromages"],["frais","🥛 Frais : lait, yaourts, beurre & œufs"],["surgele","🧊 Surgelés"],["sale","🍝 Pâtes, riz, sauces & condiments"],["conserve","🥫 Conserves & soupes"],["apero","🥨 Apéritif"],["dej","☕ Petit-déjeuner & café"],["sucre","🍪 Biscuits, sucré & pâtisserie"],["boisson","🧃 Eaux, jus & sodas"],["alcool","🍷 Vins, bières & alcools"],["bebe","🍼 Bébé"],["hygiene","🧴 Hygiène & beauté"],["entretien","🧽 Entretien & papier"],["animaux","🐾 Animaux"],["divers","📦 Maison & divers"]];
const RAYBASE=Object.fromEntries(RAYONS);
/* Rayons ajoutés ou renommés : courses.rayons = {code: nom} */
const rayName=r=>{const c=state.courses.rayons||{};return Object.prototype.hasOwnProperty.call(c,r)?c[r]:Object.prototype.hasOwnProperty.call(RAYBASE,r)?RAYBASE[r]:""};
const MOTS={
fl:"pomme,pomme de terre,patate,poire,banane,orange,clementine,mandarine,citron,pamplemousse,kiwi,raisin,fraise,framboise,myrtille,cerise,peche,nectarine,abricot,prune,melon,pasteque,ananas,mangue,avocat,grenade,litchi,figue,datte,tomate,salade,laitue,roquette,mache,endive,carotte,courgette,aubergine,poivron,concombre,radis,betterave,navet,poireau,oignon,echalote,ail,persil,basilic,coriandre,ciboulette,menthe,gingembre,champignon,chou,chou-fleur,brocoli,epinard,haricot vert,petit pois,courge,potiron,potimarron,butternut,patate douce,fenouil,celeri,artichaut,asperge,fruit,legume,chataigne,germe de soja",
pain:"pain,baguette,croissant,pain au chocolat,chocolatine,galette des rois,viennoiserie,tarte,eclair,patisserie,buche,chouquette",
viande:"viande,poulet,dinde,pintade,boeuf,steak,steak hache,veau,porc,agneau,canard,lapin,roti,cote,entrecote,bavette,escalope,filet mignon,saucisse,merguez,chipolata,brochette,magret,andouillette,boudin,bourguignon,blanquette,pot-au-feu,cuisse de poulet,filet de poulet,aiguillette",
poisson:"poisson,saumon,cabillaud,lieu,colin,truite,bar,dorade,sole,merlu,sardine fraiche,crevette,moule,huitre,saint-jacques,coquille saint-jacques,calamar,encornet,crabe,langoustine,bulot,fruits de mer",
charc:"charcuterie,jambon,lardon,allumettes de lardon,bacon,saucisson,chorizo,rosette,salami,coppa,pate de campagne,pate en croute,rillettes,terrine,mousse de canard,foie gras,knacki,saucisse de strasbourg,saucisse de francfort,saucisse cocktail,blanc de poulet,blanc de dinde,viande des grisons,jambon de dinde,cervelas",
traiteur:"pizza,quiche,tarte flambee,lasagne fraiche,plat cuisine,plat prepare,traiteur,ravioli frais,pates fraiches,tortellini,gnocchi,pate feuilletee,pate brisee,pate sablee,pate a pizza,pate a tarte,salade composee,piemontaise,taboule,carottes rapees,coleslaw,sandwich,croque-monsieur,croque monsieur,nem,samoussa,sushi,houmous,tarama,guacamole,tzatziki,blinis,saumon fume,truite fumee,surimi,nugget,cordon bleu,poisson pane,soupe fraiche,tofu,steak vegetal,galette vegetale,crepe,galette de sarrasin,wrap poulet",
fromage:"fromage,emmental,comte,gruyere,parmesan,mozzarella,feta,chevre,buche de chevre,camembert,brie,coulommiers,roquefort,bleu,raclette,fromage a raclette,fondue,reblochon,morbier,cantal,saint-nectaire,tomme,mascarpone,ricotta,burrata,boursin,babybel,kiri,vache qui rit,saint-moret,philadelphia,cheddar,fromage rape,chaource,munster",
frais:"lait,yaourt,yogourt,beurre,creme,creme fraiche,creme liquide,fromage blanc,petit suisse,faisselle,skyr,oeuf,margarine,dessert,creme dessert,mousse au chocolat,danette,riz au lait,flan,liegeois,tiramisu,panna cotta,lait fermente,levure fraiche",
surgele:"surgele,glace,sorbet,esquimau,cone glace,frites,glacon,picard,buche glacee,potatoes,pommes noisettes",
sale:"pate,pates,spaghetti,tagliatelle,coquillette,macaroni,penne,farfalle,fusilli,lasagne,riz,semoule,quinoa,boulgour,ble,lentille,pois casse,nouilles,vermicelle,sauce,sauce tomate,sauce soja,sauce bolognaise,pesto,ketchup,mayonnaise,mayo,moutarde,vinaigre,vinaigrette,huile,sel,poivre,epice,curry,cumin,paprika,herbes,herbes de provence,bouillon,puree,lait de coco,crouton,chapelure,tacos,fajitas,tortilla,wrap,cornichon,capres,feuille de riz,harissa",
conserve:"conserve,mais,thon,sardine,maquereau,coulis,coulis de tomate,concentre de tomate,tomate pelee,tomates concassees,pulpe de tomate,haricot rouge,haricot blanc,flageolet,pois chiche,petits pois carottes,haricots verts en conserve,coeur de palmier,ratatouille,cassoulet,choucroute,ravioli,raviolis en boite,soupe,veloute,confit de canard,lentilles cuisinees,macedoine,champignons en boite",
apero:"chips,cacahuete,gateau aperitif,gateaux aperitif,aperitif,apero,olive,cracker,crackers,pistache,noix de cajou,bretzel,pringles,tuc,curly,popcorn,tapenade",
dej:"cafe,the,tisane,infusion,chicoree,dosette,capsule,chocolat en poudre,nesquik,banania,cereale,muesli,granola,flocon d'avoine,avoine,biscotte,pain grille,confiture,miel,nutella,pate a tartiner,sirop d'erable,brioche,pain de mie,pain burger,pain hamburger,pain hot-dog,pain au lait,pain suisse,craquotte,wasa",
sucre:"farine,sucre,levure,chocolat,cacao,biscuit,gateau,cookie,madeleine,compote,bonbon,caramel,vanille,sucre vanille,amande,noix,noisette,pruneau,raisin sec,raisins secs,barre de cereales,pain d'epices,creme de marrons,maizena,chewing-gum,pepites de chocolat,amande en poudre,poudre d'amande,quatre-quarts,brownie,bn,prince,petit beurre,gelatine,fruits au sirop,sucrerie",
boisson:"eau,jus,coca,cola,limonade,soda,sirop,orangina,ice tea,the glace,perrier,schweppes,oasis,fanta,sprite,boisson,energy,red bull,lait vegetal,lait d'amande,lait de soja,lait d'avoine,biere sans alcool",
alcool:"biere,vin,vin rouge,vin blanc,rose,cidre,champagne,cremant,prosecco,mousseux,pineau,cognac,rhum,whisky,vodka,gin,pastis,ricard,martini,porto,aperol,liqueur,alcool",
bebe:"bebe,couche,lait infantile,lait bebe,petit pot,lingette bebe,biberon,liniment",
hygiene:"shampoing,shampooing,apres-shampoing,gel douche,savon,dentifrice,brosse a dents,bain de bouche,deodorant,rasoir,lame de rasoir,mousse a raser,coton,coton-tige,mouchoir,serviette hygienique,serviettes hygieniques,tampon,creme hydratante,maquillage,demaquillant,parfum,pansement,doliprane,creme solaire,laque,gel cheveux,coloration,preservatif",
entretien:"lessive,adoucissant,assouplissant,liquide vaisselle,produit vaisselle,tablette lave-vaisselle,pastille lave-vaisselle,lave-vaisselle,eponge,essuie-tout,sopalin,papier toilette,pq,sac poubelle,sacs poubelle,javel,nettoyant,produit vitre,produit wc,bloc wc,desodorisant,papier aluminium,papier alu,alu,film alimentaire,papier cuisson,serviette en papier,serviettes en papier,balai,serpilliere,sac congelation,sacs congelation,vinaigre blanc,bicarbonate,sel lave-vaisselle,insecticide,detachant,lingette,gant de menage",
animaux:"croquette,patee,litiere,chien,chat,graines oiseaux,foin",
divers:"pile,ampoule,bougie,papier cadeau,cahier,stylo,scotch,colle,briquet,allumette,charbon,journal,timbre,carte,fleur,jouet,gobelet,assiette en carton"};
/* Articles vendus en frais et en surgelé : un appui fait passer de l'un à l'autre */
const DEUX=/(^|[^a-z])(pizzas?|quiches?|lasagnes?|nuggets?|cordons? bleus?|poissons? panes?|frites|crevettes?|steaks? haches?|saumon|cabillaud|colin|haricots? verts?|petits pois|epinards?|brocolis?|champignons?|framboises?|fruits rouges|legumes?|pates? feuilletees?|crepes?|nems?|samoussas?|plats? cuisines?|croissants?|pains? au chocolat|tartes? flambees?)(?![a-z])/;
const plain=s=>String(s||"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/œ/g,"oe").replace(/’/g,"'").replace(/\s+/g," ").trim();
const reEsc=s=>s.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
const MOTLIST=Object.entries(MOTS).flatMap(([r,l])=>l.split(",").map(m=>({r,n:m.length,re:new RegExp("(^|[^a-z])"+m.split(" ").map(w=>reEsc(w)+"(?:s|x)?").join(" ")+"(?![a-z])")})));
/* « 2 kg de pommes » et « pommes » sont le même article */
const artKey=n=>plain(n).replace(/^\d+([.,]\d+)?\s*(kg|g|l|cl|ml|x|paquets?|boites?|bouteilles?|sachets?|packs?|pots?|briques?|barquettes?|tranches?)?\b\s*(de |d'|x )?/,"").replace(/(s|x)$/,"").slice(0,60)||plain(n).slice(0,60);
function guessRay(name,frais){let p=plain(name);if(/surgele|congele(?!r|t)/.test(p)){if(!frais)return"surgele";p=p.replace(/(de)?(sur|con)gelee?s?/g,"").trim()}let best=null;   // le premier mot reconnu décide (« yaourt aux fraises »), le plus long à égalité (« lait de coco »)
  for(const m of MOTLIST){const x=m.re.exec(p);if(!x)continue;const at=x.index+x[1].length;if(!best||at<best.at||(at===best.at&&m.n>best.n))best={at,n:m.n,r:m.r}}
  return best?best.r:"divers"}
function rayOf(x){if(rayName(x.ray))return x.ray;const m=(SH().memo[artKey(x.name)]||{}).r;return rayName(m)?m:guessRay(x.name)}
const SH=()=>{const c=state.courses;if(!Array.isArray(c.extras))c.extras=[];if(!c.memo||Array.isArray(c.memo))c.memo={};if(!Array.isArray(c.order))c.order=[];if(!c.rayons||Array.isArray(c.rayons))c.rayons={};return c};
const rayOrder=()=>{const o=[...new Set(SH().order)].filter(r=>rayName(r));RAYONS.forEach(([r],i)=>{if(!o.includes(r))o.splice(i?o.indexOf(RAYONS[i-1][0])+1:0,0,r)});Object.keys(SH().rayons).forEach(r=>{if(!o.includes(r))o.push(r)});return o};

/* — Opérations — */
function shopApply(c,o){
  if(!Array.isArray(c.extras))c.extras=[];if(!c.memo||Array.isArray(c.memo))c.memo={};
  const x=o.id&&c.extras.find(e=>e.id===o.id);
  if(o.op==="add"){if(!c.extras.some(e=>e.id===o.item.id))c.extras.push({...o.item})}
  else if(o.op==="set"){if(x)Object.assign(x,o.v)}
  else if(o.op==="del")c.extras=c.extras.filter(e=>!o.ids.includes(e.id));
  else if(o.op==="order")c.order=o.order;
  else if(o.op==="ray"){if(!c.rayons||Array.isArray(c.rayons))c.rayons={};if(o.n)c.rayons[o.r]=o.n;else delete c.rayons[o.r]}
  else if(o.op==="v2"){if(c.v===2)return;c.v=2;   // rayons plus précis (1.30) : ce qui était dans un grand rayon passe dans le nouveau
    const fils={viande:["charc","traiteur"],frais:["fromage","traiteur"],sale:["conserve","apero"],sucre:["dej"],pain:["dej"],boisson:["alcool"],poisson:["traiteur"],hygiene:["entretien","bebe"],surgele:["traiteur"],divers:RAYONS.map(r=>r[0])},
      mv=(r,n)=>{const g=guessRay(n);return(fils[r]||[]).includes(g)?g:r};
    c.extras.forEach(e=>{if(e.ray)e.ray=mv(e.ray,e.name)});Object.values(c.memo).forEach(m=>{m.r=mv(m.r,m.n)})}
  else if(o.op==="memo"){const m=c.memo[o.k]||{n:o.n,c:0};c.memo[o.k]={n:o.n,r:o.r,c:m.c+(o.plus||0)};
    const k=Object.keys(c.memo);if(k.length>300)k.sort((a,b)=>c.memo[a].c-c.memo[b].c).slice(0,k.length-300).forEach(a=>delete c.memo[a])}}
let shopQ=[],shopBusy=false,shopEdit=false,shopLock=null,shopMode=false;
const shopSave=()=>lsSet("qg:courses-attente",shopQ);
function shopReplay(){const q=lsGet("qg:courses-attente");if(Array.isArray(q)&&!shopBusy)shopQ=q;shopQ.forEach(o=>shopApply(SH(),o));
  if(SH().v!==2&&!shopQ.some(o=>o.op==="v2")&&(SH().extras.length||Object.keys(SH().memo).length))setTimeout(()=>{if(SH().v!==2)shopDo({op:"v2"})},300)}
function shopDo(...ops){ops.forEach(o=>{shopApply(SH(),o);shopQ.push(o)});shopSave();render();shopFlush()}
async function shopFlush(){if(shopBusy||!shopQ.length||!ROLE)return;shopBusy=true;let again=false;
  const t=()=>typeof AbortSignal!=="undefined"&&AbortSignal.timeout?{signal:AbortSignal.timeout(10000)}:{};
  try{for(let i=0;i<4;i++){
      const g=await api("api.php?doc=courses",t());if(g.status===401){showLogin();break}if(g.status!==200)break;
      const sent=shopQ.length,data=g.j.data&&typeof g.j.data==="object"?g.j.data:{};shopQ.slice(0,sent).forEach(o=>shopApply(data,o));
      const p=await api("api.php?doc=courses",{method:"POST",body:JSON.stringify({data,version:g.j.version}),...t()});
      if(p.status===409)continue;
      if(p.status===200){shopQ=shopQ.slice(sent);shopSave();VERS.courses=p.j.version;lsSet("qg:courses",{version:p.j.version,data});
        Object.assign(state.courses,JSON.parse(JSON.stringify(data)));shopQ.forEach(o=>shopApply(SH(),o));again=shopQ.length>0;if(OFFLINE)OFFLINE=false;setPill("✅ Synchronisé")}
      else if(p.status===400||p.status===403||p.status===413){shopQ=shopQ.slice(sent);shopSave();toast("⚠️ "+((p.j&&p.j.message)||"Modification refusée"))}
      break}}
  catch(e){}
  shopBusy=false;render();if(again)shopFlush()}
window.addEventListener("online",shopFlush);setInterval(()=>{if(!document.hidden)shopFlush()},10000);

/* — Affichage — */
function renderShop(){const c=SH(),left=c.extras.filter(x=>!x.done),done=c.extras.filter(x=>x.done),total=c.extras.length;
  const by={};left.forEach(x=>{const r=rayOf(x);(by[r]=by[r]||[]).push(x)});
  const row=x=>shopEdit?`<div class="check"><input type="text" value="${esc(x.name)}" data-sname="${esc(x.id)}" maxlength="80" aria-label="Article" style="flex:1;min-width:0;width:auto;height:auto"><select data-sray="${esc(x.id)}" aria-label="Rayon" style="width:42%">${rayOrder().map(r=>`<option value="${esc(r)}"${rayOf(x)===r?" selected":""}>${esc(rayName(r))}</option>`).join("")}<option value="+">＋ Nouveau rayon…</option></select><button type="button" class="del" data-sdelx="${esc(x.id)}" title="Supprimer">✕</button></div>`
    :`<label class="check shopline${x.done?" done":""}"><input type="checkbox" data-sdone="${esc(x.id)}"${x.done?" checked":""}><span class="lbl">${esc(x.name)}</span>${!x.done&&!shopMode&&DEUX.test(plain(x.name))?`<button type="button" class="btn tiny ghost no-print" data-sfroid="${esc(x.id)}" style="margin-left:auto;flex:none">${rayOf(x)==="surgele"?"Frais ?":"❄️ Surgelé ?"}</button>`:""}</label>`;
  let h=rayOrder().filter(r=>by[r]).map(r=>`<div class="aisle">${esc(rayName(r))} <span class="muted">(${by[r].length})</span></div>`+by[r].sort((a,b)=>a.name.localeCompare(b.name,"fr")).map(row).join("")).join("");
  if(!total)h='<div class="empty">La liste est vide. Ajoute ce qu\'il te faut ci-dessus.</div>';else if(!left.length)h='<div class="empty">✅ Tout est dans le caddie.</div>';
  if(done.length)h+=`<div class="aisle">🛒 Dans le caddie (${done.length})</div>`+done.map(x=>shopEdit?"":row(x)).join("")+`<button type="button" class="btn tiny ghost no-print" id="shopEmpty" style="margin-top:10px">🧹 Courses finies : vider le caddie</button>`;
  const f=document.activeElement;if(!(f&&f.matches&&f.matches("[data-sname]")))$("#shopList").innerHTML=h;   // ne pas couper une saisie en cours
  const pct=total?Math.round(done.length/total*100):0;
  $("#shopBar").style.width=pct+"%";$("#homeShopBar").style.width=pct+"%";$("#shopCount").textContent=`${done.length} / ${total}`;
  $("#navShop").textContent=left.length||"";$("#homeShopCount").textContent=left.length;$("#homeShopTxt").textContent=!total?"liste vide":left.length>1?"articles à prendre":left.length===1?"article à prendre":"tout est dans le caddie";
  $("#shopWait").textContent=shopQ.length&&(OFFLINE||!navigator.onLine)?`📴 Sans réseau : ${shopQ.length} changement${shopQ.length>1?"s":""} gardé${shopQ.length>1?"s":""} ici, envoyé${shopQ.length>1?"s":""} dès le retour du réseau.`:"";
  $("#shopEditBtn").textContent=shopEdit?"✅ Terminé":"✏️ Modifier";$("#shopEditBtn").hidden=!total;$("#shopAddBox").hidden=shopMode;$("#shopModeBtn").textContent=shopMode?"↩️ Quitter le mode magasin":"🛒 Je suis au magasin";
  const have=new Set(c.extras.filter(x=>!x.done).map(x=>artKey(x.name))),hab=Object.entries(c.memo).filter(([k,m])=>!have.has(k)&&m.c>=2).sort((a,b)=>b[1].c-a[1].c).slice(0,10);
  $("#shopHab").innerHTML=hab.length?'<div class="small muted" style="margin-top:10px;font-weight:800">Souvent achetés</div><div class="chips">'+hab.map(([k,m])=>`<button type="button" class="chip" data-shab="${esc(k)}">＋ ${esc(m.n)}</button>`).join("")+"</div>":"";
  $("#shopNames").innerHTML=Object.values(c.memo).map(m=>`<option value="${esc(m.n)}">`).join("");
  if(!(f&&f.matches&&f.matches("[data-rname]")))$("#rayList").innerHTML=rayOrder().map((r,i,a)=>`<div class="check"><input type="text" value="${esc(rayName(r))}" data-rname="${esc(r)}" maxlength="40" aria-label="Nom du rayon" style="flex:1;min-width:0;width:auto;height:auto"><button type="button" class="btn tiny ghost" data-rup="${esc(r)}" aria-label="Monter"${i?"":" disabled"}>▲</button><button type="button" class="btn tiny ghost" data-rdown="${esc(r)}" aria-label="Descendre"${i<a.length-1?"":" disabled"}>▼</button>${RAYBASE[r]?"":`<button type="button" class="del" data-rdel="${esc(r)}" title="Supprimer ce rayon">✕</button>`}</div>`).join("")}
const baseRenderShop=render;render=function(){baseRenderShop();renderShop()};

/* — Gestes — */
function shopAdd(txt){const names=txt.split(/[\n;]+|,(?!\d)/).map(s=>s.trim().slice(0,80)).filter(Boolean);if(!names.length)return;
  const ops=[];let dup=0,n=0;const seen=new Set();
  names.forEach(name=>{const k=artKey(name);if(seen.has(k))return;seen.add(k);const old=SH().extras.find(x=>artKey(x.name)===k);
    if(old&&!old.done){if(plain(old.name)===plain(name)){dup++;return}ops.push({op:"set",id:old.id,v:{name}});n++;return}   // même article, autre quantité : on met à jour
    const r=(SH().memo[k]||{}).r||guessRay(name),short=name.replace(/^\d+([.,]\d+)?\s*(kg|g|l|cl|ml|x|paquets?|boites?|boîtes?|bouteilles?|sachets?|packs?|pots?|briques?|barquettes?|tranches?)?(?![a-zà-ÿ])\s*(de |d['’]|x )?/i,"")||name;
    if(old)ops.push({op:"set",id:old.id,v:{done:false,name,ray:r}});else ops.push({op:"add",item:{id:uid(),name,done:false,ray:r}});
    ops.push({op:"memo",k,n:short.charAt(0).toUpperCase()+short.slice(1),r,plus:1});n++});
  if(ops.length)shopDo(...ops);toast(n?`🛒 ${n} article${n>1?"s":""} ajouté${n>1?"s":""}`:dup>1?"Déjà dans la liste":"Déjà dans la liste")}
$("#addExtra").onsubmit=e=>{e.preventDefault();shopAdd($("#extraName").value);$("#extraName").value="";$("#extraName").focus()};
$("#extraName").addEventListener("paste",e=>{const t=e.clipboardData&&e.clipboardData.getData("text");if(t&&/\n/.test(t.trim())){e.preventDefault();shopAdd(t)}});
function shopUndo(msg,items){undoToast(msg,"courses",null);$("#toast button").onclick=()=>{shopDo(...items.map(item=>({op:"add",item})));$("#toast").classList.remove("on","undo")}}
$("#v-courses").addEventListener("change",e=>{const d=e.target.dataset;
  if(d.sdone)shopDo({op:"set",id:d.sdone,v:{done:e.target.checked}});
  else if(d.sray&&e.target.value==="+"){shopFor=d.sray;render();$("#rayBox").open=true;$("#rayNew").scrollIntoView({block:"center"});$("#rayNew").focus();toast("Donne un nom au rayon : l'article y sera rangé")}
  else if(d.rname){const n=e.target.value.trim().slice(0,40);e.target.blur();if(n&&n!==rayName(d.rname))shopDo({op:"ray",r:d.rname,n});else render()}
  else if(d.sray){const x=SH().extras.find(v=>v.id===d.sray);if(x)shopDo({op:"set",id:x.id,v:{ray:e.target.value}},{op:"memo",k:artKey(x.name),n:(SH().memo[artKey(x.name)]||{}).n||x.name,r:e.target.value})}
  else if(d.sname){const v=e.target.value.trim().slice(0,80);e.target.blur();if(v)shopDo({op:"set",id:d.sname,v:{name:v}});else render()}});
$("#v-courses").addEventListener("click",e=>{const b=e.target.closest("button");if(!b)return;const d=b.dataset;
  if(d.sfroid){e.preventDefault();const x=SH().extras.find(v=>v.id===d.sfroid);if(x){const g=guessRay(x.name,true),r=rayOf(x)==="surgele"?(g==="surgele"?"traiteur":g):"surgele";shopDo({op:"set",id:x.id,v:{ray:r}});toast(r==="surgele"?"❄️ Rangé aux surgelés":"Rangé dans « "+rayName(r)+" »")}}
  else if(d.sdelx){const x=SH().extras.find(v=>v.id===d.sdelx);if(x){shopDo({op:"del",ids:[x.id]});shopUndo("Article supprimé",[x])}}
  else if(b.id==="shopEmpty"){const l=SH().extras.filter(x=>x.done);shopDo({op:"del",ids:l.map(x=>x.id)});shopUndo("Caddie vidé",l)}
  else if(d.shab)shopAdd(SH().memo[d.shab].n);
  else if(d.rup||d.rdown){const o=rayOrder(),i=o.indexOf(d.rup||d.rdown),j=i+(d.rup?-1:1);[o[i],o[j]]=[o[j],o[i]];shopDo({op:"order",order:o})}
  else if(d.rdel){const n=rayName(d.rdel);if(SH().extras.some(x=>rayOf(x)===d.rdel)&&b.dataset.ok!=="1"){b.dataset.ok="1";toast("« "+n+" » contient des articles. Appuie encore pour supprimer le rayon : ils seront reclassés");return}
    shopDo({op:"ray",r:d.rdel,n:""});toast("Rayon supprimé")}
  else if(b.id==="shopEditBtn"){shopEdit=!shopEdit;render()}
  else if(b.id==="shopModeBtn"){shopMode=!shopMode;shopEdit=false;shopAwake();render();window.scrollTo({top:0})}});
let shopFor=null;   // article en attente du rayon qu'on est en train de créer
$("#rayForm").onsubmit=e=>{e.preventDefault();const n=$("#rayNew").value.trim().slice(0,40);if(!n)return;
  const same=rayOrder().find(r=>plain(rayName(r)).replace(/^[^a-z0-9]+/,"")===plain(n).replace(/^[^a-z0-9]+/,"")),r=same||"r_"+uid(),ops=same?[]:[{op:"ray",r,n}],x=shopFor&&SH().extras.find(v=>v.id===shopFor);
  if(x)ops.push({op:"set",id:x.id,v:{ray:r}},{op:"memo",k:artKey(x.name),n:(SH().memo[artKey(x.name)]||{}).n||x.name,r});
  shopFor=null;$("#rayNew").value="";$("#rayNew").blur();if(ops.length)shopDo(...ops);toast(x?`« ${x.name} » est rangé dans « ${same?rayName(r):n} »`:same?"Ce rayon existe déjà":"Rayon ajouté en bas de la liste")};
/* Mode magasin : l'écran reste allumé, quand le téléphone le permet */
async function shopAwake(){try{if(shopMode&&"wakeLock"in navigator){if(!shopLock||shopLock.released)shopLock=await navigator.wakeLock.request("screen")}else if(shopLock){await shopLock.release();shopLock=null}}catch(e){}}
document.addEventListener("visibilitychange",()=>{if(!document.hidden){shopAwake();shopFlush()}});
