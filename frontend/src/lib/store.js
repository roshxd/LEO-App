// Data layer (Report Section 4.1 Data Layer).
//
// Two interchangeable back ends with the same functions:
//   firebase  Firebase Authentication + Cloud Firestore, used when VITE_FIREBASE_API_KEY is set
//   local     browser localStorage, used for demos and offline development
//
// Firestore layout (see firebase/firestore.rules):
//   users/{uid}                                   parent profile and consent
//   users/{uid}/children/{childId}                child profile and practice progress
//   users/{uid}/children/{childId}/sessions/{id}  assessment sessions with every response
//   users/{uid}/children/{childId}/rounds/{id}    practice game rounds
import { seedDemo, DEMO_EMAIL } from './seed.js';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

export const MODE = firebaseConfig.apiKey ? 'firebase' : 'local';

const listeners = new Set();
export function onDataChange(cb) { listeners.add(cb); return () => listeners.delete(cb); }
const changed = () => listeners.forEach((cb) => cb());

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

const AVATAR_COLORS = ['#1F8A7A', '#6C5CE7', '#E07A3F', '#2F6FB2', '#C2477A', '#3E8E41'];
export const avatarColor = (i) => AVATAR_COLORS[i % AVATAR_COLORS.length];

export function newProgress() {
  return { xp: 0, stars: 0, badges: [], levels: {}, recent: {}, perfect: {}, practiceDays: [] };
}

/* ------------------------------------------------------------------ local */

const KEY = 'leo-db-v1';
function readDb() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw);
  } catch { /* storage blocked: fall through to an in-memory db */ }
  return { users: {}, current: null };
}
let memoryDb = null;
function db() { if (!memoryDb) memoryDb = readDb(); return memoryDb; }
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(memoryDb)); } catch { /* in-memory only */ }
  changed();
}

async function hash(text) {
  try {
    const data = new TextEncoder().encode(`leo:${text}`);
    const buf = await crypto.subtle.digest('SHA-256', data);
    return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
  } catch {
    return `plain:${text}`;
  }
}

function ensureDemo() {
  const d = db();
  const exists = Object.values(d.users).some((u) => u.profile.email === DEMO_EMAIL);
  if (!exists) {
    const demo = seedDemo();
    d.users[demo.profile.uid] = demo;
    save();
  }
}

const localAuthListeners = new Set();
const emitAuth = () => { const u = local.currentUser(); localAuthListeners.forEach((cb) => cb(u)); };
const me = () => { const d = db(); return d.current ? d.users[d.current] : null; };
const need = () => { const u = me(); if (!u) throw new Error('Please sign in again.'); return u; };

const local = {
  async init() { ensureDemo(); },
  onAuthChange(cb) { localAuthListeners.add(cb); cb(local.currentUser()); return () => localAuthListeners.delete(cb); },
  currentUser() {
    const u = me();
    return u ? { uid: u.profile.uid, name: u.profile.name, email: u.profile.email, consentAt: u.profile.consentAt } : null;
  },
  async signIn(email, password) {
    const d = db();
    const user = Object.values(d.users).find((u) => u.profile.email.toLowerCase() === email.trim().toLowerCase());
    if (!user || user.profile.pwHash !== (await hash(password))) throw new Error('Email or password is not correct.');
    d.current = user.profile.uid; save(); emitAuth();
  },
  async signUp({ name, email, password }) {
    const d = db();
    if (Object.values(d.users).some((u) => u.profile.email.toLowerCase() === email.trim().toLowerCase())) {
      throw new Error('An account with this email already exists. Please sign in.');
    }
    const id = uid();
    d.users[id] = {
      profile: { uid: id, name: name.trim(), email: email.trim(), pwHash: await hash(password), consentAt: new Date().toISOString() },
      children: {}, sessions: {}, rounds: {},
    };
    d.current = id; save(); emitAuth();
  },
  async signInWithGoogle() {
    // Google sign in needs Firebase. In local mode it opens the demo parent account.
    const d = db();
    ensureDemo();
    d.current = Object.values(d.users).find((u) => u.profile.email === DEMO_EMAIL).profile.uid;
    save(); emitAuth();
  },
  async signOut() { db().current = null; save(); emitAuth(); },
  async recordConsent() { need().profile.consentAt = new Date().toISOString(); save(); },
  async updateProfile(patch) { Object.assign(need().profile, patch); save(); emitAuth(); },

  async listChildren() {
    return Object.values(need().children).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  },
  async saveChild(child) {
    const u = need();
    const id = child.id || uid();
    const existing = u.children[id];
    u.children[id] = {
      progress: newProgress(), createdAt: new Date().toISOString(),
      color: avatarColor(Object.keys(u.children).length), ...existing, ...child, id,
    };
    save();
    return u.children[id];
  },
  async deleteChild(id) {
    const u = need();
    delete u.children[id]; delete u.sessions[id]; delete u.rounds[id]; save();
  },
  async listSessions(childId) {
    return Object.values(need().sessions[childId] || {}).sort((a, b) => a.startedAt.localeCompare(b.startedAt));
  },
  async getSession(sessionId) {
    for (const [childId, list] of Object.entries(need().sessions)) {
      if (list[sessionId]) return { ...list[sessionId], childId };
    }
    return null;
  },
  async saveSession(childId, session) {
    const u = need();
    u.sessions[childId] = u.sessions[childId] || {};
    u.sessions[childId][session.id] = session; save();
    return session;
  },
  async deleteSession(childId, sessionId) {
    delete need().sessions[childId]?.[sessionId]; save();
  },
  async listRounds(childId) {
    return [...(need().rounds[childId] || [])].sort((a, b) => a.at.localeCompare(b.at));
  },
  async saveRound(childId, round) {
    const u = need();
    u.rounds[childId] = u.rounds[childId] || [];
    u.rounds[childId].push(round); save();
  },
  async exportAll() {
    const u = need();
    const { pwHash, ...profile } = u.profile;
    return { profile, children: u.children, sessions: u.sessions, rounds: u.rounds };
  },
  async deleteAccount() {
    const d = db();
    delete d.users[d.current]; d.current = null; save(); emitAuth();
  },
  async resetDemo() {
    const d = db();
    for (const [id, u] of Object.entries(d.users)) if (u.profile.email === DEMO_EMAIL) delete d.users[id];
    d.current = null; ensureDemo(); emitAuth();
  },
};

