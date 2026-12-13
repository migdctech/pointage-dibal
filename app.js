const KEY="pointage_dibal_v2";
const USER_KEY="pointage_dibal_utilisateur";
const DEVICE_KEY="pointage_dibal_appareil";
const PREF_KEY="pointage_dibal_derniers_choix";
const CONFIG_KEY="pointage_dibal_config_";
const DEFAULT_ACTIONS=["TRAJET","TRAJET_ATELIER","VP","DEPANNAGE","PREPARATION_INSTALLATION","ADMIN","AUTRE","PAUSE","FIN_JOURNEE"];
const DEFAULT_LABELS={TRAJET:"Trajet",TRAJET_ATELIER:"Trajet vers atelier",VP:"VP",DEPANNAGE:"Dépannage",PREPARATION_INSTALLATION:"Préparation installation",ADMIN:"Admin",AUTRE:"Autre",PAUSE:"Pause",FIN_JOURNEE:"Fin de journée"};
const CATEGORIES=["D1","RUNGIS"];
const $=id=>document.getElementById(id);
function uid(){return (crypto.randomUUID?crypto.randomUUID():Date.now()+"-"+Math.random().toString(16).slice(2))}
function getUtilisateur(){try{let u=localStorage.getItem(USER_KEY);if(!u){u=(prompt("Identifiant du technicien (ex. MIGUEL) :","MIGUEL")||"MIGUEL").trim().toUpperCase()||"MIGUEL";localStorage.setItem(USER_KEY,u)}return u}catch{return "MIGUEL"}}
function getAppareil(){try{let d=localStorage.getItem(DEVICE_KEY);if(!d){d=uid();localStorage.setItem(DEVICE_KEY,d)}return d}catch{return uid()}}
const UTILISATEUR=getUtilisateur(), APPAREIL_ID=getAppareil();
function load(){try{return JSON.parse(localStorage.getItem(KEY)||"[]").map(e=>({...e,utilisateur:e.utilisateur||UTILISATEUR,appareilId:e.appareilId||APPAREIL_ID,categories:Array.isArray(e.categories)?e.categories:(e.categorie?String(e.categorie).split(/[|,]/).map(x=>x.trim()).filter(Boolean):["D1"])}))}catch{return []}}

