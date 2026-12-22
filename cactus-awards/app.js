import { apriVero, apriProva } from './dati.js';

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt()};`);
const Q = new URLSearchParams(location.search), PROVA = Q.has('prova');
const LINK = 'https://jaccodo.github.io/galline/cactus-awards/';
const perOrdine = (a, b) => (a.ordine ?? 0) - (b.ordine ?? 0);

// stato, persone e posti li vedono tutti; premi e voti arrivano solo alla regia
const S = { stato: undefined, persone: null, posti: null, premi: null, voti: {}, mioVoto: undefined, scelta: null, occupato: false };
let D;

/* ---------- utilità ---------- */
let tAvviso;
function avvisa(t) {
  $('avviso').textContent = t; $('avviso').hidden = false;
  clearTimeout(tAvviso); tAvviso = setTimeout(() => $('avviso').hidden = true, 4000);
}
// Riscrive un pezzo di pagina solo se è cambiato (così le animazioni partono una volta sola).
function metti(el, html) { if (el._h !== html) { el._h = html; el.innerHTML = html; } }
async function fai(f) {
  if (S.occupato) return;
  S.occupato = true; disegna();
  try { await f(); }
  catch (e) { console.error(e); avvisa(e.code === 'permission-denied' ? 'Non è andata: aggiorna la pagina e riprova.' : 'Connessione assente: riprova tra poco.'); }
  finally { S.occupato = false; disegna(); }
}
function chiedi(titolo, si, corpo = '') {
  $('dTitolo').textContent = titolo; $('dSi').textContent = si; $('dCorpo').innerHTML = corpo;
  const d = $('dlg'); d.returnValue = 'no'; d.showModal();
  return new Promise(ok => d.addEventListener('close', () => ok(d.returnValue === 'si'), { once: true }));
}
const nuovoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const nome = id => S.persone.find(p => p.id === id)?.nome ?? '?';
const mioPosto = () => S.posti?.find(p => p.uid === D.uid && S.persone?.some(x => x.id === p.id))?.id ?? null;

/* ---------- disegni ---------- */
const COL = ['#ffd166', '#f9c5de', '#ff6b6b', '#fff'];
function filo() {
  const { n = 0, tot = 0, fase } = S.stato;
  const N = tot || 9, y = t => 8 + 4 * 24 * t * (1 - t);
  let s = `<svg class="filo" viewBox="0 0 400 62" aria-hidden="true"><path d="M0 8Q200 56 400 8" fill="none" stroke="#00382f" stroke-width="3"/>`;
  for (let i = 0; i < N; i++) {
    const t = (i + .5) / N, x = 400 * t, c = COL[i % 4], r = Math.min(8, 130 / N);
    const ora = fase === 'voto' && i === n, accesa = fase !== 'voto' || i <= n;
    s += `<g transform="translate(${x.toFixed(1)} ${y(t).toFixed(1)})">${ora ? `<circle cy="13" r="${r * 2}" fill="${c}" opacity=".35"/>` : ''}
      <rect x="-3" y="-2" width="6" height="7" rx="1.5" fill="#00382f"/><ellipse cy="13" rx="${ora ? r * 1.15 : r}" ry="${ora ? r * 1.45 : r * 1.25}" fill="${accesa ? c : '#00574a'}" ${ora ? 'class="accesa"' : ''}/></g>`;
  }
  return s + '</svg>';
}
const CACTUS = (() => {
  const fiocchi = [[40, 60, 4], [92, 120, 3], [60, 220, 4], [330, 60, 3], [358, 150, 4], [320, 250, 3], [110, 30, 3], [290, 110, 3], [30, 300, 3], [370, 290, 4]];
  const luci = [[190, 128], [214, 168], [188, 214], [212, 262], [190, 308], [124, 218], [128, 178], [276, 190], [272, 152], [160, 238], [240, 208]];
  return `<svg viewBox="0 0 400 400" aria-hidden="true">
  <g fill="#fff" opacity=".55">${fiocchi.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join('')}</g>
  <path d="M0 330Q120 292 220 318T400 306V400H0Z" fill="#f9c5de"/>
  <ellipse cx="206" cy="350" rx="92" ry="12" fill="#e7a3c4"/>
  <g fill="none" stroke-linecap="round" stroke-linejoin="round">
    <path stroke="#cfe3dd" stroke-width="56" d="M204 322V112M204 248H152Q128 248 128 224V182M204 218H252Q276 218 276 194V156"/>
    <path stroke="#fff" stroke-width="46" d="M200 322V112M200 246H152Q126 246 126 222V182M200 216H250Q273 216 273 192V156"/>
  </g>
  <path d="M0 362Q140 326 260 350T400 340V400H0Z" fill="#fff"/>
  <path d="M202 18l13 27 30 4-22 21 6 30-27-15-27 15 6-30-22-21 30-4z" fill="#ffd166"/>
  <g>${luci.map(([x, y], i) => `<circle class="luce" cx="${x}" cy="${y}" r="9" fill="${['#e23d4b', '#ffb92e', '#ef7fb0', '#006f5c'][i % 4]}"/>`).join('')}</g></svg>`;
})();
const scena = (titolo, testo, extra = '') => `<div class="attesa"><div class="detto"><h1>${titolo}</h1><p class="sotto">${testo}</p>${extra}</div>${CACTUS}</div>`;

function premioHtml() {
  const s = S.stato;
  return s.fase !== 'voto' ? '' : `<section class="premio" data-p="${esc(s.premioId)}"><span class="num">Premio ${s.n + 1} di ${s.tot}</span><h1>${esc(s.titolo)}</h1>${s.descrizione ? `<p>${esc(s.descrizione)}</p>` : ''}</section>`;
}
function chiSei(titolo) {
  const presi = new Set(S.posti.map(p => p.id));
  return `<section class="blocco"><h2>${titolo}</h2>${S.persone.length
    ? `<div class="nomi">${S.persone.map(p => `<button data-fa="siediti" data-id="${esc(p.id)}" ${presi.has(p.id) || S.occupato ? 'disabled' : ''}>${esc(p.nome)}${presi.has(p.id) ? '<small>già entrato</small>' : ''}</button>`).join('')}</div>
       ${D.regia ? '' : '<p class="sotto">Non trovi il tuo nome? Chiedi a chi organizza.</p>'}`
    : '<p class="sotto">L’elenco degli invitati non è ancora pronto. Resta qui: comparirà da solo.</p>'}</section>`;
}
function votoHtml(io) {
  if (S.mioVoto === undefined) return '';
  if (S.mioVoto) return `<div class="fatto"><h2>Voto inviato</h2><p>Hai scelto <strong>${S.mioVoto.per === io ? 'te' : esc(nome(S.mioVoto.per))}</strong>.</p>${D.regia ? '' : `<p>Il prossimo premio comparirà qui da solo.</p><p class="tue">${conMedaglie(mieMedaglie(io))} Finora hai vinto ${medaglie(mieMedaglie(io))}.</p>`}</div>`;
  return `<section class="blocco"><h2>A chi lo dai?</h2><div class="nomi">${S.persone.map(p =>
    `<button data-fa="scegli" data-id="${esc(p.id)}" aria-pressed="${S.scelta === p.id}">${esc(p.nome)}${p.id === io ? '<small>sei tu</small>' : ''}</button>`).join('')}</div></section>`;
}
const bottoneVoto = io => `<button class="forte" data-fa="vota" ${!S.scelta || S.occupato ? 'disabled' : ''}>${S.occupato ? 'Invio…' : !S.scelta ? 'Scegli un nome' : S.scelta === io ? 'Vota per te' : 'Vota per ' + esc(nome(S.scelta))}</button>`;

/* ---------- medaglie ---------- */
// Una medaglia a chi vince un premio (a pari merito, a tutti i primi). Le calcola la regia dai voti dei premi già chiusi
// e le scrive nel premio in corso (natale_stato/partita.medaglie), così ognuno vede le sue.
const MEDAGLIA = '<svg class="med" viewBox="0 0 24 30" aria-hidden="true"><path d="M7 0h4l3 9h-4zM17 0h-4l-3 9h4z" fill="#c92a3c"/><circle cx="12" cy="19" r="10" fill="#ffd166"/><circle cx="12" cy="19" r="6.5" fill="none" stroke="#e0a93a" stroke-width="2"/></svg>';
const medaglie = n => n === 1 ? '1 medaglia' : n + ' medaglie';
const mieMedaglie = io => S.stato.medaglie?.[io] ?? 0;
function medagliere(chiusi) {
  const m = {};
  for (const p of S.premi.slice(0, chiusi)) {
    const r = conta(p.id);
    r.filter(x => x.n === r[0].n).forEach(x => m[x.id] = (m[x.id] ?? 0) + 1);
  }
  return m;
}
// Classifica: [{id, n}] dal più premiato; i primi (anche a pari merito) vincono il CACTUS AWARDS.
const classifica = () => Object.entries(S.stato.medaglie ?? {}).map(([id, n]) => ({ id, n })).filter(x => x.n && S.persone.some(p => p.id === x.id))
  .sort((a, b) => b.n - a.n || nome(a.id).localeCompare(nome(b.id)));
const campioni = () => { const c = classifica(); return c.filter(x => x.n === c[0]?.n); };
const conMedaglie = n => `<span class="medaglie">${MEDAGLIA}<b>${n}</b></span>`;

/* ---------- giocatori ---------- */
function disegnaGioca() {
  const io = mioPosto(), f = S.stato.fase;
  metti($('gChi'), io ? esc(nome(io)) + (S.stato.fase !== 'attesa' ? ' ' + conMedaglie(mieMedaglie(io)) : '') : '');
  $('gNome').textContent = io ? 'CACTUS AWARDS' : 'Cactus Cafe';
  metti($('gFilo'), filo());
  metti($('gPremio'), io ? premioHtml() : '');
  let h;
  if (f === 'fine') {
    const c = campioni(), tue = io ? mieMedaglie(io) : 0;
    h = scena(c.length ? `Il CACTUS AWARDS va a ${c.map(x => esc(nome(x.id))).join(' e ')}!` : 'Buon Natale!',
      c.length ? `${c.length > 1 ? 'Pari merito, con ' : 'Con '}${medaglie(c[0].n)}.${io ? ` Tu ne hai vinte ${tue}.` : ''} Buon Natale!` : 'Tutti i premi sono stati votati. Buon Natale!');
  }
  else if (!io) h = '<h1 class="centro">CACTUS<br>AWARDS</h1>' + chiSei('Ciao! Chi sei?');
  else if (f === 'voto') h = votoHtml(io) + (S.mioVoto === null ? `<div class="fondo">${bottoneVoto(io)}</div>` : '');
  else h = scena(`Ci sei, ${esc(nome(io))}!`, 'Tieni il telefono a portata di mano: il primo premio comparirà qui.', '<p><button class="piano" data-fa="alzati">Non sei tu? Cambia nome</button></p>');
  if (!io && f !== 'fine') h += '<p class="centro" style="margin-top:auto"><button class="piano" data-fa="entra">Accesso organizzatore</button></p>';
  metti($('gCorpo'), h);
}

/* ---------- regia ---------- */
function conta(premioId) {
  const c = new Map();
  for (const v of S.voti[premioId] ?? []) c.set(v.per, (c.get(v.per) ?? 0) + 1);
  return [...c].map(([id, n]) => ({ id, n })).sort((a, b) => b.n - a.n || nome(a.id).localeCompare(nome(b.id)));
}
function mancano() {
  const gia = new Set((S.voti[S.stato.premioId] ?? []).map(v => v.id));
  return S.posti.filter(p => !gia.has(p.id) && S.persone.some(x => x.id === p.id));
}
const voti = n => n === 1 ? '1 voto' : n + ' voti';

function disegnaRisultati(s) {
  const r = conta(s.premioId), tot = (S.voti[s.premioId] ?? []).length, m = mancano();
  metti($('rRisultati'), '<section class="foglio"><h2>Risultati in diretta</h2><p class="sotto" id="risQ"></p><div class="ris" id="ris"></div></section>');
  $('risQ').textContent = !tot ? 'Nessun voto, per ora.' : voti(tot) + '. ' + (m.length ? (m.length === 1 ? 'Manca ' : 'Mancano ') + m.map(p => nome(p.id)).join(', ') + '.' : 'Hanno votato tutti.');
  const box = $('ris'), righe = new Map([...box.children].map(e => [e.dataset.id, e]));
  r.forEach((x, i) => {
    let e = righe.get(x.id);
    righe.delete(x.id);
    if (!e) {
      e = document.createElement('div'); e.dataset.id = x.id;
      e.innerHTML = '<span></span><span></span><i><b style="width:0"></b></i>';
      box.append(e); e.offsetWidth; // così la barra cresce da zero
    }
    e.children[0].textContent = nome(x.id); e.children[1].textContent = voti(x.n);
    e.querySelector('b').style.width = 100 * x.n / tot + '%';
    e.style.order = i; e.className = x.n === r[0].n ? 'primo' : '';
  });
  righe.forEach(e => e.remove());
}
function medagliereHtml(titolo) {
  const c = classifica();
  return `<section class="foglio"><h2>${titolo}</h2>${c.length ? `<div class="classifica">${c.map(x =>
    `<div class="${x.n === c[0].n ? 'primo' : ''}"><span>${esc(nome(x.id))}</span>${conMedaglie(x.n)}</div>`).join('')}</div>`
    : '<p class="sotto">Ancora nessuna medaglia: la prima arriva quando chiudi questo premio.</p>'}</section>`;
}
function campioneHtml() {
  const c = campioni();
  return c.length ? `<section class="campione"><span>Il CACTUS AWARDS va a</span><h1>${c.map(x => esc(nome(x.id))).join(' e ')}</h1>
    <p>${c.length > 1 ? 'Pari merito, con ' : 'Con '}${medaglie(c[0].n)} su ${S.stato.tot} premi</p></section>` : '';
}
const vincitoriHtml = () => campioneHtml() + medagliereHtml('Medagliere') + `<section class="foglio"><h2>Premio per premio</h2>${S.premi.map(p => {
  const r = conta(p.id), v = r.filter(x => x.n === r[0].n);
  return `<div class="vince"><span>${esc(p.titolo)}</span><strong>${v.length ? v.map(x => esc(nome(x.id))).join(', ') : 'Nessun voto'}</strong>
    ${v.length ? `<span class="sotto">${v.length > 1 ? 'Parità, ' : ''}${voti(v[0].n)} su ${S.voti[p.id].length}</span>` : ''}</div>`;
}).join('')}</section>`;

function disegnaRegia() {
  const s = S.stato, f = s.fase, io = mioPosto(), fermo = f === 'attesa';
  metti($('rFilo'), filo());
  metti($('rPremio'), premioHtml());
  metti($('rVoto'), f === 'fine' ? '' : !io ? (S.persone.length ? chiSei('Tu chi sei?') : '')
    : f === 'voto' ? votoHtml(io) + (S.mioVoto === null ? bottoneVoto(io) : '')
    : `<p>Tu giochi come <strong>${esc(nome(io))}</strong>. <button class="piano" data-fa="alzati">Cambia</button></p>`);
  if (f === 'voto') disegnaRisultati(s);
  else metti($('rRisultati'), f === 'fine' ? vincitoriHtml() : '');
  metti($('rMedagliere'), f === 'voto' ? medagliereHtml('Medagliere') : '');

  $('rPremi').hidden = !fermo; $('rLink').hidden = f === 'fine'; $('rInvitati').hidden = f === 'fine';
  if (fermo) metti($('rListaPremi'), S.premi.map((p, i) => `<div class="riga"><div><strong>${i + 1}. ${esc(p.titolo)}</strong><p>${esc(p.descrizione)}</p></div>
    <button data-fa="su" data-id="${esc(p.id)}" aria-label="Sposta prima" ${i ? '' : 'disabled'}>↑</button>
    <button data-fa="modifica" data-id="${esc(p.id)}">Modifica</button>
    <button class="via" data-fa="togliPremio" data-id="${esc(p.id)}">Togli</button></div>`).join('') || '<p class="sotto">Ancora nessun premio: aggiungi il primo, oppure incolla l’elenco.</p>');
  const presi = new Set(S.posti.map(p => p.id)), dentro = S.persone.filter(p => presi.has(p.id)).length;
  $('rQuanti').textContent = S.persone.length ? `Sono entrati in ${dentro} su ${S.persone.length}.` : 'Scrivi i nomi di chi c’è, te compreso: sono anche i nomi da votare.';
  metti($('rListaPersone'), S.persone.map(p => `<div class="riga"><div><strong>${esc(p.nome)}</strong>${presi.has(p.id) ? '<p>entrato</p>' : ''}</div>
    ${presi.has(p.id) ? `<button data-fa="libera" data-id="${esc(p.id)}">Libera nome</button>` : ''}
    ${fermo ? `<button class="via" data-fa="togliPersona" data-id="${esc(p.id)}">Togli</button>` : ''}</div>`).join(''));

  $('rAzzera').hidden = f === 'fine' || (fermo && !S.posti.length && !Object.values(S.voti).some(v => v.length));

  const off = S.occupato ? 'disabled' : '';
  metti($('rFondo'), f === 'voto'
    ? `${s.n ? `<button class="vuoto" data-fa="indietro" ${off}>Indietro</button>` : ''}<button class="forte" data-fa="next" ${off}>${s.n + 1 < s.tot ? 'Prossimo premio' : 'Chiudi e vedi i vincitori'}</button>`
    : f === 'fine' ? `<button class="vuoto" style="flex:1" data-fa="azzera" ${off}>Ricomincia da capo</button>`
    : `<button class="forte" data-fa="via" ${S.premi.length && S.persone.length ? off : 'disabled'}>${!S.premi.length ? 'Prima aggiungi i premi' : !S.persone.length ? 'Prima aggiungi gli invitati' : 'Via!'}</button>`);
}

function disegna() {
  if (S.stato === undefined || !S.persone || !S.posti || (D.regia && !S.premi)) return;
  $('carica').hidden = true;
  $(D.regia ? 'regia' : 'gioca').hidden = false;
  D.regia ? disegnaRegia() : disegnaGioca();
}

/* ---------- azioni ---------- */
const vaiA = n => {
  const p = S.premi[n];
  return D.scrivi('natale_stato/partita', { fase: 'voto', n, tot: S.premi.length, premioId: p.id, titolo: p.titolo, descrizione: p.descrizione, medaglie: medagliere(n) });
};
const prossimoOrdine = l => l.length ? Math.max(...l.map(x => x.ordine ?? 0)) + 1 : 0;
const AZIONI = {
  async siediti(id) {
    if (await chiedi(`Sei ${nome(id)}?`, 'Sì, sono io')) fai(() => D.scrivi('natale_posti/' + id, { uid: D.uid }));
  },
  alzati() { const io = mioPosto(); if (io) fai(() => D.togli('natale_posti/' + io)); },
  scegli(id) { S.scelta = id; disegna(); },
  vota() {
    const io = mioPosto(), per = S.scelta, premio = S.stato.premioId;
    if (io && per) fai(() => D.scrivi(`natale_premi/${premio}/voti/${io}`, { per }));
  },
  async entra() {
    try { await D.entra(); }
    catch (e) { if (!/popup-closed|cancelled-popup/.test(e.code)) avvisa('Accesso non riuscito. Apri la pagina in Chrome o Safari e riprova.'); }
  },
  esci: () => D.esci(),
  async link() {
    try {
      if (navigator.share) await navigator.share({ title: 'CACTUS AWARDS', url: LINK });
      else { await navigator.clipboard.writeText(LINK); avvisa('Link copiato.'); }
    } catch (e) { if (e.name !== 'AbortError') avvisa(LINK); }
  },
  async via() {
    const n = S.posti.length;
    if (await chiedi(`Si parte con ${S.premi.length === 1 ? '1 premio' : S.premi.length + ' premi'}?`, 'Via!', `<p>${n === 1 ? 'È entrata 1 persona' : `Sono entrate ${n} persone`} su ${S.persone.length}. Chi arriva dopo può entrare comunque.</p>`)) {
      await fai(() => vaiA(0));
      scrollTo({ top: 0, behavior: 'smooth' });
    }
  },
  async next() {
    const s = S.stato, m = mancano(), ultimo = s.n + 1 >= s.tot;
    if (m.length && !await chiedi(m.length === 1 ? 'Manca ancora un voto' : `Mancano ancora ${m.length} voti`, ultimo ? 'Chiudi comunque' : 'Vai avanti', `<p>Non hanno votato: ${m.map(p => esc(nome(p.id))).join(', ')}.</p>`)) return;
    await fai(() => ultimo ? D.scrivi('natale_stato/partita', { fase: 'fine', n: s.n, tot: s.tot, medaglie: medagliere(s.tot) }) : vaiA(s.n + 1));
    scrollTo({ top: 0, behavior: 'smooth' });
  },
  indietro() { fai(() => vaiA(S.stato.n - 1)); },
  async azzera() {
    if (!await chiedi('Azzerare tutto?', 'Azzera', '<p>Si cancellano tutti i voti e le medaglie, e ognuno deve riscegliere il suo nome, te compreso. Non si può tornare indietro. Premi e invitati restano.</p>')) return;
    fai(async () => {
      // Prima si ferma il gioco, così nessuno vota mentre si cancella.
      await D.scrivi('natale_stato/partita', { fase: 'attesa' });
      await Promise.all(S.premi.flatMap(p => (S.voti[p.id] ?? []).map(v => D.togli(`natale_premi/${p.id}/voti/${v.id}`))));
      await Promise.all(S.posti.map(p => D.togli('natale_posti/' + p.id)));
      avvisa('Tutto azzerato.');
    });
  },
  su(id) {
    const i = S.premi.findIndex(p => p.id === id), l = [...S.premi];
    [l[i - 1], l[i]] = [l[i], l[i - 1]];
    fai(() => Promise.all(l.map(({ id, ...p }, ordine) => p.ordine === ordine ? 0 : D.scrivi('natale_premi/' + id, { ...p, ordine }))));
  },
  async modifica(id) {
    const { id: _, ...p } = S.premi.find(p => p.id === id);
    if (!await chiedi('Modifica premio', 'Salva', `<label>Titolo<input id="mT" maxlength="120" required value="${esc(p.titolo)}"></label><label>Descrizione<textarea id="mD" rows="4" maxlength="600">${esc(p.descrizione)}</textarea></label>`)) return;
    const titolo = $('mT').value.trim(), descrizione = $('mD').value.trim();
    if (titolo) fai(() => D.scrivi('natale_premi/' + id, { ...p, titolo, descrizione }));
  },
  async togliPremio(id) {
    if (await chiedi(`Togliere “${S.premi.find(p => p.id === id).titolo}”?`, 'Togli')) fai(() => D.togli('natale_premi/' + id));
  },
  async togliPersona(id) {
    if (await chiedi(`Togliere ${nome(id)}?`, 'Togli')) fai(async () => {
      if (S.posti.some(p => p.id === id)) await D.togli('natale_posti/' + id);
      await D.togli('natale_persone/' + id);
    });
  },
  async libera(id) {
    if (await chiedi(`Liberare il nome ${nome(id)}?`, 'Libera', '<p>Serve se qualcuno ha scelto il nome sbagliato o ha cambiato telefono: il nome torna disponibile.</p>')) fai(() => D.togli('natale_posti/' + id));
  },
};
document.addEventListener('click', e => {
  const b = e.target.closest('[data-fa]');
  if (b && !b.disabled) AZIONI[b.dataset.fa](b.dataset.id);
});

const modulo = (id, f) => $(id).addEventListener('submit', e => { e.preventDefault(); fai(async () => { await f(); e.target.reset(); }); });
async function aggiungiPremi(lista) {
  const da = prossimoOrdine(S.premi);
  await Promise.all(lista.filter(p => p.titolo).map((p, i) => D.scrivi('natale_premi/' + nuovoId(), { ...p, ordine: da + i })));
}
// "3. Titolo: descrizione" oppure "Titolo - descrizione" oppure solo il titolo
function leggiRiga(r) {
  r = r.trim().replace(/^(\d+[.)]|[-•*])\s*/, '');
  const [, t, d] = r.match(/^(.+?)(?:\s*:\s*|\s+[-–—]\s+|\t)(.*)$/) ?? [0, r, ''];
  return { titolo: t.slice(0, 120), descrizione: d.slice(0, 600) };
}
modulo('fPremio', () => aggiungiPremi([{ titolo: $('pTitolo').value.trim(), descrizione: $('pDescr').value.trim() }]));
modulo('fElenco', () => aggiungiPremi($('pElenco').value.split('\n').map(leggiRiga)));
async function aggiungiPersone(testo) {
  const da = prossimoOrdine(S.persone), gia = new Set(S.persone.map(p => p.nome.toLowerCase()));
  const nomi = testo.split(/[,;\n]/).map(n => n.trim().slice(0, 40)).filter(n => n && !gia.has(n.toLowerCase()) && gia.add(n.toLowerCase()));
  await Promise.all(nomi.map((nome, i) => D.scrivi('natale_persone/' + nuovoId(), { nome, ordine: da + i })));
}
modulo('fPersona', () => aggiungiPersone($('nNomi').value));

// Primo ingresso della regia: se il gioco è vuoto, carica l'elenco preparato in natale_regia/elenco
// (lo legge solo la regia). premi = "Titolo: descrizione" separati da ||, persone = nomi separati da virgola.
let elencoVisto = false;
function caricaElenco() {
  if (elencoVisto || !S.premi || !S.persone) return;
  elencoVisto = true;
  if (S.premi.length || S.persone.length) return;
  const smetti = D.guarda('natale_regia/elenco', e => {
    queueMicrotask(() => smetti());
    if (e) fai(async () => { await aggiungiPersone(e.persone); await aggiungiPremi(e.premi.split('||').map(leggiRiga)); });
  }, console.error);
}

/* ---------- avvio ---------- */
// Il proprio voto si segue premio per premio: cambia quando cambiano il premio o il nome.
let chiaveVoto, smettiVoto;
function seguiMioVoto() {
  const io = S.persone && S.posti && mioPosto(), s = S.stato;
  const k = io && s?.fase === 'voto' ? `natale_premi/${s.premioId}/voti/${io}` : null;
  if (k === chiaveVoto) return;
  smettiVoto?.(); smettiVoto = null; chiaveVoto = k; S.mioVoto = undefined; S.scelta = null;
  if (k) smettiVoto = D.guarda(k, v => { S.mioVoto = v; disegna(); }, e => { console.error(e); chiaveVoto = undefined; setTimeout(aggiorna, 1500); });
}
const aggiorna = () => { if (D.regia) caricaElenco(); seguiMioVoto(); disegna(); };
const ascolti = {};
function seguiVoti() {
  for (const { id } of S.premi) ascolti[id] ??= D.guarda(`natale_premi/${id}/voti`, v => { S.voti[id] = v; disegna(); });
}
// Schermo acceso durante il gioco, dove il telefono lo permette.
const sveglio = () => document.visibilityState === 'visible' && navigator.wakeLock?.request('screen').catch(() => {});

async function avvia() {
  try { D = PROVA ? await apriProva(Q.has('regia')) : await apriVero(); }
  catch (e) {
    console.error(e);
    $('carTesto').innerHTML = (e.code === 'auth/admin-restricted-operation' ? 'L’ingresso dei giocatori non è ancora attivo.' : 'Non riesco a collegarmi. Controlla internet.') + '<br><br><button class="forte" onclick="location.reload()">Riprova</button>';
    return;
  }
  const errore = e => { console.error(e); $('carTesto').textContent = 'Non riesco a leggere i dati del gioco. Aggiorna la pagina.'; };
  D.guarda('natale_stato/partita', s => { S.stato = s ?? { fase: 'attesa' }; aggiorna(); }, errore);
  D.guarda('natale_persone', l => { S.persone = l.sort(perOrdine); aggiorna(); }, errore);
  D.guarda('natale_posti', l => { S.posti = l; aggiorna(); }, errore);
  if (D.regia) D.guarda('natale_premi', l => { S.premi = l.sort(perOrdine); seguiVoti(); aggiorna(); }, errore);
  if (D.rifiutato) avvisa('Questo account non è quello dell’organizzatore.');
  sveglio(); document.addEventListener('visibilitychange', sveglio);
}
avvia();
