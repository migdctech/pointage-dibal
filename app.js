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
// ============================================================================
// STOCKAGE V6 : lecture prudente, sauvegarde precedente, verification ecriture
// Le diagnostic est desactive par defaut et ne collecte aucun texte personnel.
// ============================================================================
const BACKUP_KEY=KEY+"_backup_v6";
const RECOVERY_KEY=KEY+"_recovery_v6";
const DIAG_ENABLED_KEY="pointage_dibal_diagnostic_actif";
const DIAG_LOG_KEY="pointage_dibal_diagnostic_journal";
const DIAG_MAX_EVENTS=400;
let diagnosticActif=false,stockageEtat="initialisation",stockageAvertissement="",stockageRecupere=false;
try{diagnosticActif=localStorage.getItem(DIAG_ENABLED_KEY)==="1"}catch{diagnosticActif=false}

// Journal technique limite a 400 evenements. Ne jamais y placer client/commentaire.
function filtrerDetailsDiagnostic(details){
 const autorise=["origine","etat","index","nombre","copieCorrompue"];
 const valeursAutorisees={
  origine:["principal","sauvegarde","avant_ecriture","verification"],
  etat:["initialisation","ok","lecture_impossible","donnees_illisibles","recuperation_sauvegarde","premiere_installation"]
 };
 const resultat={};
 if(!details||typeof details!=="object")return resultat;
 for(const cle of autorise){
  if(!Object.prototype.hasOwnProperty.call(details,cle))continue;
  const valeur=details[cle];
  if(cle==="origine"||cle==="etat"){
   if(typeof valeur==="string"&&valeursAutorisees[cle].includes(valeur))resultat[cle]=valeur;
  }else if(cle==="index"||cle==="nombre"){
   if(Number.isInteger(valeur)&&valeur>=0)resultat[cle]=valeur;
  }else if(cle==="copieCorrompue"&&typeof valeur==="boolean"){
   resultat[cle]=valeur;
  }
 }
 return resultat;
}
function diagnostic(type,evenement,details){
 if(!diagnosticActif)return;
 const evenementsAutorises=[
  "json_invalide","format_invalide","ligne_invalide",
  "lecture_impossible","recuperation_sauvegarde","recuperation_impossible",
  "chargement_reussi","recuperation_apres_erreur",
  "enregistrement_bloque","preparation_echouee","sauvegarde_echouee",
  "enregistrement_reussi","ecriture_echouee","preferences_ecriture_echouee","preferences_lecture_echouee","configuration_lecture_echouee",
  "configuration_ecriture_echouee","evenement_non_autorise"
 ];
 const typesAutorises=["INFO","AVERTISSEMENT","ERREUR"];
 if(!evenementsAutorises.includes(evenement))evenement="evenement_non_autorise";
 if(!typesAutorises.includes(type))type="INFO";
 try{
  const brut=localStorage.getItem(DIAG_LOG_KEY);
  const j=brut?JSON.parse(brut):[];
  if(!Array.isArray(j))throw Error("Journal de diagnostic invalide");
  j.push({
   date:new Date().toISOString(),
   type,
   evenement,
   details:filtrerDetailsDiagnostic(details)
  });
  if(j.length>DIAG_MAX_EVENTS)j.splice(0,j.length-DIAG_MAX_EVENTS);
  localStorage.setItem(DIAG_LOG_KEY,JSON.stringify(j));
 }catch(erreur){
  console.warn("Journal de diagnostic indisponible.",erreur);
 }
}
function lireCleStockage(cle){try{return{ok:true,valeur:localStorage.getItem(cle)}}catch(erreur){return{ok:false,erreur}}}
function analyserPointages(texte,origine){
 let donnees;try{donnees=JSON.parse(texte)}catch{diagnostic("ERREUR","json_invalide",{origine});return{ok:false}}
 if(!Array.isArray(donnees)){diagnostic("ERREUR","format_invalide",{origine});return{ok:false}}
 const resultat=[];
 for(let i=0;i<donnees.length;i++){
  const e=donnees[i];if(!e||typeof e!=="object"||Array.isArray(e)){diagnostic("ERREUR","ligne_invalide",{origine,index:i});return{ok:false}}
  const categories=Array.isArray(e.categories)?e.categories:(e.categorie?String(e.categorie).split(/[|,]/).map(x=>x.trim()).filter(Boolean):["D1"]);
  resultat.push({...e,utilisateur:e.utilisateur||UTILISATEUR,appareilId:e.appareilId||APPAREIL_ID,categories});
 }
 return{ok:true,donnees:resultat};
}
function load(){
 const principal=lireCleStockage(KEY);
 if(!principal.ok){stockageEtat="lecture_impossible";stockageAvertissement="Stockage du téléphone inaccessible. Aucun pointage n'a été remplacé.";diagnostic("ERREUR","lecture_impossible",{});console.error(stockageAvertissement,principal.erreur);return[]}
 if(principal.valeur===null){
  const secours=lireCleStockage(BACKUP_KEY);
  if(!secours.ok){
   stockageEtat="lecture_impossible";
   stockageAvertissement="Lecture de la sauvegarde locale impossible. Aucun pointage n'a été remplacé.";
   diagnostic("ERREUR","lecture_impossible",{});
   return[];
  }
  if(secours.valeur!==null){
   const a=analyserPointages(secours.valeur,"sauvegarde");
   if(a.ok){
    stockageEtat="recuperation_sauvegarde";
    stockageRecupere=true;
    stockageAvertissement="Pointages récupérés depuis la sauvegarde locale. Vérifie-les avant de continuer.";
    diagnostic("AVERTISSEMENT","recuperation_sauvegarde",{nombre:a.donnees.length});
    return a.donnees;
   }
   stockageEtat="donnees_illisibles";
   stockageAvertissement="La sauvegarde locale existe mais est illisible. Aucun pointage n'a été effacé. N'enregistre rien avant vérification.";
   diagnostic("ERREUR","recuperation_impossible",{});
   return[];
  }
  stockageEtat="premiere_installation";return[];
 }
 const a=analyserPointages(principal.valeur,"principal");if(a.ok){stockageEtat="ok";diagnostic("INFO","chargement_reussi",{nombre:a.donnees.length});return a.donnees}
 let copie=false;try{localStorage.setItem(RECOVERY_KEY,principal.valeur);copie=localStorage.getItem(RECOVERY_KEY)===principal.valeur}catch{}
 const secours=lireCleStockage(BACKUP_KEY);
 if(secours.ok&&secours.valeur!==null){const b=analyserPointages(secours.valeur,"sauvegarde");if(b.ok){stockageEtat="recuperation_sauvegarde";stockageRecupere=true;stockageAvertissement="Données principales illisibles : récupération d'une sauvegarde. "+(copie?"Le contenu endommagé a été conservé.":"La copie du contenu endommagé a échoué.");diagnostic("AVERTISSEMENT","recuperation_apres_erreur",{nombre:b.donnees.length,copieCorrompue:copie});return b.donnees}}
 stockageEtat="donnees_illisibles";stockageAvertissement="Données locales illisibles et aucune sauvegarde valide. Elles n'ont pas été effacées. N'enregistre aucun pointage avant vérification.";diagnostic("ERREUR","recuperation_impossible",{copieCorrompue:copie});console.error(stockageAvertissement);return[];
}
let entries=load();
// Instantane valide conserve en memoire : si une ecriture echoue, on annule
// aussi la modification en memoire pour eviter un faux etat enregistre.
let derniereSauvegardeValide=JSON.parse(JSON.stringify(entries));
function restaurerInstantaneValide(){entries=JSON.parse(JSON.stringify(derniereSauvegardeValide))}
function save(){
 if(stockageEtat==="lecture_impossible"||stockageEtat==="donnees_illisibles"){restaurerInstantaneValide();alert(stockageAvertissement||"Enregistrement bloqué : stockage non fiable.");diagnostic("ERREUR","enregistrement_bloque",{etat:stockageEtat});return false}
 let texte;try{texte=JSON.stringify(entries);if(!Array.isArray(JSON.parse(texte)))throw Error("Format invalide")}catch{restaurerInstantaneValide();alert("Enregistrement impossible : données préparées invalides.");diagnostic("ERREUR","preparation_echouee",{});return false}
 const ancien=lireCleStockage(KEY);if(!ancien.ok){restaurerInstantaneValide();alert("Enregistrement bloqué : lecture du stockage impossible.");return false}
 if(ancien.valeur!==null&&!stockageRecupere){const v=analyserPointages(ancien.valeur,"avant_ecriture");if(!v.ok){restaurerInstantaneValide();stockageEtat="donnees_illisibles";alert("Enregistrement bloqué : les données existantes sont illisibles.");return false}
  try{localStorage.setItem(BACKUP_KEY,ancien.valeur);if(localStorage.getItem(BACKUP_KEY)!==ancien.valeur)throw Error("Sauvegarde non vérifiée")}catch{restaurerInstantaneValide();alert("Enregistrement bloqué : sauvegarde de sécurité impossible. Libère de l'espace ou exporte les données.");diagnostic("ERREUR","sauvegarde_echouee",{});return false}
 }
 try{localStorage.setItem(KEY,texte);const relu=localStorage.getItem(KEY);if(relu!==texte||!analyserPointages(relu,"verification").ok)throw Error("Vérification après écriture échouée");stockageEtat="ok";stockageRecupere=false;stockageAvertissement="";derniereSauvegardeValide=JSON.parse(JSON.stringify(entries));diagnostic("INFO","enregistrement_reussi",{nombre:entries.length});return true}
 catch(erreur){
  restaurerInstantaneValide();

  // Retour arrière immédiat : restaurer la valeur principale précédente.
  let retourArriereOK=false;
  try{
   if(ancien.valeur===null){
    localStorage.removeItem(KEY);
    retourArriereOK=localStorage.getItem(KEY)===null;
   }else{
    localStorage.setItem(KEY,ancien.valeur);
    retourArriereOK=localStorage.getItem(KEY)===ancien.valeur;
   }
  }catch(erreurRetour){
   console.error("Retour arrière du stockage impossible.",erreurRetour);
  }

  alert("Échec de l'enregistrement. "+(retourArriereOK
   ?"Les données précédentes ont été restaurées."
   :"La restauration automatique n'a pas pu être vérifiée. La sauvegarde secondaire doit être conservée.")+" Vérifie l'espace disponible.");
  diagnostic("ERREUR","ecriture_echouee",{});
  console.error(erreur);
  return false;
 }
}
if(stockageAvertissement){console.warn(stockageAvertissement);alert(stockageAvertissement)}
let preferencesLectureValide = true;