let entries=load();
function save(){localStorage.setItem(KEY,JSON.stringify(entries))}
function prefs(){try{return JSON.parse(localStorage.getItem(PREF_KEY)||"{}") }catch{return {}}}
function savePrefs(p){localStorage.setItem(PREF_KEY,JSON.stringify(p))}
function config(){try{const c=JSON.parse(localStorage.getItem(CONFIG_KEY+UTILISATEUR)||"{}");return {actions:Array.isArray(c.actions)&&c.actions.length?c.actions:DEFAULT_ACTIONS,comments:c.comments&&typeof c.comments==="object"?c.comments:{}}}catch{return {actions:DEFAULT_ACTIONS,comments:{}}}}
let userConfig=config();
function saveConfig(){localStorage.setItem(CONFIG_KEY+UTILISATEUR,JSON.stringify(userConfig))}
function stamp(e){return new Date(`${e.date}T${e.time}:00`)}
function sorted(){return [...entries].sort((a,b)=>stamp(a)-stamp(b))}
function minsBetween(a,b){return Math.max(0,Math.round((stamp(b)-stamp(a))/60000))}
function fmtMins(m){return `${Math.floor(m/60)}h${String(m%60).padStart(2,"0")}`}
function fmtDate(s){return new Date(s+"T12:00:00").toLocaleDateString("fr-FR",{weekday:"long",day:"2-digit",month:"long"})}
function esc(s){return String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
const editIcon='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 5 4 4M4 20l4-.8L19 8a2.1 2.1 0 0 0-3-3L5 16z"/></svg>';
const delIcon='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4h8v2m3 0-1 14H6L5 6m4 4v6m6-6v6"/></svg>';
function labelAction(a){return DEFAULT_LABELS[a]||a||"—"}
function dayIntervals(day){return day.map((e,i)=>({e,next:day[i+1]||null,mins:day[i+1]?minsBetween(e,day[i+1]):0}))}
function render(){
 const byDate={};
 sorted().forEach(e=>(byDate[e.date]??=[]).push(e));
 const dates=Object.keys(byDate).sort().reverse();

 $("list").innerHTML=dates.length?dates.map(d=>{
  const day=byDate[d],intervals=dayIntervals(day);
  const worked=intervals.reduce((n,x)=>n+(x.e.action==="PAUSE"?0:x.mins),0);

  const rows=[...intervals].reverse().map(({e,next,mins})=>{
   const cats=(Array.isArray(e.categories)?e.categories:(e.categorie?String(e.categorie).split(/[|,]/):["D1"]))
    .map(x=>x==="AUTRES"||x==="RUNGIS"?"RU":x).join("/");

   const fullAction=labelAction(e.action);
   const shortActions={
    TRAJET:"Traj.",
    TRAJET_ATELIER:"Traj.atel.",
    DEPANNAGE:"Dép.",
    PREPARATION_INSTALLATION:"Prépa.",
    FIN_JOURNEE:"Fin",
    ADMIN:"Admin",
    AUTRE:"Autre",
    PAUSE:"Pause",
    VP:"VP"
   };
   const action=shortActions[e.action]||fullAction;

   return `<div class="entry compactEntry" data-edit="${esc(e.id)}" role="button" tabindex="0" title="Modifier ce pointage">
    <span class="time">${esc(e.time)}</span>
    <span class="categoryTag">${esc(cats)}</span>
    <span class="action" title="${esc(fullAction)}">${esc(action)}</span>
    <span class="client" title="${esc(e.client||"")}">${esc(e.client||"—")}</span>
    <span class="entrycomment" title="${esc(e.comment||"")}">${esc(e.comment||"")}</span>
    <span class="duration">${next?fmtMins(mins):"—"}</span>
   </div>`;
  }).join("");

  return `<article class="day">
   <div class="dayhead"><span class="daydate">${esc(fmtDate(d))}</span><span class="daytotal">${fmtMins(worked)}</span></div>
   ${rows}
  </article>`;
 }).join(""):`<div class="empty">Aucun pointage enregistré.</div>`;
}
function show(view){["logView","statsView","formView","settingsView"].forEach(id=>$(id).classList.toggle("hidden",id!==view));$("bottom").classList.toggle("hidden",view!=="logView")}
function fillActionSelect(selected){const s=$("action");s.innerHTML=userConfig.actions.map(a=>`<option value="${esc(a)}">${esc(labelAction(a))}</option>`).join("");if(selected&&!userConfig.actions.includes(selected)){userConfig.actions.push(selected);saveConfig();fillActionSelect(selected)}s.value=selected||userConfig.actions[0]}
function updateSuggestions(){const action=$("action").value;const clients=[...new Set(entries.filter(e=>e.action===action&&e.client).map(e=>e.client))].sort((a,b)=>a.localeCompare(b,"fr"));const comments=[...new Set([...(userConfig.comments[action]||[]),...entries.filter(e=>e.action===action&&e.comment).map(e=>e.comment)])].sort((a,b)=>a.localeCompare(b,"fr"));$("clientOptions").innerHTML=clients.map(v=>`<option value="${esc(v)}"></option>`).join("");$("commentOptions").innerHTML=comments.map(v=>`<option value="${esc(v)}"></option>`).join("")}
function selectedCategories(){const x=document.querySelector('input[name="categorie"]:checked');return x?[x.value]:[]}
function setCategories(values){document.querySelectorAll('input[name="categorie"]').forEach(x=>x.checked=values.includes(x.value))}
function openForm(e){
 $("entryForm").reset();const p=prefs(),last=sorted().slice(-1)[0];
 $("entryId").value=e?.id||"";const now=new Date();
 $("date").value=e?.date||`${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,"0")}-${String(now.getDate()).padStart(2,"0")}`;
 $("time").value=e?.time||`${String(now.getHours()).padStart(2,"0")}:${String(now.getMinutes()).padStart(2,"0")}`;
 const saved=e?.categories||(e?.categorie?[String(e.categorie).split(/[|,]/)[0]]:p.categories||last?.categories||["D1"]);
 const valid=saved.filter(x=>CATEGORIES.includes(x));
 setCategories(valid.length?valid:["D1"]);
 const action=e?.action||p.action||last?.action||userConfig.actions[0];fillActionSelect(action);
 $("client").value=e?e.client||"":(Object.prototype.hasOwnProperty.call(p,"client")?p.client:(last?.client||""));
 $("comment").value=e?e.comment||"":(Object.prototype.hasOwnProperty.call(p,"comment")?p.comment:(last?.comment||""));
 $("formTitle").textContent=e?"Modifier le pointage":"Nouveau pointage";
 $("deleteEntryBtn").classList.toggle("hidden",!e);
 updateSuggestions();show("formView");
}
$("addBtn").onclick=()=>openForm();$("statsBtn").onclick=()=>{show("statsView");renderStats()};$("backStats").onclick=()=>{show("logView");render()};$("cancelBtn").onclick=()=>{show("logView");render()};
$("action").onchange=updateSuggestions;$("clearClient").onclick=()=>$("client").value="";$("clearComment").onclick=()=>$("comment").value="";
$("entryForm").onsubmit=ev=>{
 ev.preventDefault();
 const categories=selectedCategories();
 if(categories.length!==1){alert("Sélectionne une seule catégorie : D1 ou RUNGIS.");return}
 const id=$("entryId").value,old=id?entries.find(x=>x.id===id):null;
 const e={...(old||{}),id:id||uid(),utilisateur:old?.utilisateur||UTILISATEUR,appareilId:old?.appareilId||APPAREIL_ID,categories,categorie:categories.join("|"),date:$("date").value,time:$("time").value,action:$("action").value,client:$("client").value.trim(),comment:$("comment").value.trim(),updatedAt:new Date().toISOString()};
 if(id)entries=entries.map(x=>x.id===id?e:x);else entries.push(e);
 save();savePrefs({categories,action:e.action,client:e.client,comment:e.comment});
 show("logView");render();
};
$("deleteEntryBtn").onclick=()=>{
 const id=$("entryId").value;
 if(!id)return;
 if(!confirm("Supprimer définitivement ce pointage ?"))return;
 entries=entries.filter(x=>x.id!==id);
 save();show("logView");render();
};
$("list").onclick=ev=>{
 const b=ev.target.closest("[data-edit]");
 if(!b)return;
 const e=entries.find(x=>x.id===b.dataset.edit);
 if(e)openForm(e);
};
function filteredEntries(){const mode=$("period").value,now=new Date();let data=sorted();if(mode==="week"){const monday=new Date(now);monday.setHours(0,0,0,0);monday.setDate(monday.getDate()-(monday.getDay()+6)%7);data=data.filter(e=>stamp(e)>=monday)}if(mode==="month")data=data.filter(e=>stamp(e).getFullYear()===now.getFullYear()&&stamp(e).getMonth()===now.getMonth());return data}
function renderStats(){
 const data=filteredEntries(),clients={},actions={};let pause=0,worked=0;
 const byDate={};data.forEach(e=>(byDate[e.date]??=[]).push(e));
 Object.values(byDate).forEach(day=>dayIntervals(day).forEach(({e,mins})=>{
  if(e.action==="PAUSE"){pause+=mins;return}worked+=mins;actions[e.action]=(actions[e.action]||0)+mins;
  const client=e.client?.trim();if(!client)return;
  if(e.action==="TRAJET"||e.action==="TRAJET_ATELIER"){clients[client]??={trajet:0,chez:0,total:0};clients[client].trajet+=mins;clients[client].total+=mins}
  else if(["DEPANNAGE","VP","PREPARATION_INSTALLATION"].includes(e.action)){clients[client]??={trajet:0,chez:0,total:0};clients[client].chez+=mins;clients[client].total+=mins}
 }));
 const actHtml=Object.entries(actions).sort((a,b)=>b[1]-a[1]).map(([k,v])=>`<div class="statrow"><strong>${esc(labelAction(k))}</strong><span>${fmtMins(v)}</span></div>`).join("");
 const cliHtml=Object.entries(clients).sort((a,b)=>b[1].total-a[1].total).map(([k,v])=>`<div class="statrow"><strong>${esc(k)}</strong><span>Trajet ${fmtMins(v.trajet)} · Client ${fmtMins(v.chez)} · Total ${fmtMins(v.total)}</span></div>`).join("");
 $("stats").innerHTML=`<h3>Temps de travail</h3><div class="statrow"><strong>Temps travaillé (pauses déduites)</strong><span>${fmtMins(worked)}</span></div><div class="statrow"><strong>Pauses déduites</strong><span>${fmtMins(pause)}</span></div><h3>Temps par client</h3>${cliHtml||'<p class="empty">Aucun temps client calculable.</p>'}<h3>Temps par activité</h3>${actHtml||'<p class="empty">Pas encore de durée calculable.</p>'}`;
}
$("period").onchange=renderStats;
function openSettings(){show("settingsView");$("actionsConfig").value=userConfig.actions.map(labelAction).join("\n");fillCommentActionSelect();loadCommentEditor()}
function fillCommentActionSelect(){const s=$("commentAction");s.innerHTML=userConfig.actions.map(a=>`<option value="${esc(a)}">${esc(labelAction(a))}</option>`).join("")}
function loadCommentEditor(){$("commentPhrases").value=(userConfig.comments[$("commentAction").value]||[]).join("\n")}
$("settingsBtn").onclick=openSettings;$("backSettings").onclick=()=>{show("statsView");renderStats()};$("commentAction").onchange=loadCommentEditor;
$("saveSettings").onclick=()=>{const labels=[...new Set($("actionsConfig").value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean))];if(!labels.length){alert("Il faut conserver au moins une activité.");return}const labelToCode=Object.fromEntries(Object.entries(DEFAULT_LABELS).map(([k,v])=>[v.toLocaleLowerCase("fr"),k]));const oldComments=userConfig.comments;userConfig.actions=labels.map(v=>labelToCode[v.toLocaleLowerCase("fr")]||v);userConfig.comments={};for(const [a,phrases] of Object.entries(oldComments)){if(userConfig.actions.includes(a))userConfig.comments[a]=phrases}saveConfig();fillActionSelect();fillCommentActionSelect();alert("Liste des activités enregistrée sur cet appareil pour "+UTILISATEUR+".")};
$("saveComments").onclick=()=>{const action=$("commentAction").value;userConfig.comments[action]=[...new Set($("commentPhrases").value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean))];saveConfig();updateSuggestions();alert("Phrases enregistrées pour "+labelAction(action)+".")};
function csv(){const cols=["ID_POINTAGE","UTILISATEUR","APPAREIL_ID","DATE","HEURE","CATEGORIE","ACTIVITE","CLIENT","COMMENTAIRE","MODIFIE_LE"];const lines=[cols,...entries.map(e=>[e.id,e.utilisateur||UTILISATEUR,e.appareilId||APPAREIL_ID,e.date,e.time,(e.categories||[e.categorie||"D1"]).join("|"),labelAction(e.action),e.client,e.comment,e.updatedAt])].map(row=>row.map(v=>'"'+String(v??"").replace(/"/g,'""')+'"').join(";"));const blob=new Blob(["\ufeff"+lines.join("\r\n")],{type:"text/csv;charset=utf-8"});const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download="POINTAGES_DIBAL.csv";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
$("exportBtn").onclick=csv;
if("serviceWorker" in navigator&&location.protocol!=="file:")navigator.serviceWorker.register("./sw.js").catch(()=>{});
render();
