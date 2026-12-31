// ============================================================
// sync.js — connexion à Firebase (Auth + Firestore)
// Offre gratuite (Spark) : largement suffisante pour ABBA.
// ============================================================
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword,
  onAuthStateChanged, signOut, updateProfile,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  getFirestore, doc, getDoc, setDoc, deleteDoc, onSnapshot, serverTimestamp,
  enableIndexedDbPersistence, getDocFromCache, getDocsFromCache, collection, getDocs, query, where, orderBy, updateDoc,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { firebaseConfig, ADMIN_EMAILS } from "./firebase-config.js";

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

// Les plans de lecture proposés par le PPV sont créés dans Gestion (autre projet Firebase). On les lit d'abord là-bas (immédiat) ;
// si Gestion ne répond pas, on prend la copie que la synchronisation dépose dans la base des Bâtisseurs.
let dbGestion = null;
try {
  dbGestion = getFirestore(initializeApp({
    apiKey: "AIzaSyAZQjTt-LO5Hbvxo85bdhbbJwDfihfDZ7Y", authDomain: "abba-g.firebaseapp.com", projectId: "abba-g",
    storageBucket: "abba-g.firebasestorage.app", messagingSenderId: "902480845978", appId: "1:902480845978:web:0491a8bb5f7434ba3f1323",
  }, "gestion"));
} catch (e) { dbGestion = null; }

// Permet à l'app de continuer à fonctionner hors connexion (le PWA reste utilisable dans le bus, au village, etc.)
try { enableIndexedDbPersistence(db); } catch (e) { /* déjà activé dans un autre onglet — sans gravité */ }

function isAdminEmail(email) {
  return !!email && ADMIN_EMAILS.map(e => e.toLowerCase()).includes(String(email).toLowerCase());
}

/* ---------- AUTHENTIFICATION ---------- */
async function signUp(nom, telephone, email, password) {
  const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
  await updateProfile(cred.user, { displayName: nom.trim() });
  await setDoc(doc(db, "users", cred.user.uid), {
    nom: nom.trim(), telephone: telephone.trim(), email: email.trim().toLowerCase(), createdAt: serverTimestamp(),
  });
  return cred.user;
}
async function logIn(email, password) {
  const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
  return cred.user;
}
async function logOut() { await signOut(auth); }
/* Lecture ponctuelle qui ne casse pas hors connexion : réseau d'abord, puis la copie gardée sur le téléphone, sinon « rien trouvé ». */
const _horsReseau = (e) => (typeof navigator !== "undefined" && navigator.onLine === false) || /unavailable|offline|network|failed-precondition/i.test(String((e && (e.code || e.message)) || ""));
const _docVide = (ref) => ({ exists: () => false, data: () => undefined, id: ref.id, ref, metadata: { fromCache: true } });
async function lireDoc(ref) {
  try { return await getDoc(ref); } catch (e) {
    if (!_horsReseau(e)) throw e;
    try { return await getDocFromCache(ref); } catch (e2) { return _docVide(ref); }
  }
}
async function getUserProfile(uid) {
  const snap = await lireDoc(doc(db, "users", uid));
  return snap.exists() ? snap.data() : null;
}
function watchAuth(callback) { onAuthStateChanged(auth, callback); }

/* ---------- RÉGLAGES (petit document, toujours en direct) ---------- */
function watchSettings(uid, callback) {
  return onSnapshot(doc(db, "users", uid, "priv", "settings"), (snap) => {
    callback(snap.exists() ? snap.data() : null);
  }, (err) => console.error("watchSettings:", err));
}
async function saveSettings(uid, settings) {
  await setDoc(doc(db, "users", uid, "priv", "settings"), settings);
}

/* ---------- AGENDA (petit document, toujours en direct) ---------- */
function watchAgenda(uid, callback) {
  return onSnapshot(doc(db, "users", uid, "priv", "agenda"), (snap) => {
    callback(snap.exists() ? (snap.data().tasks || []) : []);
  }, (err) => console.error("watchAgenda:", err));
}
async function saveAgenda(uid, tasks) {
  await setDoc(doc(db, "users", uid, "priv", "agenda"), { tasks });
}

