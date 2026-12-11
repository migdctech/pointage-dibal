const KEY="pointage_dibal_v2";
const $=id=>document.getElementById(id);
let entries=load();
function load(){try{return JSON.parse(localStorage.getItem(KEY)||"[]")}catch{return []}}
function save(){localStorage.setItem(KEY,JSON.stringify(entries))}
function uid(){return (crypto.randomUUID?crypto.randomUUID():Date.now()+"-"+Math.random().toString(16).slice(2))}
function stamp(e){return new Date(`${e.date}T${e.time}:00`)}
function sorted(){return [...entries].sort((a,b)=>stamp(a)-stamp(b))}
function duration(a,b){let m=Math.max(0,Math.round((stamp(b)-stamp(a))/60000));return `${Math.floor(m/60)}h${String(m%60).padStart(2,"0")}`}
function fmtDate(s){return new Date(s+"T12:00:00").toLocaleDateString("fr-FR",{weekday:"long",day:"2-digit",month:"long"})}
function esc(s){return String(s||"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
const editIcon='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 5 4 4M4 20l4-.8L19 8a2.1 2.1 0 0 0-3-3L5 16z"/></svg>';
const delIcon='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4h8v2m3 0-1 14H6L5 6m4 4v6m6-6v6"/></svg>';
function render(){
 const chronological=sorted(), byDate={};
 chronological.forEach((e,i)=>{(byDate[e.date]??=[]).push({...e,_next:chronological[i+1]&&chronological[i+1].date===e.date?chronological[i+1]:null})});
 const dates=Object.keys(byDate).sort().reverse();
 $("list").innerHTML=dates.length?dates.map(d=>{
  const day=byDate[d];
  const mins=day.reduce((n,e)=>e._next&&String(e.action).toUpperCase()!=="PAUSE"?n+Math.max(0,(stamp(e._next)-stamp(e))/60000):n,0);
  const rows=[...day].reverse().map(e=>`<div class="entry"><div class="time">${esc(e.time)}</div><div class="action">${esc(e.action)}</div><div class="client" title="${esc(e.client||"")}">${esc(e.client||"—")}</div><div class="duration">${e._next?duration(e,e._next):"—"}</div><div class="entryActions"><button class="iconbtn" data-edit="${esc(e.id)}" aria-label="Modifier" title="Modifier">${editIcon}</button><button class="iconbtn" data-del="${esc(e.id)}" aria-label="Supprimer" title="Supprimer">${delIcon}</button>${e.comment?`<button class="iconbtn" data-note="${esc(e.id)}" aria-label="Commentaire" title="Commentaire">ⓘ</button>`:""}</div></div>`).join("");
  return `<article class="day"><div class="dayhead"><span class="daydate">${esc(fmtDate(d))}</span><span class="daytotal">${Math.floor(mins/60)}h${String(mins%60).padStart(2,"0")}</span></div><div class="columns"><span>Heure</span><span>Action</span><span>Client</span><span style="text-align:right">Durée</span><span></span></div>${rows}</article>`;
 }).join(""):`<div class="empty">Aucun pointage enregistré.</div>`;
}
function show(view){$("logView").classList.toggle("hidden",view!=="log");$("statsView").classList.toggle("hidden",view!=="stats");$("formView").classList.toggle("hidden",view!=="form");$("bottom").classList.toggle("hidden",view!=="log")}
function openForm(e){$("entryForm").reset();$("entryId").value=e?.id||"";const now=new Date();$("date").value=e?.date||`${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,"0")}-${String(now.getDate()).padStart(2,"0")}`;$("time").value=e?.time||`${String(now.getHours()).padStart(2,"0")}:${String(now.getMinutes()).padStart(2,"0")}`;$("action").value=e?.action||"SAV";$("client").value=e?.client||"";$("comment").value=e?.comment||"";$("formTitle").textContent=e?"Modifier le pointage":"Nouveau pointage";show("form")}
$("addBtn").onclick=()=>openForm();$("statsBtn").onclick=()=>{show("stats");renderStats()};$("backStats").onclick=()=>{show("log");render()};$("cancelBtn").onclick=()=>{show("log");render()};
$("entryForm").onsubmit=ev=>{ev.preventDefault();const id=$("entryId").value;const e={id:id||uid(),date:$("date").value,time:$("time").value,action:$("action").value,client:$("client").value.trim(),comment:$("comment").value.trim(),updatedAt:new Date().toISOString()};if(id)entries=entries.map(x=>x.id===id?e:x);else entries.push(e);save();show("log");render()};
$("list").onclick=ev=>{const b=ev.target.closest("button");if(!b)return;const edit=b.dataset.edit,del=b.dataset.del,note=b.dataset.note;if(edit){const e=entries.find(x=>x.id===edit);if(e)openForm(e)}if(del){if(confirm("Supprimer ce pointage ?")){entries=entries.filter(x=>x.id!==del);save();render()}}if(note){const e=entries.find(x=>x.id===note);if(e)alert(e.comment)}};
function renderStats(){const mode=$("period").value,now=new Date();let data=sorted();if(mode==="week"){const monday=new Date(now);monday.setHours(0,0,0,0);monday.setDate(monday.getDate()-(monday.getDay()+6)%7);data=data.filter(e=>stamp(e)>=monday)}if(mode==="month")data=data.filter(e=>stamp(e).getFullYear()===now.getFullYear()&&stamp(e).getMonth()===now.getMonth());const totals={};data.forEach((e,i)=>{const next=data[i+1];if(next&&next.date===e.date&&String(e.action).toUpperCase()!=="PAUSE"){const mins=Math.max(0,(stamp(next)-stamp(e))/60000);totals[e.action]=(totals[e.action]||0)+mins}});$("stats").innerHTML=Object.keys(totals).length?Object.entries(totals).sort((a,b)=>b[1]-a[1]).map(([k,v])=>`<div class="statrow"><strong>${esc(k)}</strong><span>${Math.floor(v/60)}h${String(Math.round(v%60)).padStart(2,"0")}</span></div>`).join(""):`<p class="empty">Pas encore de durée calculable.</p>`}
$("period").onchange=renderStats;
const UTILISATEUR="MIGUEL";function csv(){const cols=["ID","UTILISATEUR","DATE","HEURE","ACTION","CLIENT","COMMENTAIRE","MODIFIE_LE"];const lines=[cols,...entries.map(e=>[e.id,UTILISATEUR,e.date,e.time,e.action,e.client,e.comment,e.updatedAt])].map(row=>row.map(v=>'"'+String(v??"").replace(/"/g,'""')+'"').join(";"));const blob=new Blob(["\ufeff"+lines.join("\r\n")],{type:"text/csv;charset=utf-8"});const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download="POINTAGES_DIBAL.csv";a.click();URL.revokeObjectURL(url)}
$("exportBtn").onclick=csv;
if("serviceWorker" in navigator&&location.protocol!=="file:")navigator.serviceWorker.register("./sw.js").catch(()=>{});
render();
