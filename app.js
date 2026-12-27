// V9 : conserver strictement la clé V8 pour retrouver les pointages déjà présents sur le téléphone.
const KEY="pointage_dibal_v2";
const USER_KEY="pointage_dibal_utilisateur";
const DEVICE_KEY="pointage_dibal_appareil";
const PREF_KEY="pointage_dibal_derniers_choix";
const CONFIG_KEY="pointage_dibal_config_";
// Taxonomie V8 : site, métier, activité, étape et facturation sont séparés.
const DEFAULT_ACTIONS=["VP","DEPANNAGE","FORMATION","PREPARATION","INSTALLATION","ADMIN","AUTRE"];
const DEFAULT_LABELS={TRAJET:"Trajet",TRAJET_ATELIER:"Trajet",AGENCE:"Agence",VP:"VP (métrologie)",DEPANNAGE:"Dépannage",FORMATION:"Formation",PREPARATION:"Préparation",INSTALLATION:"Installation",PREPARATION_INSTALLATION:"Préparation / installation",ADMIN:"Admin",AUTRE:"Autre",PAUSE:"Pause",FIN_JOURNEE:"Fin de journée"};
const CATEGORIES=["D1","RUNGIS"];
const DEFAULT_METIERS=["CAISSES","INDUSTRIE","BALANCE_POIDS_PRIX"];
const METIER_LABELS={CAISSES:"Caisses",INDUSTRIE:"Industrie",BALANCE_POIDS_PRIX:"Balance poids-prix"};
const STAGES=["AGENCE","TRAJET","PAUSE","FIN_JOURNEE"];
const BILLING=["FACTURE","NON_FACTURE","NON_RENSEIGNE"];
const BILLING_LABELS={FACTURE:"Facturé",NON_FACTURE:"Non facturé",NON_RENSEIGNE:"Non renseigné"};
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
  const legacy=String(e.action||"").toUpperCase();
  const stage=e.etape||(legacy==="TRAJET"||legacy==="TRAJET_ATELIER"?"TRAJET":legacy==="PAUSE"?"PAUSE":legacy==="FIN_JOURNEE"?"FIN_JOURNEE":legacy==="AGENCE"?"AGENCE":"");
  const activity=e.typeActivite||e.activite||(stage?"":(legacy));
  resultat.push({...e,utilisateur:e.utilisateur||UTILISATEUR,appareilId:e.appareilId||APPAREIL_ID,categories,site:stage?"":(CATEGORIES.includes(e.site)?e.site:(categories.find(x=>CATEGORIES.includes(x))||"D1")),metier:stage?"":(e.metier||""),typeActivite:activity||"",etape:stage||"",facturation:e.facturation||"NON_RENSEIGNE"});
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

  // Première utilisation : aucun réglage personnalisé n'existe encore.
  if(texte === null){
   configurationLectureValide = true;
   return {actions:DEFAULT_ACTIONS,metiers:DEFAULT_METIERS,comments:{}};
  }

  const c = JSON.parse(texte);
  if(!c || typeof c !== "object" || Array.isArray(c)){
   throw Error("Format de configuration invalide");
  }
  if(c.actions !== undefined && !Array.isArray(c.actions)){
   throw Error("Liste des activités invalide");
  }
  if(c.activites !== undefined && !Array.isArray(c.activites)){
   throw Error("Ancienne liste des activités invalide");
  }
  if(c.metiers !== undefined && !Array.isArray(c.metiers)){
   throw Error("Liste des métiers invalide");
  }
  if(c.comments !== undefined &&
     (!c.comments || typeof c.comments !== "object" || Array.isArray(c.comments))){
   throw Error("Liste des commentaires invalide");
  }

  // V7 pouvait enregistrer les activités dans "activites" ou "actions".
  // On reprend la bonne liste sans effacer les activités personnalisées.
  const anciennesActivites = Array.isArray(c.activites)
   ? c.activites
   : (Array.isArray(c.actions) ? c.actions : DEFAULT_ACTIONS);

  let actions = anciennesActivites
   .filter(a => !STAGES.includes(String(a).toUpperCase()) &&
                String(a).toUpperCase() !== "TRAJET_ATELIER")
   .flatMap(a => String(a).toUpperCase() === "PREPARATION_INSTALLATION"
    ? ["PREPARATION","INSTALLATION"]
    : [a]);

  // Les anciennes configurations "actions" reçoivent les nouvelles valeurs
  // standard, comme dans la migration V7 ; les choix personnels sont conservés.
  if(!Array.isArray(c.activites)){
   actions = [...new Set([...actions,...DEFAULT_ACTIONS])];
  }else{
   actions = [...new Set(actions)];
  }

  const metiers = Array.isArray(c.metiers) && c.metiers.length
   ? c.metiers
   : DEFAULT_METIERS;

  // Ne jamais jeter les commentaires enregistrés sous une ancienne activité.
  // Pour PREPARATION_INSTALLATION, les mêmes suggestions restent accessibles
  // depuis les deux activités désormais séparées.
  const comments = {...(c.comments || {})};
  const anciennesSuggestions = comments.PREPARATION_INSTALLATION;
  if(Array.isArray(anciennesSuggestions)){
   if(!Array.isArray(comments.PREPARATION)) comments.PREPARATION = [...anciennesSuggestions];
   if(!Array.isArray(comments.INSTALLATION)) comments.INSTALLATION = [...anciennesSuggestions];
  }

  configurationLectureValide = true;
  return {
   actions:actions.length ? actions : DEFAULT_ACTIONS,
   metiers,
   comments
  };

 }catch(erreur){
  configurationLectureValide = false;
  console.warn("Lecture de la configuration impossible. Écriture bloquée.",erreur);
  try{diagnostic("AVERTISSEMENT","configuration_lecture_echouee",{})}catch{}
  return {actions:DEFAULT_ACTIONS,metiers:DEFAULT_METIERS,comments:{}};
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
function eventStage(e){return e.etape||(["TRAJET","TRAJET_ATELIER","PAUSE","FIN_JOURNEE","AGENCE"].includes(e.action)?(e.action==="TRAJET_ATELIER"?"TRAJET":e.action):"")}
function eventActivity(e){return e.typeActivite||e.activite||(!eventStage(e)?e.action:"")}
function eventLabel(e){const st=eventStage(e);return st?labelAction(st):labelAction(eventActivity(e))}
function dayIntervals(day){return day.map((e,i)=>({e,next:day[i+1]||null,mins:day[i+1]?minsBetween(e,day[i+1]):0}))}
function intervalKind(e){return eventStage(e)}
function workedMinutes(e,mins){const st=intervalKind(e);return st==="PAUSE"||st==="AGENCE"||st==="FIN_JOURNEE"?0:mins}
function travelClient(day,i){const e=day[i],next=day[i+1];if(!next)return (e.client||"").trim();if(eventStage(next)==="AGENCE"){for(let j=i-1;j>=0;j--){if((day[j].client||"").trim())return day[j].client.trim()}return (e.client||"").trim()}return (next.client||e.client||"").trim()}
function soldeHebdo(date,byDate){
  const jour = new Date(date+"T12:00:00");
  const lundi = new Date(jour);
  lundi.setDate(lundi.getDate()-(lundi.getDay()+6)%7);

  let travaille = 0;
  let objectif = 0;

  for(let d=new Date(lundi);d<=jour;d.setDate(d.getDate()+1)){
    const cle = [
      d.getFullYear(),
      String(d.getMonth()+1).padStart(2,"0"),
      String(d.getDate()).padStart(2,"0")
    ].join("-");

    const semaine = d.getDay();

    if(semaine>=1 && semaine<=4) objectif+=480;
    if(semaine===5) objectif+=420;

    const day = byDate[cle] || [];
    travaille+=dayIntervals(day).reduce(
      (n,x)=>n+workedMinutes(x.e,x.mins),0
    );
  }

  const solde = travaille-objectif;
  const signe = solde>0?"+":solde<0?"-":"";
  return signe+fmtMins(Math.abs(solde));
}
function render(){
 const byDate={};sorted().forEach(e=>(byDate[e.date]??=[]).push(e));const dates=Object.keys(byDate).sort().reverse();
 $("list").innerHTML=dates.length?dates.map(d=>{const day=byDate[d],intervals=dayIntervals(day);const worked=intervals.reduce((n,x)=>n+workedMinutes(x.e,x.mins),0);
 const rows=[...intervals].reverse().map(({e,next,mins})=>{const tag=eventStage(e)?"—":[e.site||e.categories?.[0]||"D1",e.metier?METIER_LABELS[e.metier]||e.metier:""].filter(Boolean).join(" · ");const action=eventLabel(e);return `<div class="entry compactEntry" data-edit="${esc(e.id)}" role="button" tabindex="0" title="Modifier ce pointage"><span class="time">${esc(e.time)}</span><span class="categoryTag">${esc(tag)}</span><span class="action" title="${esc(action)}">${esc(action)}</span><span class="client" title="${esc(e.client||"")}">${esc(e.client||"—")}</span><span class="entrycomment" title="${esc(e.comment||"")}">${esc(e.comment||"")}</span><span class="duration">${next?fmtMins(mins):"—"}</span></div>`}).join("");
 return `<article class="day"><div class="dayhead"><span class="daydate">${esc(fmtDate(d))}</span><span class="daytotal">${fmtMins(worked)} (${soldeHebdo(d,byDate)})</span></div>${rows}</article>`}).join(""):`<div class="empty">Aucun pointage enregistré.</div>`;
}
function show(view){["logView","todoView","statsView","formView","settingsView","archiveView"].forEach(id=>$(id).classList.toggle("hidden",id!==view));$("bottom").classList.toggle("hidden",view!=="logView")}
function fillActionSelect(selected){const s=$("action");s.innerHTML=userConfig.actions.map(a=>`<option value="${esc(a)}">${esc(labelAction(a))}</option>`).join("");if(selected&&!userConfig.actions.includes(selected)){const o=document.createElement("option");o.value=selected;o.textContent=labelAction(selected);s.appendChild(o)}s.value=selected||userConfig.actions[0]||"VP"}
function updateSuggestions(){const action=$("action").value;const clients=[...new Set(activeEntries().filter(e=>eventActivity(e)===action&&e.client).map(e=>e.client))].sort((a,b)=>a.localeCompare(b,"fr"));const comments=[...new Set([...(userConfig.comments[action]||[]),...activeEntries().filter(e=>eventActivity(e)===action&&e.comment).map(e=>e.comment)])].sort((a,b)=>a.localeCompare(b,"fr"));$("clientOptions").innerHTML=clients.map(v=>`<option value="${esc(v)}"></option>`).join("");$("commentOptions").innerHTML=comments.map(v=>`<option value="${esc(v)}"></option>`).join("")}
function selectedRadio(name){const x=document.querySelector(`input[name="${name}"]:checked`);return x?x.value:""}
function setRadio(name,value){document.querySelectorAll(`input[name="${name}"]`).forEach(x=>x.checked=x.value===value)}
function updateFormMode(){const stage=selectedRadio("etape");const work=$("workFields");$("siteFields").classList.toggle("hidden",!!stage);document.querySelectorAll('input[name="site"]').forEach(x=>x.required=!stage);work.classList.toggle("hidden",!!stage);$("action").disabled=!!stage;$("action").required=!stage;$("stageHint").textContent=stage?`Étape sélectionnée : ${labelAction(stage)}. Le site, le métier, l’activité et la facturation ne sont pas utilisés.`:"Intervention ou activité de travail.";$("billingFields").classList.toggle("hidden",!!stage);$("metierFields").classList.toggle("hidden",!!stage||selectedRadio("site")==="D1");$("metierRequired").textContent=selectedRadio("site")==="RUNGIS"&&!stage?"Métier obligatoire pour RUNGIS":""}
function renderMetiers(selected=""){const host=$("metierChoices");const list=[...new Set([...(userConfig.metiers||DEFAULT_METIERS),...(selected?[selected]:[])])];host.innerHTML=list.map(m=>`<label class="choice"><input type="radio" name="metier" value="${esc(m)}" ${m===selected?"checked":""}> ${esc(METIER_LABELS[m]||m.replace(/_/g," "))}</label>`).join("")}
function openForm(e){
 $("entryForm").reset();const p=prefs(),last=sorted().slice(-1)[0];$("entryId").value=e?.id||"";const now=new Date();$("date").value=e?.date||`${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,"0")}-${String(now.getDate()).padStart(2,"0")}`;$("time").value=e?.time||`${String(now.getHours()).padStart(2,"0")}:${String(now.getMinutes()).padStart(2,"0")}`;
 setRadio("site",e?.site||e?.categories?.[0]||p.site||last?.site||"D1");renderMetiers(e?.metier||p.metier||last?.metier||"");
 const oldStage=e?eventStage(e):"";setRadio("etape",oldStage);fillActionSelect(e?eventActivity(e):(p.action||p.activite||eventActivity(last||{})||userConfig.actions[0]));setRadio("facturation",e?.facturation||p.facturation||"NON_RENSEIGNE");
 $("client").value=e?e.client||"":(Object.prototype.hasOwnProperty.call(p,"client")?p.client:(last?.client||""));$("comment").value=e?e.comment||"":(Object.prototype.hasOwnProperty.call(p,"comment")?p.comment:(last?.comment||""));$("formTitle").textContent=e?"Modifier le pointage":"Nouveau pointage";$("deleteEntryBtn").classList.toggle("hidden",!e);updateFormMode();updateSuggestions();show("formView");
}
$("addBtn").onclick=()=>openForm();$("statsBtn").onclick=()=>{show("statsView");renderStats()};$("backStats").onclick=()=>{show("logView");render()};$("cancelBtn").onclick=()=>{show("logView");render()};
$("action").onchange=updateSuggestions;$("clearStage").onclick=()=>{setRadio("etape","");updateFormMode()};[...document.querySelectorAll('input[name="site"]')].forEach(x=>x.onchange=updateFormMode);[...document.querySelectorAll('input[name="etape"]')].forEach(x=>x.onchange=updateFormMode);$("clearClient").onclick=()=>$("client").value="";$("clearComment").onclick=()=>$("comment").value="";
$("entryForm").onsubmit=ev=>{ev.preventDefault();const etape=selectedRadio("etape"),site=etape?"":selectedRadio("site"),metier=!etape&&site==="RUNGIS"?selectedRadio("metier"):"",facturation=etape?"NON_RENSEIGNE":(selectedRadio("facturation")||"NON_RENSEIGNE");if(!etape&&!CATEGORIES.includes(site)){alert("Sélectionne le site D1 ou RUNGIS.");return}if(!etape&&site==="RUNGIS"&&!metier){alert("Sélectionne le métier pour RUNGIS.");return}const id=$("entryId").value,old=id?entries.find(x=>x.id===id):null;const typeActivite=etape?"":$("action").value;const e={...(old||{}),id:id||uid(),utilisateur:old?.utilisateur||UTILISATEUR,appareilId:old?.appareilId||APPAREIL_ID,site,metier:etape?"":metier,typeActivite,activite:typeActivite,etape,facturation,categories:site?[site]:[],categorie:site,action:etape||typeActivite,date:$("date").value,time:$("time").value,client:$("client").value.trim(),comment:$("comment").value.trim(),updatedAt:new Date().toISOString()};if(id)entries=entries.map(x=>x.id===id?e:x);else entries.push(e);if(!save())return;const dernierSite=sorted().slice().reverse().find(x=>x.site)?.site||"D1";savePrefs({site:site||prefs().site||dernierSite,metier:metier||prefs().metier||"",action:typeActivite,facturation,client:e.client,comment:e.comment});show("logView");render()};
$("deleteEntryBtn").onclick=()=>{const id=$("entryId").value;if(!id)return;if(!confirm("Archiver ce pointage ? Il sera conservé, mais exclu des heures et statistiques."))return;const maintenant=new Date().toISOString();entries=entries.map(x=>x.id===id?{...x,statut:"SUP",supprimeLe:maintenant,supprimePar:UTILISATEUR,updatedAt:maintenant}:x);if(!save())return;show("logView");render()};
$("list").onclick=ev=>{
 const b=ev.target.closest("[data-edit]");
 if(!b)return;
 const e=activeEntries().find(x=>x.id===b.dataset.edit);
 if(e)openForm(e);
};
function filteredEntries(){const mode=$("period").value,now=new Date();let data=sorted();if(mode==="week"){const monday=new Date(now);monday.setHours(0,0,0,0);monday.setDate(monday.getDate()-(monday.getDay()+6)%7);data=data.filter(e=>stamp(e)>=monday)}if(mode==="month")data=data.filter(e=>stamp(e).getFullYear()===now.getFullYear()&&stamp(e).getMonth()===now.getMonth());return data}
function renderStats(){const data=filteredEntries(),actions={},sites={},metiers={};let pause=0,worked=0;const byDate={};data.forEach(e=>(byDate[e.date]??=[]).push(e));Object.values(byDate).forEach(day=>dayIntervals(day).forEach(({e,mins})=>{const st=eventStage(e);if(st==="PAUSE"){pause+=mins;return}const counted=workedMinutes(e,mins);worked+=counted;if(counted){const key=st||eventActivity(e)||"AUTRE";actions[key]=(actions[key]||0)+counted;if(e.site)sites[e.site]=(sites[e.site]||0)+counted;if(e.metier)metiers[e.metier]=(metiers[e.metier]||0)+counted}}));const rows=o=>Object.entries(o).sort((a,b)=>b[1]-a[1]).map(([k,v])=>`<div class="statrow"><strong>${esc(labelAction(k)||METIER_LABELS[k]||k)}</strong><span>${fmtMins(v)}</span></div>`).join("");$("stats").innerHTML=`<h3>Temps de travail</h3><div class="statrow"><strong>Temps travaillé (pauses déduites)</strong><span>${fmtMins(worked)}</span></div><div class="statrow"><strong>Pauses déduites</strong><span>${fmtMins(pause)}</span></div><h3>Temps par activité / étape</h3>${rows(actions)||'<p class="empty">Pas encore de durée calculable.</p>'}<h3>Temps par site</h3>${rows(sites)}<h3>Temps par métier</h3>${rows(metiers)||'<p class="empty">Aucun métier renseigné.</p>'}`}
$("period").onchange=renderStats;
// TODO LIST : stockage séparé des pointages (aucune écriture dans KEY).
const TODO_KEY="pointage_dibal_todolist_v1";
const TODO_SUPPRIMES_KEY="pointage_dibal_todolist_supprimees_v1";
function chargerTodosSupprimes(){
 try{
  const brut=localStorage.getItem(TODO_SUPPRIMES_KEY);
  return brut?JSON.parse(brut).filter(x=>x&&x.id):[];
 }catch(erreur){
  console.warn("Lecture des suppressions TODO impossible.",erreur);
  return [];
 }
}
let todosSupprimes=chargerTodosSupprimes();
function sauverTodosSupprimes(){
 try{
  const texte=JSON.stringify(todosSupprimes);
  localStorage.setItem(TODO_SUPPRIMES_KEY,texte);
  if(localStorage.getItem(TODO_SUPPRIMES_KEY)!==texte)throw Error("Vérification échouée");
  return true;
 }catch(erreur){
  console.warn("Enregistrement des suppressions impossible.",erreur);
  alert("Impossible d'enregistrer la suppression. La tâche est conservée.");
  return false;
 }
}
function normaliserTodos(valeur){if(!Array.isArray(valeur))return[];return valeur.filter(x=>x&&typeof x==="object"&&!Array.isArray(x)&&typeof x.text==="string"&&x.text.trim()).map(x=>({id:String(x.id||""),text:x.text.trim(),createdAt:String(x.createdAt||""),done:x.done===true,doneAt:x.doneAt?String(x.doneAt):""})).filter(x=>x.id)}
function nouvelleTodo(texte,maintenant,id){const text=String(texte||"").trim();return text?{id:String(id),text,createdAt:String(maintenant),done:false,doneAt:""}:null}
function chargerTodos(){try{const brut=localStorage.getItem(TODO_KEY);return brut?normaliserTodos(JSON.parse(brut)):[]}catch(erreur){console.warn("Lecture TODO LIST impossible.",erreur);return[]}}
let todos=chargerTodos();
function sauverTodos(){try{const texte=JSON.stringify(todos);localStorage.setItem(TODO_KEY,texte);if(localStorage.getItem(TODO_KEY)!==texte)throw Error("Vérification TODO LIST échouée");return true}catch(erreur){console.warn("Enregistrement TODO LIST impossible.",erreur);alert("Impossible d'enregistrer la TODO LIST sur cet appareil.");return false}}
function renderTodos(){const actives=todos.filter(x=>!x.done),terminees=todos.filter(x=>x.done);const ligne=x=>`<div class="todoRow"><label class="todoCheck"><input type="checkbox" data-todo-toggle="${esc(x.id)}" ${x.done?"checked":""}><span class="${x.done?"todoDone":""}">${esc(x.text)}</span></label><button type="button" class="todoDelete" data-todo-delete="${esc(x.id)}" aria-label="Supprimer la tâche">×</button></div>`;$("todoActive").innerHTML=actives.map(ligne).join("")||'<p class="empty">Aucune tâche en cours.</p>';$("todoCompleted").innerHTML=terminees.map(ligne).join("")||'<p class="empty">Aucune tâche terminée.</p>';$("todoCount").textContent=actives.length?`${actives.length} tâche${actives.length>1?"s":""} en cours`:"Tout est à jour."}
function ouvrirTodos(){show("todoView");renderTodos();$("todoInput").focus()}
$("todoBtn").onclick=ouvrirTodos;
$("backTodos").onclick=()=>{show("logView");render()};
$("todoForm").onsubmit=ev=>{ev.preventDefault();const item=nouvelleTodo($("todoInput").value,new Date().toISOString(),uid());if(!item)return;todos.unshift(item);if(!sauverTodos()){todos.shift();return}$("todoInput").value="";renderTodos();$("todoInput").focus()};
$("todoActive").addEventListener("change",ev=>{const id=ev.target.dataset.todoToggle;if(!id)return;const ancien=todos.find(x=>x.id===id);if(!ancien)return;const avant=ancien.done;ancien.done=ev.target.checked;ancien.doneAt=ancien.done?new Date().toISOString():"";if(!sauverTodos()){ancien.done=avant;ancien.doneAt=avant?ancien.doneAt:""}renderTodos()});
$("todoCompleted").addEventListener("change",ev=>{const id=ev.target.dataset.todoToggle;if(!id)return;const item=todos.find(x=>x.id===id);if(!item)return;const oldDone=item.done,oldDate=item.doneAt;item.done=ev.target.checked;item.doneAt=item.done?new Date().toISOString():"";if(!sauverTodos()){item.done=oldDone;item.doneAt=oldDate}renderTodos()});
function supprimerTodoDepuis(ev){
 const b=ev.target.closest("[data-todo-delete]");
 if(!b)return;
 const id=b.dataset.todoDelete;
 const item=todos.find(x=>x.id===id);
 if(!item)return;
 const avant=todos;
 const anciennesSupprimees=todosSupprimes;
 todos=todos.filter(x=>x.id!==id);
 todosSupprimes=[...todosSupprimes.filter(x=>x.id!==id),{...item,deletedAt:new Date().toISOString()}];
 if(!sauverTodos()||!sauverTodosSupprimes()){
  todos=avant;
  todosSupprimes=anciennesSupprimees;
  sauverTodos();
  sauverTodosSupprimes();
  return;
 }
 renderTodos();
}
$("todoActive").addEventListener("click",supprimerTodoDepuis);$("todoCompleted").addEventListener("click",supprimerTodoDepuis);
function openSettings(){show("settingsView");$("actionsConfig").value=userConfig.actions.map(labelAction).join("\n");$("metiersConfig").value=(userConfig.metiers||DEFAULT_METIERS).map(m=>METIER_LABELS[m]||m).join("\n");fillCommentActionSelect();loadCommentEditor()}
function fillCommentActionSelect(){const s=$("commentAction");s.innerHTML=userConfig.actions.map(a=>`<option value="${esc(a)}">${esc(labelAction(a))}</option>`).join("")}
function loadCommentEditor(){$("commentPhrases").value=(userConfig.comments[$("commentAction").value]||[]).join("\n")}
$("settingsBtn").onclick=openSettings;$("backSettings").onclick=()=>{show("statsView");renderStats()};$("commentAction").onchange=loadCommentEditor;
$("saveSettings").onclick=()=>{const metierLabels=[...new Set($("metiersConfig").value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean))];if(!metierLabels.length){alert("Conserve au moins un métier disponible pour RUNGIS.");return}const metierCodes=Object.fromEntries(Object.entries(METIER_LABELS).map(([k,v])=>[v.toLocaleLowerCase("fr"),k]));userConfig.metiers=metierLabels.map(v=>metierCodes[v.toLocaleLowerCase("fr")]||v.toUpperCase().replace(/\s+/g,"_"));const labels=[...new Set($("actionsConfig").value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean))];if(!labels.length){alert("Il faut conserver au moins une activité.");return}const labelToCode=Object.fromEntries(Object.entries(DEFAULT_LABELS).map(([k,v])=>[v.toLocaleLowerCase("fr"),k]));const oldComments=userConfig.comments;userConfig.actions=labels.map(v=>labelToCode[v.toLocaleLowerCase("fr")]||v);userConfig.comments={...oldComments};if(!saveConfig()){alert("Impossible d'enregistrer les activités sur cet appareil. Vérifie l'espace disponible.");return}fillActionSelect();fillCommentActionSelect();alert("Liste des activités enregistrée sur cet appareil pour "+UTILISATEUR+".")};
$("saveComments").onclick=()=>{const action=$("commentAction").value;userConfig.comments[action]=[...new Set($("commentPhrases").value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean))];if(!saveConfig()){alert("Impossible d'enregistrer les phrases sur cet appareil. Vérifie l'espace disponible.");return}updateSuggestions();alert("Phrases enregistrées pour "+labelAction(action)+".")};
function csv(){const cols=["ID_POINTAGE","UTILISATEUR","APPAREIL_ID","DATE","HEURE","CATEGORIE","ACTIVITE","CLIENT","COMMENTAIRE","STATUT","SUPPRIME_LE","SUPPRIME_PAR","MODIFIE_LE","SITE","METIER","TYPE_ACTIVITE","ETAPE","FACTURATION"];const lines=[cols,...entries.map(e=>[e.id,e.utilisateur||UTILISATEUR,e.appareilId||APPAREIL_ID,e.date,e.time,(eventStage(e)?"":(e.categories||[e.categorie||"D1"]).join("|")),labelAction(e.action),e.client,e.comment,isArchived(e)?"SUP":"ACTIF",e.supprimeLe||"",e.supprimePar||"",e.updatedAt,eventStage(e)?"":(e.site||e.categories?.[0]||""),e.metier||"",e.typeActivite||eventActivity(e),eventStage(e),e.facturation||"NON_RENSEIGNE"])].map(row=>row.map(v=>'"'+String(v??"").replace(/"/g,'""')+'"').join(";"));const blob=new Blob(["\ufeff"+lines.join("\r\n")],{type:"text/csv;charset=utf-8"});const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download="POINTAGES_DIBAL.csv";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
function exporterTodos(){
 const colonnes=["ID","TACHE","STATUT","DATE_CREATION","DATE_REALISATION","DATE_SUPPRESSION"];
 const lignes=[
  colonnes,
  ...todos.map(t=>[t.id,t.text,t.done?"TERMINEE":"A_FAIRE",t.createdAt,t.doneAt,""]),
  ...todosSupprimes.map(t=>[t.id,t.text,"SUPPRIMEE",t.createdAt,t.doneAt||"",t.deletedAt||""])
 ];
 const contenu=lignes.map(row=>row.map(v=>'"'+String(v??"").replace(/"/g,'""')+'"').join(";"));
 const blob=new Blob(["\ufeff"+contenu.join("\r\n")],{type:"text/csv;charset=utf-8"});
 const url=URL.createObjectURL(blob);
 const a=document.createElement("a");
 a.href=url;
 a.download="TODO_DIBAL.csv";
 a.click();
 setTimeout(()=>URL.revokeObjectURL(url),1000);
}
$("exportBtn").onclick=()=>{
 csv();
 exporterTodos();
};
// Consultation et restauration des pointages archivés.
function renderArchives(){
 const archived=sortedArchived();
 $("archiveList").innerHTML=archived.length?archived.map(e=>`<div class="archiveRow">
  <div><strong>${esc(e.date)} · ${esc(e.time)}</strong><br><span>${esc(eventLabel(e))} · ${esc(e.client||"Sans client")}</span><br><small>Archivé le ${esc(e.supprimeLe||"date inconnue")} · ${esc(e.supprimePar||e.utilisateur||"")}</small></div>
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