/* ---------- PLANS DE LECTURE (espace privé, toujours en direct) ---------- */
function watchPlans(uid, callback) {
  return onSnapshot(doc(db, "users", uid, "priv", "plans"), (snap) => {
    callback(snap.exists() ? (snap.data().list || []) : []);
  }, (err) => console.error("watchPlans:", err));
}
async function savePlans(uid, list) {
  await setDoc(doc(db, "users", uid, "priv", "plans"), { list });
}

/* ---------- DETTES (petit document, toujours en direct) ---------- */
function watchDettes(uid, callback) {
  return onSnapshot(doc(db, "users", uid, "priv", "dettes"), (snap) => {
    callback(snap.exists() ? (snap.data().list || []) : []);
  }, (err) => console.error("watchDettes:", err));
}
async function saveDettes(uid, list) {
  await setDoc(doc(db, "users", uid, "priv", "dettes"), { list });
}

/* ---------- BUDGET (petit document, toujours en direct) ---------- */
function watchBudget(uid, callback) {
  return onSnapshot(doc(db, "users", uid, "priv", "budget"), (snap) => {
    if (!snap.exists() && snap.metadata.fromCache) return;   // hors connexion : ne pas écraser le budget du serveur
    callback(snap.exists() ? snap.data() : null);
  }, (err) => console.error("watchBudget:", err));
}
async function saveBudget(uid, budget) {
  await setDoc(doc(db, "users", uid, "priv", "budget"), budget);
}

/* ---------- STOCK ET MATÉRIEL (registre séparé) ---------- */
function watchStock(uid, callback) {
  return onSnapshot(doc(db, "users", uid, "priv", "stock"), (snap) => {
    if (!snap.exists() && snap.metadata.fromCache) return;   // hors connexion : ne pas prendre « rien reçu » pour « vide »
    callback(snap.exists() ? snap.data() : null);
  }, (err) => console.error("watchStock:", err));
}
async function saveStock(uid, stock) {
  await setDoc(doc(db, "users", uid, "priv", "stock"), stock);
}

/* ---------- MODULES DU PARCOURS BÂTISSEUR ---------- */
// Liste partagée des modules (comme la checklist), modifiable par les coordinateurs
function watchModulesConfig(callback) {
  return onSnapshot(doc(db, "config", "modules"), (snap) => {
    callback(snap.exists() ? snap.data().list : null);
  }, (err) => console.error("watchModulesConfig:", err));
}
async function saveModulesConfig(list) {
  await setDoc(doc(db, "config", "modules"), { list, updatedAt: serverTimestamp() });
}
// Progression personnelle de chaque Bâtisseur (petit document, toujours en direct)
function watchParcours(uid, callback) {
  return onSnapshot(doc(db, "users", uid, "priv", "parcours"), (snap) => {
    callback(snap.exists() ? (snap.data().modulesTermines || []) : []);
  }, (err) => console.error("watchParcours:", err));
}
async function saveParcours(uid, modulesTermines) {
  await setDoc(doc(db, "users", uid, "priv", "parcours"), { modulesTermines });
}

/* ---------- DONNÉES MENSUELLES (spirituel + bilans + finance, un document par mois AAAA-MM) ----------
   Chaque sauvegarde ne réécrit que le mois concerné — les données ne grossissent jamais
   sans limite, même après des années d'usage quotidien. */
function watchMonth(uid, monthKey, callback) {
  return onSnapshot(doc(db, "users", uid, "months", monthKey), (snap) => {
    callback(snap.exists() ? snap.data() : null);
  }, (err) => console.error("watchMonth:", err));
}
async function getMonthOnce(uid, monthKey) {
  const snap = await lireDoc(doc(db, "users", uid, "months", monthKey));
  return snap.exists() ? snap.data() : null;
}
async function saveMonth(uid, monthKey, monthData) {
  await setDoc(doc(db, "users", uid, "months", monthKey), monthData);
}
async function loadAllMonths(uid) {
  const snap = await getDocs(collection(db, "users", uid, "months"));
  const result = {};
  snap.docs.forEach((d) => { result[d.id] = d.data(); });
  return result;
}
async function deleteAllMonths(uid) {
  const snap = await getDocs(collection(db, "users", uid, "months"));
  await Promise.all(snap.docs.map((d) => deleteDoc(d.ref)));
}