/* --------------------------------------------------------------- firebase */

let fb = null;
async function firebase() {
  if (fb) return fb;
  const [{ initializeApp }, authMod, fsMod] = await Promise.all([
    import('firebase/app'), import('firebase/auth'), import('firebase/firestore'),
  ]);
  const app = initializeApp(firebaseConfig);
  fb = { auth: authMod.getAuth(app), db: fsMod.getFirestore(app), A: authMod, F: fsMod };
  return fb;
}

function fbMessage(e) {
  const code = e?.code || '';
  if (code.includes('permission-denied') || /insufficient permissions/i.test(e?.message || '')) {
    return 'Firestore security rules are not published yet. Publish firebase/firestore.rules in the Firebase console (Firestore Database > Rules).';
  }
  if (code === 'auth/operation-not-allowed') return 'Email/Password sign in is turned off. Turn it on in Firebase console > Authentication > Sign-in method.';
  if (code === 'auth/weak-password') return 'Password must be at least 6 characters.';
  if (code === 'auth/invalid-email') return 'That email address is not valid.';
  return e?.message || 'Something went wrong. Please try again.';
}

let fbUser = null;
const firebaseStore = {
  async init() { await firebase(); },
  onAuthChange(cb) {
    let unsub = () => {};
    firebase().then(({ auth, A, F, db: fdb }) => {
      unsub = A.onAuthStateChanged(auth, async (user) => {
        if (!user) { fbUser = null; cb(null); return; }
        let data = {};
        try {
          const ref = F.doc(fdb, 'users', user.uid);
          const snap = await F.getDoc(ref);
          if (snap.exists()) data = snap.data();
          else await F.setDoc(ref, { name: user.displayName || 'Parent', email: user.email }, { merge: true });
        } catch (e) { console.error('[LEO] Firestore:', fbMessage(e)); }
        fbUser = { uid: user.uid, name: data.name || user.displayName || 'Parent', email: user.email, consentAt: data.consentAt || null };
        cb(fbUser);
      });
    });
    return () => unsub();
  },
  currentUser() { return fbUser; },
  async signIn(email, password) {
    const { auth, A } = await firebase();
    try { await A.signInWithEmailAndPassword(auth, email, password); } catch { throw new Error('Email or password is not correct.'); }
  },
  async signUp({ name, email, password }) {
    const { auth, A, F, db: fdb } = await firebase();
    let cred;
    try {
      cred = await A.createUserWithEmailAndPassword(auth, email, password);
      try { await A.sendEmailVerification(cred.user); } catch { /* optional */ }
    } catch (e) {
      // A half-finished earlier sign up left the login behind: finish it instead of failing
      if (e.code !== 'auth/email-already-in-use') throw new Error(fbMessage(e));
      try { cred = await A.signInWithEmailAndPassword(auth, email, password); } catch { throw new Error('An account with this email already exists. Please sign in.'); }
    }
    await A.updateProfile(cred.user, { displayName: name });
    try {
      await F.setDoc(F.doc(fdb, 'users', cred.user.uid), { name, email, consentAt: new Date().toISOString() }, { merge: true });
    } catch (e) { throw new Error(fbMessage(e)); }
    if (fbUser) { fbUser = { ...fbUser, name, consentAt: new Date().toISOString() }; changed(); }
  },
  async signInWithGoogle() {
    const { auth, A, F, db: fdb } = await firebase();
    const cred = await A.signInWithPopup(auth, new A.GoogleAuthProvider());
    const ref = F.doc(fdb, 'users', cred.user.uid);
    const snap = await F.getDoc(ref);
    if (!snap.exists()) await F.setDoc(ref, { name: cred.user.displayName, email: cred.user.email, consentAt: new Date().toISOString() });
  },
  async signOut() { const { auth, A } = await firebase(); await A.signOut(auth); },
  async recordConsent() {
    const { F, db: fdb } = await firebase();
    await F.setDoc(F.doc(fdb, 'users', fbUser.uid), { consentAt: new Date().toISOString() }, { merge: true });
  },
  async updateProfile(patch) {
    const { F, db: fdb } = await firebase();
    await F.setDoc(F.doc(fdb, 'users', fbUser.uid), patch, { merge: true });
    fbUser = { ...fbUser, ...patch }; changed();
  },
  async idToken() { const { auth } = await firebase(); return auth.currentUser ? auth.currentUser.getIdToken() : null; },

  async listChildren() {
    const { F, db: fdb } = await firebase();
    const snap = await F.getDocs(F.collection(fdb, 'users', fbUser.uid, 'children'));
    return snap.docs.map((d) => d.data()).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  },
  async saveChild(child) {
    const { F, db: fdb } = await firebase();
    const id = child.id || uid();
    const ref = F.doc(fdb, 'users', fbUser.uid, 'children', id);
    const snap = await F.getDoc(ref);
    const count = (await F.getDocs(F.collection(fdb, 'users', fbUser.uid, 'children'))).size;
    const full = { progress: newProgress(), createdAt: new Date().toISOString(), color: avatarColor(count), ...(snap.exists() ? snap.data() : {}), ...child, id };
    await F.setDoc(ref, full); changed();
    return full;
  },
  async deleteChild(id) {
    const { F, db: fdb } = await firebase();
    for (const sub of ['sessions', 'rounds']) {
      const snap = await F.getDocs(F.collection(fdb, 'users', fbUser.uid, 'children', id, sub));
      await Promise.all(snap.docs.map((d) => F.deleteDoc(d.ref)));
    }
    await F.deleteDoc(F.doc(fdb, 'users', fbUser.uid, 'children', id)); changed();
  },
  async listSessions(childId) {
    const { F, db: fdb } = await firebase();
    const snap = await F.getDocs(F.collection(fdb, 'users', fbUser.uid, 'children', childId, 'sessions'));
    return snap.docs.map((d) => d.data()).sort((a, b) => a.startedAt.localeCompare(b.startedAt));
  },
  async getSession(sessionId) {
    for (const child of await firebaseStore.listChildren()) {
      const { F, db: fdb } = await firebase();
      const snap = await F.getDoc(F.doc(fdb, 'users', fbUser.uid, 'children', child.id, 'sessions', sessionId));
      if (snap.exists()) return { ...snap.data(), childId: child.id };
    }
    return null;
  },
  async saveSession(childId, session) {
    const { F, db: fdb } = await firebase();
    await F.setDoc(F.doc(fdb, 'users', fbUser.uid, 'children', childId, 'sessions', session.id), session); changed();
    return session;
  },
  async deleteSession(childId, sessionId) {
    const { F, db: fdb } = await firebase();
    await F.deleteDoc(F.doc(fdb, 'users', fbUser.uid, 'children', childId, 'sessions', sessionId)); changed();
  },
  async listRounds(childId) {
    const { F, db: fdb } = await firebase();
    const snap = await F.getDocs(F.collection(fdb, 'users', fbUser.uid, 'children', childId, 'rounds'));
    return snap.docs.map((d) => d.data()).sort((a, b) => a.at.localeCompare(b.at));
  },
  async saveRound(childId, round) {
    const { F, db: fdb } = await firebase();
    await F.setDoc(F.doc(fdb, 'users', fbUser.uid, 'children', childId, 'rounds', round.id), round); changed();
  },
  async exportAll() {
    const children = await firebaseStore.listChildren();
    const sessions = {}, rounds = {};
    for (const c of children) { sessions[c.id] = await firebaseStore.listSessions(c.id); rounds[c.id] = await firebaseStore.listRounds(c.id); }
    return { profile: fbUser, children, sessions, rounds };
  },
  async deleteAccount() {
    const { F, db: fdb, auth, A } = await firebase();
    for (const c of await firebaseStore.listChildren()) await firebaseStore.deleteChild(c.id);
    await F.deleteDoc(F.doc(fdb, 'users', fbUser.uid));
    await A.deleteUser(auth.currentUser);
  },
  async resetDemo() { /* demo data exists only in local mode */ },
};

export const store = MODE === 'firebase' ? firebaseStore : local;
export const isDemoAvailable = MODE === 'local';
export { DEMO_EMAIL };
export { DEMO_PASSWORD } from './seed.js';

// Keep a child's practice progress in step after a game round
export async function updateChild(childId, fn) {
  const children = await store.listChildren();
  const child = children.find((c) => c.id === childId);
  if (!child) return null;
  const next = fn(structuredClone({ ...child, progress: { ...newProgress(), ...child.progress } }));
  return store.saveChild(next);
}