// Lecture des derniers choix du technicien.
// Une clé absente est normale : on retourne alors un objet vide.
// En revanche, une erreur de lecture ou un JSON invalide bloque
// toute écriture ultérieure afin de ne pas écraser les anciennes données.
function prefs(){
 try{
  const texte = localStorage.getItem(PREF_KEY);

  if(texte === null){
   preferencesLectureValide = true;
   return {};
  }

  const valeur = JSON.parse(texte);

  if(!valeur || typeof valeur !== "object" || Array.isArray(valeur)){
   throw Error("Format des préférences invalide");
  }

  preferencesLectureValide = true;
  return valeur;
 }catch(erreur){
  preferencesLectureValide = false;
  console.warn("Lecture des préférences impossible. Écriture bloquée.",erreur);
  try{diagnostic("AVERTISSEMENT","preferences_lecture_echouee",{})}catch{}
  return {};
 }
}

// Enregistrement sécurisé des derniers choix.
// Vérifie la lecture préalable, l'écriture et la relecture.
// En cas d'échec, tente de restaurer la valeur précédente.
function savePrefs(p){
 if(!preferencesLectureValide){
  console.warn("Préférences non enregistrées : lecture précédente invalide.");
  return false;
 }

 let ancienneValeur;

 try{
  ancienneValeur = localStorage.getItem(PREF_KEY);
 }catch(erreur){
  console.warn("Lecture préalable des préférences impossible.",erreur);
  try{diagnostic("AVERTISSEMENT","preferences_lecture_echouee",{})}catch{}
  return false;
 }

 try{
  const texte = JSON.stringify(p);

  if(typeof texte !== "string"){
   throw Error("Préférences impossibles à convertir en JSON");
  }

  localStorage.setItem(PREF_KEY,texte);

  if(localStorage.getItem(PREF_KEY) !== texte){
   throw Error("Vérification des préférences échouée");
  }

  return true;
 }catch(erreur){
  try{
   if(ancienneValeur === null){
    localStorage.removeItem(PREF_KEY);
   }else{
    localStorage.setItem(PREF_KEY,ancienneValeur);
   }

   if(localStorage.getItem(PREF_KEY) !== ancienneValeur){
    throw Error("Vérification de restauration des préférences échouée");
   }
  }catch(erreurRestauration){
   console.error("Restauration des préférences impossible.",erreurRestauration);
  }

  try{diagnostic("AVERTISSEMENT","preferences_ecriture_echouee",{})}catch{}
  console.warn("Enregistrement des préférences impossible.",erreur);
  return false;
 }
}let configurationLectureValide = true;