/* ---------- MIGRATION AUTOMATIQUE depuis l'ancien format (un seul gros document) ----------
   S'exécute une seule fois par compte, de façon transparente, à la première connexion
   après cette mise à jour. Répartit les anciennes données par mois. */
async function migrateLegacyIfNeeded(uid) {
  const migFlagRef = doc(db, "users", uid, "priv", "migrated");
  const migFlagSnap = await getDoc(migFlagRef);
  if (migFlagSnap.exists()) return; // déjà migré

  const legacyRef = doc(db, "users", uid, "priv", "main");
  const legacySnap = await getDoc(legacyRef);
  if (!legacySnap.exists()) {
    await setDoc(migFlagRef, { done: true, at: serverTimestamp() });
    return; // nouveau compte, rien à migrer
  }

  const legacy = legacySnap.data() || {};
  const monthBuckets = {}; // { "2026-08": { spiritual:{}, journal:{}, transactions:[] } }
  function bucket(monthKey) {
    if (!monthBuckets[monthKey]) monthBuckets[monthKey] = { spiritual: {}, journal: {}, transactions: [] };
    return monthBuckets[monthKey];
  }

  Object.entries(legacy.spiritual || {}).forEach(([date, val]) => {
    bucket(date.slice(0, 7)).spiritual[date] = val;
  });
  Object.entries(legacy.journal || {}).forEach(([date, val]) => {
    bucket(date.slice(0, 7)).journal[date] = val;
  });
  (legacy.transactions || []).forEach((tx) => {
    bucket((tx.date || "").slice(0, 7) || "sans-date").transactions.push(tx);
  });

  const writes = Object.entries(monthBuckets).map(([monthKey, data]) => saveMonth(uid, monthKey, data));
  if (legacy.settings) writes.push(saveSettings(uid, legacy.settings));
  if (legacy.agenda) writes.push(saveAgenda(uid, legacy.agenda));
  await Promise.all(writes);
  await setDoc(migFlagRef, { done: true, at: serverTimestamp() });
}


/* ---------- CHECKLIST SPIRITUELLE PARTAGÉE ---------- */
function watchChecklist(callback) {
  return onSnapshot(doc(db, "config", "checklist"), (snap) => {
    callback(snap.exists() ? snap.data().categories : null);
  }, (err) => console.error("watchChecklist:", err));
}
async function saveChecklist(categories) {
  await setDoc(doc(db, "config", "checklist"), { categories, updatedAt: serverTimestamp() });
}

/* ---------- COORDINATEURS (lecture seule : la liste se gère dans Gestion) ---------- */
function watchAdmins(callback) {
  return onSnapshot(collection(db, "admins"), (snap) => {
    callback(snap.docs.map(d => d.id));
  }, (err) => console.error("watchAdmins:", err));
}

/* Calendrier de lecture de la Bible : même emplacement que dans le Parcours (formation/{uid}/lecture/{plan}),
   donc l'avancement est le même dans les deux applications. */
function watchLecture(uid, planId, callback) {
  return onSnapshot(doc(db, "formation", uid, "lecture", planId), (snap) => callback(snap.exists() ? snap.data() : null),
    (err) => console.error("watchLecture:", err));
}
async function saveLecture(uid, planId, data) {
  await setDoc(doc(db, "formation", uid, "lecture", planId), { ...data, updatedAt: serverTimestamp() });
}

