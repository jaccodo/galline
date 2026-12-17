// Due archivi con le stesse funzioni: Firestore (vero) e prova (?prova, solo in questo browser, si aggiorna tra le schede).
// guarda(percorso, cb): collezione → elenco [{id, ...}], documento → oggetto o null. Restituisce la funzione per smettere.

const eDoc = p => p.split('/').length % 2 === 0;

export async function apriVero() {
  const V = '10.12.2', base = `https://www.gstatic.com/firebasejs/${V}/firebase-`;
  const [{ initializeApp }, A, S, { firebaseConfig }] = await Promise.all([
    import(base + 'app.js'), import(base + 'auth.js'), import(base + 'firestore.js'), import('./firebase-config.js')]);
  const app = initializeApp(firebaseConfig), auth = A.getAuth(app), db = S.getFirestore(app);
  await auth.authStateReady();

  let regia = false, rifiutato = false;
  if (auth.currentUser && !auth.currentUser.isAnonymous) {
    try { await S.getDoc(S.doc(db, 'natale_regia/accesso')); regia = true; }
    catch (e) {
      if (e.code !== 'permission-denied') throw e;
      rifiutato = true;
      await A.signOut(auth);
    }
  }
  if (!auth.currentUser) await A.signInAnonymously(auth);

  return {
    uid: auth.currentUser.uid, regia, rifiutato,
    guarda(p, cb, err = () => {}) {
      return eDoc(p)
        ? S.onSnapshot(S.doc(db, p), d => cb(d.exists() ? d.data() : null), err)
        : S.onSnapshot(S.collection(db, p), q => cb(q.docs.map(d => ({ ...d.data(), id: d.id }))), err);
    },
    scrivi: (p, dati) => S.setDoc(S.doc(db, p), dati),
    togli: p => S.deleteDoc(S.doc(db, p)),
    async entra() {
      const g = new A.GoogleAuthProvider();
      g.setCustomParameters({ prompt: 'select_account' });
      await A.signInWithPopup(auth, g);
      location.reload();
    },
    async esci() { await A.signOut(auth); location.reload(); },
  };
}

export async function apriProva(regia) {
  const K = 'natale-prova';
  if (!localStorage[K]) {
    const d = { 'natale_stato/partita': { fase: 'attesa' } };
    ['Anna', 'Bruno', 'Carla', 'Dino', 'Elsa', 'Fabio'].forEach((nome, i) => d['natale_persone/p' + i] = { nome, ordine: i });
    [['Cappuccino d’oro', 'A chi fa la schiuma più bella di tutto il bar.'],
     ['Ritardatario dell’anno', 'La sveglia suona per tutti, ma per qualcuno è solo un consiglio.'],
     ['Memoria di ferro', 'Ricorda gli ordini di tutti i clienti, anche quelli di tre anni fa.']]
      .forEach(([titolo, descrizione], i) => d['natale_premi/r' + i] = { titolo, descrizione, ordine: i });
    localStorage[K] = JSON.stringify(d);
  }
  const uid = sessionStorage.uid ||= 'u' + Math.random().toString(36).slice(2);
  const leggi = () => JSON.parse(localStorage[K]);
  const occhi = new Set();
  const avvisa = () => occhi.forEach(f => f());
  addEventListener('storage', avvisa);
  const cambia = f => { const d = leggi(); f(d); localStorage[K] = JSON.stringify(d); avvisa(); };
  return {
    uid, regia,
    guarda(p, cb) {
      let prima;
      const f = () => {
        const d = leggi();
        const v = eDoc(p) ? d[p] ?? null : Object.keys(d)
          .filter(k => k.startsWith(p + '/') && !k.slice(p.length + 1).includes('/'))
          .map(k => ({ ...d[k], id: k.slice(p.length + 1) }));
        const s = JSON.stringify(v);
        if (s !== prima) { prima = s; cb(v); }
      };
      occhi.add(f); queueMicrotask(f);
      return () => occhi.delete(f);
    },
    async scrivi(p, dati) {
      if (/^natale_posti|\/voti\//.test(p) && leggi()[p]) throw Object.assign(new Error(), { code: 'permission-denied' });
      cambia(d => d[p] = dati);
    },
    async togli(p) { cambia(d => delete d[p]); },
    async entra() { location.search = '?prova&regia'; },
    async esci() { location.search = '?prova'; },
  };
}