// Lecture de la configuration propre à ce technicien.
// Une clé absente est normale : les réglages par défaut sont utilisés.
// Une erreur ou un format invalide bloque toute écriture ultérieure.
function config(){
 const cle = CONFIG_KEY + UTILISATEUR;

 try{
  const texte = localStorage.getItem(cle);

  if(texte === null){
   configurationLectureValide = true;
   return {actions:DEFAULT_ACTIONS,comments:{}};
  }

  const c = JSON.parse(texte);

  if(!c || typeof c !== "object" || Array.isArray(c)){
   throw Error("Format de configuration invalide");
  }

  if(c.actions !== undefined && !Array.isArray(c.actions)){
   throw Error("Liste des activités invalide");
  }

  if(c.comments !== undefined &&
     (!c.comments || typeof c.comments !== "object" || Array.isArray(c.comments))){
   throw Error("Liste des commentaires invalide");
  }

  configurationLectureValide = true;

  return {
   actions:Array.isArray(c.actions) && c.actions.length ? c.actions : DEFAULT_ACTIONS,
   comments:c.comments || {}
  };

 }catch(erreur){
  configurationLectureValide = false;
  console.warn("Lecture de la configuration impossible. Écriture bloquée.",erreur);
  try{diagnostic("AVERTISSEMENT","configuration_lecture_echouee",{})}catch{}
  return {actions:DEFAULT_ACTIONS,comments:{}};
 }
}
let userConfig=config();
let derniereConfigValide=JSON.stringify(userConfig);
function saveConfig(){
 if(!configurationLectureValide){
  console.warn("Configuration non enregistrée : lecture précédente invalide.");
  return false;
 }

 const cle = CONFIG_KEY + UTILISATEUR;
 let ancienneValeur;

 // Lire la valeur précédente avant toute tentative d'écriture.
 try{
  ancienneValeur = localStorage.getItem(cle);
 }catch(erreur){
  console.warn("Lecture préalable de la configuration impossible.",erreur);
  return false;
 }

 try{
  const texte = JSON.stringify(userConfig);

  if(typeof texte !== "string"){
   throw Error("Configuration impossible à convertir en JSON");
  }

  localStorage.setItem(cle,texte);

  if(localStorage.getItem(cle) !== texte){
   throw Error("Vérification de la configuration échouée");
  }

  derniereConfigValide = texte;
  return true;

 }catch(erreur){
  // Restaurer la configuration précédente, sans supprimer une valeur
  // dont la lecture préalable aurait échoué.
  try{
   if(ancienneValeur === null){
    localStorage.removeItem(cle);
   }else{
    localStorage.setItem(cle,ancienneValeur);
   }

   if(localStorage.getItem(cle) !== ancienneValeur){
    throw Error("Vérification de restauration échouée");
   }

  }catch(erreurRestauration){
   console.error("Restauration de la configuration impossible.",erreurRestauration);
  }

  try{userConfig = JSON.parse(derniereConfigValide)}catch{}
  diagnostic("ERREUR","configuration_ecriture_echouee",{});
  console.warn("Enregistrement de la configuration impossible.",erreur);
  return false;
 }
}function stamp(e){return new Date(`${e.date}T${e.time}:00`)}
// Les pointages archivés restent dans le stockage, mais sont exclus de toute durée calculée.
function isArchived(e){return String(e.statut||"").toUpperCase()==="SUP"}
function activeEntries(){return entries.filter(e=>!isArchived(e))}
function sorted(){return [...activeEntries()].sort((a,b)=>stamp(a)-stamp(b))}
function sortedArchived(){return entries.filter(isArchived).sort((a,b)=>stamp(b)-stamp(a))}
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
function show(view){["logView","statsView","formView","settingsView","archiveView"].forEach(id=>$(id).classList.toggle("hidden",id!==view));$("bottom").classList.toggle("hidden",view!=="logView")}
function fillActionSelect(selected){
 const s=$("action");
 if(selected&&!userConfig.actions.includes(selected)){
  userConfig.actions.push(selected);
  saveConfig();
 }
 s.innerHTML=userConfig.actions.map(a=>`<option value="${esc(a)}">${esc(labelAction(a))}</option>`).join("");
 // Si l'enregistrement a échoué, garder l'activité sélectionnable sans la sauvegarder.
 if(selected&&!userConfig.actions.includes(selected)){
  const option=document.createElement("option");
  option.value=selected;
  option.textContent=labelAction(selected);
  s.appendChild(option);
 }
 s.value=selected||userConfig.actions[0];
}
function updateSuggestions(){const action=$("action").value;const clients=[...new Set(activeEntries().filter(e=>e.action===action&&e.client).map(e=>e.client))].sort((a,b)=>a.localeCompare(b,"fr"));const comments=[...new Set([...(userConfig.comments[action]||[]),...activeEntries().filter(e=>e.action===action&&e.comment).map(e=>e.comment)])].sort((a,b)=>a.localeCompare(b,"fr"));$("clientOptions").innerHTML=clients.map(v=>`<option value="${esc(v)}"></option>`).join("");$("commentOptions").innerHTML=comments.map(v=>`<option value="${esc(v)}"></option>`).join("")}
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
 if(!save())return;savePrefs({categories,action:e.action,client:e.client,comment:e.comment});
 show("logView");render();
};
$("deleteEntryBtn").onclick=()=>{
 const id=$("entryId").value;
 if(!id)return;
 if(!confirm("Archiver ce pointage ? Il sera conservé, mais exclu des heures et statistiques."))return;
  const maintenant=new Date().toISOString();
  entries=entries.map(x=>x.id===id?{...x,statut:"SUP",supprimeLe:maintenant,supprimePar:UTILISATEUR,updatedAt:maintenant}:x);
  if(!save())return;show("logView");render();
};
$("list").onclick=ev=>{
 const b=ev.target.closest("[data-edit]");
 if(!b)return;
 const e=activeEntries().find(x=>x.id===b.dataset.edit);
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
$("saveSettings").onclick=()=>{const labels=[...new Set($("actionsConfig").value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean))];if(!labels.length){alert("Il faut conserver au moins une activité.");return}const labelToCode=Object.fromEntries(Object.entries(DEFAULT_LABELS).map(([k,v])=>[v.toLocaleLowerCase("fr"),k]));const oldComments=userConfig.comments;userConfig.actions=labels.map(v=>labelToCode[v.toLocaleLowerCase("fr")]||v);userConfig.comments={};for(const [a,phrases] of Object.entries(oldComments)){if(userConfig.actions.includes(a))userConfig.comments[a]=phrases}if(!saveConfig()){alert("Impossible d'enregistrer les activités sur cet appareil. Vérifie l'espace disponible.");return}fillActionSelect();fillCommentActionSelect();alert("Liste des activités enregistrée sur cet appareil pour "+UTILISATEUR+".")};
$("saveComments").onclick=()=>{const action=$("commentAction").value;userConfig.comments[action]=[...new Set($("commentPhrases").value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean))];if(!saveConfig()){alert("Impossible d'enregistrer les phrases sur cet appareil. Vérifie l'espace disponible.");return}updateSuggestions();alert("Phrases enregistrées pour "+labelAction(action)+".")};
function csv(){const cols=["ID_POINTAGE","UTILISATEUR","APPAREIL_ID","DATE","HEURE","CATEGORIE","ACTIVITE","CLIENT","COMMENTAIRE","STATUT","SUPPRIME_LE","SUPPRIME_PAR","MODIFIE_LE"];const lines=[cols,...entries.map(e=>[e.id,e.utilisateur||UTILISATEUR,e.appareilId||APPAREIL_ID,e.date,e.time,(e.categories||[e.categorie||"D1"]).join("|"),labelAction(e.action),e.client,e.comment,isArchived(e)?"SUP":"ACTIF",e.supprimeLe||"",e.supprimePar||"",e.updatedAt])].map(row=>row.map(v=>'"'+String(v??"").replace(/"/g,'""')+'"').join(";"));const blob=new Blob(["\ufeff"+lines.join("\r\n")],{type:"text/csv;charset=utf-8"});const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download="POINTAGES_DIBAL.csv";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
$("exportBtn").onclick=csv;
// Consultation et restauration des pointages archivés.
function renderArchives(){
 const archived=sortedArchived();
 $("archiveList").innerHTML=archived.length?archived.map(e=>`<div class="archiveRow">
  <div><strong>${esc(e.date)} · ${esc(e.time)}</strong><br><span>${esc(labelAction(e.action))} · ${esc(e.client||"Sans client")}</span><br><small>Archivé le ${esc(e.supprimeLe||"date inconnue")} · ${esc(e.supprimePar||e.utilisateur||"")}</small></div>
  <button type="button" class="restoreBtn" data-restore="${esc(e.id)}">Restaurer</button>
 </div>`).join(""):'<p class="empty">Aucun pointage archivé.</p>';
}
$("openArchives").onclick=()=>{show("archiveView");renderArchives()};
$("backArchives").onclick=()=>{show("logView");render()};
$("archiveList").onclick=ev=>{
 const b=ev.target.closest("[data-restore]");if(!b)return;
 const id=b.dataset.restore,maintenant=new Date().toISOString();
 if(!confirm("Restaurer ce pointage dans les calculs ?"))return;
 entries=entries.map(e=>e.id===id?{...e,statut:"ACTIF",restaureLe:maintenant,restaurePar:UTILISATEUR,updatedAt:maintenant}:e);
 if(!save())return;renderArchives();
};
if("serviceWorker" in navigator&&location.protocol!=="file:")navigator.serviceWorker.register("./sw.js").catch(()=>{});
render();