/* ---------- Versions de la Bible réservées (visibles aux Bâtisseurs seulement quand le PPV l'a décidé dans Gestion) ---------- */
async function loadBibleMetas() {
  const s = await getDocs(collection(db, "bibles_meta"));
  return s.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => String(a.nom).localeCompare(String(b.nom)));
}
// A-t-elle déjà demandé l'accès au Parcours Bâtisseur ? (document lisible par la personne seule)
async function aDemandeParcours(uid) {
  const s = await getDoc(doc(db, "enrollments", uid + "_parcours"));
  return s.exists();
}
const msVers = (x) => (x && x.toMillis ? x.toMillis() : Number(x) || 0);
async function lirePlansModeles(base) {
  const s = await getDocs(query(collection(base, "plans_modeles"), where("publie", "==", true)));
  return s.docs.map((d) => { const x = d.data(); return { id: d.id, ...x, creeLe: msVers(x.creeLe), majLe: msVers(x.majLe) }; });
}
async function loadPlansModeles() {
  const delai = (ms) => new Promise((_, rej) => setTimeout(() => rej(new Error("delai")), ms));
  const direct = dbGestion ? Promise.race([lirePlansModeles(dbGestion), delai(6000)]) : Promise.reject(new Error("pas de lien"));
  const copie = lirePlansModeles(db); copie.catch(() => {});
  let liste;
  try { liste = await direct; } catch (e) { liste = await copie; } // si les deux échouent, l'erreur remonte : l'appelant garde sa copie du téléphone
  return liste.sort((a, b) => (a.creeLe || 0) - (b.creeLe || 0));
}
async function loadBibleLivre(cle) {
  const s = await getDoc(doc(db, "bibles_protegees", cle));
  return s.exists() ? s.data() : null;
}

/* ---------- NOTES PERSONNELLES (users/{uid}/notes : les mêmes que dans Parcours Bâtisseur, lisibles par la personne seule) ---------- */
function watchNotes(uid, callback) {
  const q = query(collection(db, "users", uid, "notes"), orderBy("creeLe", "desc"));
  return onSnapshot(q, (snap) => callback(snap.docs.map((d) => ({ id: d.id, ...d.data() }))), (err) => console.error("watchNotes:", err));
}
/* ---------- Surlignages et signets de la Bible : users/{uid}/marques/{livre_chapitre_verset} ---------- */
function watchMarques(uid, callback) {
  return onSnapshot(collection(db, "users", uid, "marques"), (snap) => callback(snap.docs.map((d) => ({ id: d.id, ...d.data() }))), (err) => { console.error("watchMarques:", err); callback([]); });
}
async function saveMarque(uid, l, c, v, couleur, signet) {
  const id = `${l}_${c}_${v}`;
  if (!couleur && !signet) { await deleteDoc(doc(db, "users", uid, "marques", id)); return; }
  await setDoc(doc(db, "users", uid, "marques", id), { l, c, v, couleur: couleur || "", signet: !!signet, modifieLe: serverTimestamp() });
}
async function addNote(uid, note) {
  const ref = doc(collection(db, "users", uid, "notes"));
  await setDoc(ref, { ...note, creeLe: serverTimestamp(), modifieLe: serverTimestamp() });
  return ref.id;
}
async function updateNote(uid, id, champs) { await updateDoc(doc(db, "users", uid, "notes", id), { ...champs, modifieLe: serverTimestamp() }); }
async function deleteNote(uid, id) { await deleteDoc(doc(db, "users", uid, "notes", id)); }

window.AbbaSync = {
  watchNotes, addNote, updateNote, deleteNote, watchMarques, saveMarque,
  loadBibleMetas, loadBibleLivre, loadPlansModeles, aDemandeParcours, watchPlans, savePlans,
  watchLecture, saveLecture,
  isAdminEmail,
  signUp, logIn, logOut, watchAuth, getUserProfile,
  watchSettings, saveSettings,
  watchAgenda, saveAgenda,
  watchDettes, saveDettes,
  watchBudget, saveBudget,
  watchStock, saveStock,
  watchModulesConfig, saveModulesConfig,
  watchParcours, saveParcours,
  watchMonth, getMonthOnce, saveMonth, loadAllMonths, deleteAllMonths,
  migrateLegacyIfNeeded,
  watchChecklist, saveChecklist,
  watchAdmins,
};
