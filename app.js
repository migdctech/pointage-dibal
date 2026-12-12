const KEY="pointage_dibal_v2";
const USER_KEY="pointage_dibal_utilisateur";
const DEVICE_KEY="pointage_dibal_appareil";
const PREF_KEY="pointage_dibal_derniers_choix";
const $=id=>document.getElementById(id);
function uid(){return (crypto.randomUUID?crypto.randomUUID():Date.now()+"-"+Math.random().toString(16).slice(2))}
function getUtilisateur(){try{let u=localStorage.getItem(USER_KEY);if(!u){u=(prompt("Identifiant du technicien (ex. MIGUEL) :","MIGUEL")||"MIGUEL").trim().toUpperCase()||"MIGUEL";localStorage.setItem(USER_KEY,u)}return u}catch{return "MIGUEL"}}
function getAppareil(){try{let d=localStorage.getItem(DEVICE_KEY);if(!d){d=uid();localStorage.setItem(DEVICE_KEY,d)}return d}catch{return uid()}}
const UTILISATEUR=getUtilisateur(), APPAREIL_ID=getAppareil();
function load(){try{return JSON.parse(localStorage.getItem(KEY)||"[]").map(e=>({...e,utilisateur:e.utilisateur||UTILISATEUR,appareilId:e.appareilId||APPAREIL_ID,categorie:e.categorie||"D1"}))}catch{return []}}
let entries=load();
function save(){localStorage.setItem(KEY,JSON.stringify(entries))}
function prefs(){try{return JSON.parse(localStorage.getItem(PREF_KEY)||"{}") }catch{return {}}}
function savePrefs(p){localStorage.setItem(PREF_KEY,JSON.stringify(p))}
function stamp(e){return new Date(`${e.date}T${e.time}:00`)}
function sorted(){return [...entries].sort((a,b)=>stamp(a)-stamp(b))}
function minsBetween(a,b){return Math.max(0,Math.round((stamp(b)-stamp(a))/60000))}
function fmtMins(m){return `${Math.floor(m/60)}h${String(m%60).padStart(2,"0")}`}
function fmtDate(s){return new Date(s+"T12:00:00").toLocaleDateString("fr-FR",{weekday:"long",day:"2-digit",month:"long"})}
function esc(s){return String(s||"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
const editIcon='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 5 4 4M4 20l4-.8L19 8a2.1 2.1 0 0 0-3-3L5 16z"/></svg>';
const delIcon='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4h8v2m3 0-1 14H6L5 6m4 4v6m6-6v6"/></svg>';
function dayIntervals(day){return day.map((e,i)=>({e,next:day[i+1]||null,mins:day[i+1]?minsBetween(e,day[i+1]):0}))}
function render(){
 const byDate={};sorted().forEach(e=>(byDate[e.date]??=[]).push(e));
 const dates=Object.keys(byDate).sort().reverse();
 $("list").innerHTML=dates.length?dates.map(d=>{
  const day=byDate[d], intervals=dayIntervals(day);
  const worked=intervals.reduce((n,x)=>n+(x.e.action==="PAUSE"?0:x.mins),0);
  const rows=[...intervals].reverse().map(({e,next,mins})=>`<div class="entry"><div class="time">${esc(e.time)}</div><div class="action">${esc(labelAction(e.action))}</div><div class="client" title="${esc(e.client||"")}">${esc(e.client||"—")}</div><div class="duration">${next?fmtMins(mins):"—"}</div><div class="entryActions"><button class="iconbtn" data-edit="${esc(e.id)}" aria-label="Modifier" title="Modifier">${editIcon}</button><button class="iconbtn" data-del="${esc(e.id)}" aria-label="Supprimer" title="Supprimer">${delIcon}</button>${e.comment?`<button class="iconbtn" data-note="${esc(e.id)}" aria-label="Commentaire" title="Commentaire">ⓘ</button>`:""}</div></div>`).join("");
  return `<article class="day"><div class="dayhead"><span class="daydate">${esc(fmtDate(d))}</span><span class="daytotal">${fmtMins(worked)}</span></div><div class="columns"><span>Heure</span><span>Action</span><span>Client</span><span style="text-align:right">Durée</span><span></span></div>${rows}</article>`;
 }).join(""):`<div class="empty">Aucun pointage enregistré.</div>`;
}
function labelAction(a){return ({TRAJET:"Trajet",TRAJET_ATELIER:"Trajet atelier",DEPANNAGE:"Dépannage",ADMIN:"Admin",AUTRE:"Autre",PAUSE:"Pause",FIN_JOURNEE:"Fin journée"})[a]||a||"—"}
function show(view){$("logView").classList.toggle("hidden",view!=="log");$("statsView").classList.toggle("hidden",view!=="stats");$("formView").classList.toggle("hidden",view!=="form");$("bottom").classList.toggle("hidden",view!=="log")}
function updateSuggestions(){const action=$("action").value;const clients=[...new Set(entries.filter(e=>e.action===action&&e.client).map(e=>e.client))].sort((a,b)=>a.localeCompare(b,"fr"));const comments=[...new Set(entries.filter(e=>e.action===action&&e.comment).map(e=>e.comment))].sort((a,b)=>a.localeCompare(b,"fr"));$("clientOptions").innerHTML=clients.map(v=>`<option value="${esc(v)}"></option>`).join("");$("commentOptions").innerHTML=comments.map(v=>`<option value="${esc(v)}"></option>`).join("")}
function openForm(e){
 $("entryForm").reset();const p=prefs(),last=sorted().slice(-1)[0];
 $("entryId").value=e?.id||"";const now=new Date();
 $("date").value=e?.date||`${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,"0")}-${String(now.getDate()).padStart(2,"0")}`;
 $("time").value=e?.time||`${String(now.getHours()).padStart(2,"0")}:${String(now.getMinutes()).padStart(2,"0")}`;
 $("categorie").value=e?.categorie||p.categorie||last?.categorie||"D1";
 const action=e?.action||p.action||last?.action||"TRAJET";
 if(![...$("action").options].some(o=>o.value===action)){const opt=document.createElement("option");opt.value=action;opt.textContent=labelAction(action);$("action").append(opt)}
 $("action").value=action;$("client").value=e?e.client||"":(Object.prototype.hasOwnProperty.call(p,"client")?p.client:(last?.client||""));
 $("comment").value=e?e.comment||"":(Object.prototype.hasOwnProperty.call(p,"comment")?p.comment:(last?.comment||""));
 $("formTitle").textContent=e?"Modifier le pointage":"Nouveau pointage";updateSuggestions();show("form");
}
$("addBtn").onclick=()=>openForm();$("statsBtn").onclick=()=>{show("stats");renderStats()};$("backStats").onclick=()=>{show("log");render()};$("cancelBtn").onclick=()=>{show("log");render()};
$("action").onchange=updateSuggestions;
$("clearClient").onclick=()=>{$("client").value=""};$("clearComment").onclick=()=>{$("comment").value=""};
$("entryForm").onsubmit=ev=>{ev.preventDefault();const id=$("entryId").value,old=id?entries.find(x=>x.id===id):null;const e={...(old||{}),id:id||uid(),utilisateur:old?.utilisateur||UTILISATEUR,appareilId:old?.appareilId||APPAREIL_ID,categorie:$("categorie").value,date:$("date").value,time:$("time").value,action:$("action").value,client:$("client").value.trim(),comment:$("comment").value.trim(),updatedAt:new Date().toISOString()};if(id)entries=entries.map(x=>x.id===id?e:x);else entries.push(e);save();if(!id)savePrefs({categorie:e.categorie,action:e.action,client:e.client,comment:e.comment});else savePrefs({categorie:e.categorie,action:e.action,client:e.client,comment:e.comment});show("log");render()};
$("list").onclick=ev=>{const b=ev.target.closest("button");if(!b)return;const {edit,del,note}=b.dataset;if(edit){const e=entries.find(x=>x.id===edit);if(e)openForm(e)}if(del&&confirm("Supprimer ce pointage ?")){entries=entries.filter(x=>x.id!==del);save();render()}if(note){const e=entries.find(x=>x.id===note);if(e)alert(e.comment)}};
function filteredEntries(){const mode=$("period").value,now=new Date();let data=sorted();if(mode==="week"){const monday=new Date(now);monday.setHours(0,0,0,0);monday.setDate(monday.getDate()-(monday.getDay()+6)%7);data=data.filter(e=>stamp(e)>=monday)}if(mode==="month")data=data.filter(e=>stamp(e).getFullYear()===now.getFullYear()&&stamp(e).getMonth()===now.getMonth());return data}
function renderStats(){
 const data=filteredEntries(), clients={}, actions={};let pause=0,worked=0;
 const byDate={};data.forEach(e=>(byDate[e.date]??=[]).push(e));
 Object.values(byDate).forEach(day=>dayIntervals(day).forEach(({e,mins})=>{
  if(e.action==="PAUSE"){pause+=mins;return}worked+=mins;actions[e.action]=(actions[e.action]||0)+mins;
  if(e.client&&(e.action==="TRAJET"||e.action==="TRAJET_ATELIER")){clients[e.client]??={trajet:0,chez:0,total:0};clients[e.client].trajet+=mins;clients[e.client].total+=mins}
  if(e.client&&(e.action==="DEPANNAGE"||e.action==="VP")){clients[e.client]??={trajet:0,chez:0,total:0};clients[e.client].chez+=mins;clients[e.client].total+=mins}
 }));
 const actHtml=Object.entries(actions).sort((a,b)=>b[1]-a[1]).map(([k,v])=>`<div class="statrow"><strong>${esc(labelAction(k))}</strong><span>${fmtMins(v)}</span></div>`).join("");
 const cliHtml=Object.entries(clients).sort((a,b)=>b[1].total-a[1].total).map(([k,v])=>`<div class="statrow"><strong>${esc(k)}</strong><span>Trajet ${fmtMins(v.trajet)} · Client ${fmtMins(v.chez)} · Total ${fmtMins(v.total)}</span></div>`).join("");
 $("stats").innerHTML=`<h3>Temps de travail</h3><div class="statrow"><strong>Temps travaillé</strong><span>${fmtMins(worked)}</span></div><div class="statrow"><strong>Pauses déduites</strong><span>${fmtMins(pause)}</span></div><h3>Temps par client</h3>${cliHtml||'<p class="empty">Aucun temps client calculable.</p>'}<h3>Temps par activité</h3>${actHtml||'<p class="empty">Pas encore de durée calculable.</p>'}`;
}
$("period").onchange=renderStats;
function csv(){const cols=["ID_POINTAGE","UTILISATEUR","APPAREIL_ID","DATE","HEURE","CATEGORIE","ACTIVITE","CLIENT","COMMENTAIRE","MODIFIE_LE"];const lines=[cols,...entries.map(e=>[e.id,e.utilisateur||UTILISATEUR,e.appareilId||APPAREIL_ID,e.date,e.time,e.categorie||"D1",e.action,e.client,e.comment,e.updatedAt])].map(row=>row.map(v=>'"'+String(v??"").replace(/"/g,'""')+'"').join(";"));const blob=new Blob(["\ufeff"+lines.join("\r\n")],{type:"text/csv;charset=utf-8"});const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download="POINTAGES_DIBAL.csv";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
$("exportBtn").onclick=csv;
if("serviceWorker" in navigator&&location.protocol!=="file:")navigator.serviceWorker.register("./sw.js").catch(()=>{});
render();
