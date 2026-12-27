'use strict';
{
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
/* Link voor duels als de app binnen claude.ai draait; op eigen hosting geldt het eigen adres. */
const CLAUDE_LINK = 'https://claude.ai/artifact/7AX28GbDemYtQNNh5g3ECi';
const inClaude = !!window.claude;
const SLEUTEL = 'opdruk1';
const MODI = [[0, 'Vrij'], [30, '30 s'], [60, '60 s'], [120, '2 min']], GELUID = [['piep', 'Piep'], ['stem', 'Stem telt'], ['uit', 'Uit']];
const modusTekst = m => m ? `in ${m === 120 ? '2 minuten' : m + ' seconden'}` : 'zonder tijdslimiet';

/* ---------- opslag ---------- */
let D = { doel: 30, naam: '', geluid: 'piep', modus: 0, sets: [], duels: [] };
try { D = { ...D, ...JSON.parse(localStorage.getItem(SLEUTEL) || '{}') }; } catch {}
const bewaar = () => { try { localStorage.setItem(SLEUTEL, JSON.stringify(D)); } catch {} };
const dag = t => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); };
const dagTerug = n => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate() - n).getTime(); };
const totaal = d => D.sets.reduce((s, x) => s + (dag(x.t) === d ? x.n : 0), 0);
const record = m => D.sets.reduce((s, x) => x.m === m ? Math.max(s, x.n) : s, 0);

/* ---------- schermen, paneel, keuzebalk ---------- */
const TABS = ['vandaag', 'voortgang', 'duels', 'jij'];
let tab = 'vandaag';
function naar(t) {
  if (t === tab) { $('s-' + t).scrollTo({ top: 0, behavior: 'smooth' }); return; }
  const van = TABS.indexOf(tab), i = TABS.indexOf(t); tab = t;
  for (const x of TABS) $('s-' + x).hidden = x !== t;
  $('s-' + t).style.setProperty('--van', i > van ? '28px' : '-28px'); $('s-' + t).scrollTop = 0;
  zetBalk(); toon();
}
function zetBalk() { $('balk').style.setProperty('--i', TABS.indexOf(tab)); for (const b of $('balk').querySelectorAll('button')) b.dataset.tab === tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'); }
$('balk').onclick = e => { const b = e.target.closest('button'); if (b) naar(b.dataset.tab); };
/* Knoppen blijven staan, zodat het witte vlak ertussen kan schuiven. */
function keuze(el, opties, waarde, kies) {
  if (!el.firstChild) { el.innerHTML = opties.map(([w, t]) => `<button data-w="${w}">${t}</button>`).join(''); el.onclick = e => { const b = e.target.closest('button'); if (b) kies(opties[[...el.children].indexOf(b)][0]); }; }
  const i = opties.findIndex(x => x[0] === waarde); el.style.setProperty('--i', i);
  [...el.children].forEach((b, k) => b.setAttribute('aria-pressed', k === i));
}
const vel = $('vel');
function open(html, acties = {}) {
  $('velIn').innerHTML = html; vel.classList.remove('weg'); vel.style.transform = '';
  const h = $('velIn').querySelector('h2'); if (h) { h.tabIndex = -1; h.id = 'velKop'; vel.setAttribute('aria-labelledby', 'velKop'); }
  for (const [id, f] of Object.entries(acties)) $(id).onclick = f;
  if (!vel.open) vel.showModal(); h?.focus({ preventScroll: true }); vel.scrollTop = 0;
}
let velKlok;
function dicht(meteen) {
  if (!vel.open) return; clearTimeout(velKlok);
  if (meteen || matchMedia('(prefers-reduced-motion: reduce)').matches) { vel.classList.remove('weg'); return vel.close(); }
  vel.classList.add('weg'); velKlok = setTimeout(() => { vel.classList.remove('weg'); vel.style.transform = ''; vel.close(); }, 230);
}
vel.addEventListener('cancel', e => { e.preventDefault(); dicht(); });
vel.addEventListener('click', e => { if (e.target === vel && e.clientY < vel.getBoundingClientRect().top) dicht(); });
{ const g = vel.querySelector('.greep'); let y0 = null;
  g.onpointerdown = e => { y0 = e.clientY; g.setPointerCapture(e.pointerId); };
  g.onpointermove = e => { if (y0 !== null) vel.style.transform = `translateY(${Math.max(0, e.clientY - y0)}px)`; };
  g.onpointerup = g.onpointercancel = e => { if (y0 === null) return; const d = e.clientY - y0; y0 = null; if (d > 70) dicht(true); vel.style.transform = ''; }; }
const kaal = matchMedia('(prefers-reduced-motion: reduce)').matches;
/* Laat een getal naar zijn nieuwe waarde lopen. */
function tel(el, naarN) {
  const van = +el.textContent || 0, t0 = performance.now(); el.doel = naarN;
  if (kaal || van === naarN || document.hidden) { el.textContent = naarN; return; }
  const stap = nu => { if (el.doel !== naarN) return; const f = Math.min(1, (nu - t0) / 650); el.textContent = Math.round(van + (naarN - van) * (1 - (1 - f) ** 3)); if (f < 1) requestAnimationFrame(stap); };
  requestAnimationFrame(stap);
}

/* ---------- sporter: 10 beelden naast elkaar, van gestrekt (0) naar beneden (9) ---------- */
const rustig = matchMedia('(prefers-reduced-motion: reduce)').matches;
const zetBeeld = (el, i) => { if (el.i !== i) { el.i = i; el.style.backgroundPositionX = i / 9 * 100 + '%'; } };
/* Een hele push-up als reeks beelden; rust = hoe lang hij boven wacht. */
const beeldOp = f => Math.round((f < .5 ? f * 2 : 2 - f * 2) * 9);
function beweeg(t) {
  if (!document.hidden) {
    if (tab === 'vandaag' && $('live').hidden && $('uitslag').hidden) { const c = (t / 1900) % 1; zetBeeld($('atleet'), beeldOp(Math.max(0, (c - .22) / .78))); }
    const nu = performance.now();
    for (const el of [$('tikAtleet'), $('uAtleet')]) if (el.van) { const f = (nu - el.van) / 520; if (f >= 1) { el.van = el.keer-- > 1 ? nu : 0; zetBeeld(el, 0); } else zetBeeld(el, beeldOp(f)); }
  }
  requestAnimationFrame(beweeg);
}
const druk = (el, keer = 1) => { if (!rustig) { el.van = performance.now(); el.keer = keer; } };
if (rustig) zetBeeld($('atleet'), 3); else requestAnimationFrame(beweeg);
function snippers() {
  if (rustig) return;
  $('snippers').innerHTML = Array.from({ length: 44 }, (_, i) => `<i style="left:${Math.random() * 100}%;background:${['#fff', '#071827', '#1d4a68', '#071827'][i % 4]};animation-delay:${(Math.random() * .7).toFixed(2)}s;animation-duration:${(1.8 + Math.random() * 1.4).toFixed(2)}s;--d:${Math.round(Math.random() * 720 - 360)}deg;--x:${Math.round(Math.random() * 120 - 60)}px"></i>`).join('');
  setTimeout(() => $('snippers').textContent = '', 4500);
}

/* ---------- duels ---------- */
let duel = null;                                 // {m, n, van}
function naamCode(s) {
  s = s.trim();
  return /^[A-Za-z0-9]+$/.test(s) ? 'n-' + s : 'h-' + [...new TextEncoder().encode(s)].map(b => b.toString(16).padStart(2, '0')).join('');
}
function leesDuel() {
  const m = /^#duel-(\d{1,3})-(\d{1,4})-([nh])-([A-Za-z0-9]{0,160})$/.exec(location.hash);
  if (!m || !MODI.some(x => x[0] === +m[1])) return null;
  let van = m[4];
  if (m[3] === 'h') { try { van = new TextDecoder().decode(new Uint8Array((van.match(/../g) || []).map(x => parseInt(x, 16)))); } catch { van = ''; } }
  return { m: +m[1], n: +m[2], van: van.slice(0, 20) || 'Een vriend' };
}
function duelLink(m, n) {
  const basis = inClaude && CLAUDE_LINK ? CLAUDE_LINK : location.href.split('#')[0];
  return `${basis}#duel-${m}-${n}-${naamCode(D.naam || 'Een vriend')}`;
}
function pakDuel() { const d = leesDuel(); if (d) { duel = d; D.modus = d.m; naar('vandaag'); toon(); } }
addEventListener('hashchange', pakDuel);
function sluitDuel() { duel = null; try { history.replaceState(null, '', location.pathname + location.search); } catch { } toon(); }
$('duelWeg').onclick = sluitDuel;

/* ---------- beginscherm ---------- */
const wanneer = t => { const d = dag(t), u = new Date(t).toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' });
  return (d === dagTerug(0) ? 'Vandaag' : d === dagTerug(1) ? 'Gisteren' : new Date(t).toLocaleDateString('nl-NL', { weekday: 'short', day: 'numeric', month: 'short' })) + ' ' + u; };
let alles = false;
function toon() {
  const n = totaal(dagTerug(0)), hoog = record(D.modus);
  tel($('nu'), n); document.querySelector('h1').dataset.l = Math.min(4, String(n).length); $('doelTekst').textContent = D.doel; $('van').textContent = n;
  $('nog').textContent = n >= D.doel ? 'Doel gehaald' : n ? `Nog ${D.doel - n}` : 'Vandaag';
  $('vol').style.width = Math.min(100, n / D.doel * 100) + '%';
  $('meter').setAttribute('aria-label', `${n} van ${D.doel} push-ups vandaag`);
  $('duelKaart').hidden = !duel; $('modi').hidden = !!duel;
  if (duel) { $('duelTitel').textContent = `${duel.van} deed er ${duel.n}`; $('duelUitleg').textContent = `Doe er meer, ${modusTekst(duel.m)}`; }
  keuze($('modi'), MODI, D.modus, m => { D.modus = m; bewaar(); toon(); });
  keuze($('geluid'), GELUID, D.geluid, g => { D.geluid = g; bewaar(); wekGeluid(); geluidRep(1); toon(); });
  const dagen = [6, 5, 4, 3, 2, 1, 0].map(i => ({ d: dagTerug(i), n: totaal(dagTerug(i)), nu: !i })), top = Math.max(D.doel, ...dagen.map(x => x.n));
  $('stippen').innerHTML = dagen.map(x => `<i class="${x.n >= D.doel ? 'vol' : x.n ? 'deels' : ''}"></i>`).join('');
  const gehaald = dagen.filter(x => x.n >= D.doel).length;
  $('stippen').setAttribute('aria-label', `Doel gehaald op ${gehaald} van de laatste 7 dagen`);
  if (tab === 'voortgang') {
    $('weekTotaal').textContent = dagen.reduce((s, x) => s + x.n, 0); $('weekTekst').textContent = 'in 7 dagen';
    $('week').innerHTML = `<hr style="--h:${Math.round(D.doel / top * 124)}px">` + dagen.map((x, k) => `<div class="${x.nu ? 'nu' : ''}"><b>${x.n || ''}</b><i class="${x.n ? x.n >= D.doel ? 'gehaald' : '' : 'leeg'}" style="--k:${k};height:${Math.round(x.n / top * 124)}px"></i><span>${new Date(x.d).toLocaleDateString('nl-NL', { weekday: 'short' })}</span></div>`).join('');
    let reeks = 0; for (let i = totaal(dagTerug(0)) ? 0 : 1; totaal(dagTerug(i)); i++) reeks++;
    $('cijfers').innerHTML = [[reeks, reeks === 1 ? 'dag op rij' : 'dagen op rij'], [D.sets.reduce((s, x) => s + x.n, 0), 'in totaal']].map(([a, b]) => `<div><b>${a}</b><span>${b}</span></div>`).join('');
    $('records').innerHTML = MODI.map(([m]) => `<div class="regel"><span>${m ? (m === 120 ? '2 minuten' : m + ' seconden') : 'Vrij'}</span><b>${record(m) || '–'}</b></div>`).join('');
    const s = [...D.sets].reverse();
    $('sets').innerHTML = s.length ? '<div class="lijst">' + (alles ? s : s.slice(0, 5)).map(x => `<div class="rij"><b>${+x.n}</b><span>${wanneer(x.t)}<small>${x.m ? modusTekst(x.m) : 'vrij'}${x.tik ? ', zonder camera' : ''}</small></span><button data-wis="${esc(x.id)}" aria-label="Wis set van ${+x.n}"><svg viewBox="0 0 24 24"><path d="M5 7h14M10 7V4.500h4V7M7 7l.8 12.500h8.400L17 7"/></svg></button></div>`).join('') + '</div>' + (s.length > 5 ? `<button class="meer" id="meer">${alles ? 'Toon minder' : `Toon alle ${s.length}`}</button>` : '')
      : '<div class="leegte"><b>Nog geen sets</b>Je eerste set komt hier te staan.</div>';
  }
  if (tab === 'duels') {
    $('tussen').hidden = !D.duels.length;
    $('wGewonnen').textContent = D.duels.filter(d => d.mijn > d.hun).length; $('wVerloren').textContent = D.duels.filter(d => d.mijn < d.hun).length;
    $('duels').innerHTML = D.duels.length ? '<div class="lijst">' + [...D.duels].reverse().slice(0, 20).map(d => `<div class="rij"><b>${+d.mijn}</b><span>${d.mijn > d.hun ? 'Gewonnen van' : d.mijn < d.hun ? 'Verloren van' : 'Gelijk met'} ${esc(d.van)}<small>${esc(d.van)} deed er ${+d.hun}, ${modusTekst(d.m)}</small></span></div>`).join('') + '</div>'
      : '<div class="leegte"><b>Nog geen duels</b>Doe een set en stuur je score als link. Je vriend opent hem, doet ook een set en stuurt een score terug.</div>';
  }
}
let toastKlok;
$('sets').onclick = e => {
  if (e.target.id === 'meer') { alles = !alles; return toon(); }
  const id = e.target.closest('[data-wis]')?.dataset.wis; if (!id) return;
  const i = D.sets.findIndex(x => x.id === id), weg = D.sets.splice(i, 1)[0]; bewaar(); toon();
  const T = $('toast'); T.firstElementChild.textContent = `Set van ${weg.n} gewist`; T.hidden = false;
  T.lastElementChild.onclick = () => { D.sets.push(weg); D.sets.sort((a, b) => a.t - b.t); bewaar(); toon(); T.hidden = true; };
  clearTimeout(toastKlok); toastKlok = setTimeout(() => T.hidden = true, 6000);
};
$('naam').value = D.naam; $('doel').value = D.doel;
$('naam').oninput = e => { D.naam = e.target.value; bewaar(); };
$('doel').oninput = e => { const v = Math.round(+e.target.value); if (v > 0 && v <= 2000) { D.doel = v; bewaar(); toon(); } };
$('doel').onblur = e => { e.target.value = D.doel; };
const stapDoel = d => { D.doel = Math.max(5, Math.min(2000, (d > 0 ? Math.floor(D.doel / 5) : Math.ceil(D.doel / 5)) * 5 + d)); $('doel').value = D.doel; bewaar(); toon(); };
$('min').onclick = () => stapDoel(-5); $('plus').onclick = () => stapDoel(5);
$('naam').onkeydown = $('doel').onkeydown = e => { if (e.key === 'Enter') e.target.blur(); };

/* ---------- panelen ---------- */
const TELEFOON = '<svg viewBox="0 0 42 74"><path fill="#071827" d="M9 1h24a8 8 0 0 1 8 8v56a8 8 0 0 1-8 8H9a8 8 0 0 1-8-8V9a8 8 0 0 1 8-8z"/><path fill="#d4ff00" d="M10 6h22a4 4 0 0 1 4 4v54a4 4 0 0 1-4 4H10a4 4 0 0 1-4-4V10a4 4 0 0 1 4-4z"/></svg>';
function uitleg(start) {
  open(`<h2>Zet je telefoon neer</h2><div class="opstel"><div class="atleet"></div>${TELEFOON}</div>
    <ol class="stappen"><li>Zet hem rechtop op de grond, met het scherm naar je toe.</li><li>Ga 1 tot 2 meter ervoor in push-uphouding.</li><li>Zorg dat je gezicht, schouders en handen in beeld zijn.</li></ol>
    <button class="groot" id="velStart">${start ? 'Start' : 'Begrepen'}</button><p class="klein">Er wordt geen video opgeslagen of verstuurd.</p>`,
    { velStart: () => { D.uitleg = 1; bewaar(); dicht(start); if (start) begin(false); } });
}
const fout = tekst => open(`<h2>De camera start niet</h2><p>${tekst}</p><button class="groot" id="velWeer">Probeer opnieuw</button><button class="stil" id="velTik">Zonder camera</button>`,
  { velWeer: () => { dicht(true); begin(false); }, velTik: () => { dicht(true); begin(true); } });
$('hulp').onclick = $('hulp2').onclick = () => uitleg(false);
$('nieuwDuel').onclick = () => {
  let m = D.modus || 30;
  open(`<h2>Daag iemand uit</h2><p>Doe eerst zelf een set. Daarna stuur je je score als link.</p><div class="keuze" id="velModi" role="group" aria-label="Hoe lang"></div><button class="groot" id="velGa">Start je set</button><button class="stil" id="velTik">Zonder camera</button>`,
    { velGa: () => ga(false), velTik: () => ga(true) });
  const zet = () => keuze($('velModi'), MODI.slice(1), m, x => { m = x; zet(); }); zet();
  const ga = tik => { dicht(true); if (duel) sluitDuel(); D.modus = m; bewaar(); naar('vandaag'); begin(tik); };
};

/* ---------- geluid ---------- */
let ac;
function wekGeluid() {
  try { ac ??= new (window.AudioContext || window.webkitAudioContext)(); ac.resume(); } catch {}
  try { if (D.geluid === 'stem') speechSynthesis.speak(new SpeechSynthesisUtterance(' ')); } catch {}
}
function piep(f, duur = .12, sterk = .35) {
  if (!ac || D.geluid === 'uit') return;
  const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime;
  o.frequency.value = f; g.gain.setValueAtTime(sterk, t); g.gain.exponentialRampToValueAtTime(.001, t + duur);
  o.connect(g).connect(ac.destination); o.start(t); o.stop(t + duur);
}
function geluidRep(n) {
  if (D.geluid === 'stem' && window.speechSynthesis) { try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(String(n)); u.lang = 'nl-NL'; u.rate = 1.3; speechSynthesis.speak(u); return; } catch {} }
  piep(n % 10 ? 880 : 1320, n % 10 ? .12 : .3);
}

/* ---------- model laden, met echte voortgang ---------- */
let model;
const DELEN = [['lib/vision_wasm_internal.wasm', 14665716], ['lib/pose_landmarker_lite.task', 5777746]];
async function laadModel(meld) {
  if (model) return model;
  const got = [0, 0], alle = DELEN[0][1] + DELEN[1][1];
  const haal = async ([url], i) => {
    const r = await fetch(url); if (!r.ok) throw new Error('laden');
    if (!r.body) { const b = await r.arrayBuffer(); return [new Uint8Array(b)]; }
    const rd = r.body.getReader(), st = [];
    for (;;) { const { done, value } = await rd.read(); if (done) return st; st.push(value); got[i] += value.length; meld(Math.min(99, Math.round((got[0] + got[1]) / alle * 100))); }
  };
  const [{ PoseLandmarker }, wasm, taak] = await Promise.all([import('./lib/vision.mjs'), haal(DELEN[0], 0), haal(DELEN[1], 1)]);
  let pad = DELEN[0][0];
  try { const u = URL.createObjectURL(new Blob(wasm, { type: 'application/wasm' })); if ((await fetch(u)).ok) pad = u; } catch {}
  model = await PoseLandmarker.createFromOptions({ wasmLoaderPath: 'lib/vision_wasm_internal.js', wasmBinaryPath: pad },
    { baseOptions: { modelAssetBuffer: new Uint8Array(await new Blob(taak).arrayBuffer()), delegate: 'CPU' }, runningMode: 'VIDEO', numPoses: 1 });
  return model;
}

/* ---------- een set ---------- */
let S = null;                                    // lopende set
const hint = t => { if ($('hint').textContent !== t) $('hint').textContent = t; };
const mmss = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
async function begin(tik) {
  wekGeluid();
  const s = S = { tik, m: duel ? duel.m : D.modus, duel, n: 0, fase: 'laden', teller: new Opdruk.Teller(), t0: 0, stroom: null, slot: null };
  $('live').hidden = false; $('live').classList.toggle('tik', tik);
  $('teller').textContent = ''; $('klok').textContent = s.m ? mmss(s.m) : ''; $('stop').textContent = 'Stop';
  $('tegen').textContent = s.duel ? `${s.duel.van}: ${s.duel.n}` : '';
  navigator.wakeLock?.request('screen').then(l => { if (S === s) s.slot = l; else l.release(); }).catch(() => {});
  if (tik) { s.fase = 'klaar'; $('teller').textContent = '0'; hint('Leg je telefoon onder je gezicht. Tik bij elke push-up met je neus op het scherm.'); return; }
  hint('Camera starten');
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error(), { name: 'NotAllowedError' });
    const st = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } } });
    if (S !== s) return st.getTracks().forEach(t => t.stop());
    s.stroom = st; $('beeld').srcObject = st; await $('beeld').play();
    hint('Teller laden');
    await laadModel(p => { if (S === s) hint(`Teller laden: ${p}%`); });
    if (S !== s) return;
    s.fase = 'zoek'; kijk(s);
  } catch (e) {
    if (S !== s) return;
    ruimOp(); fout(e.name === 'NotFoundError' ? 'Er is geen camera gevonden. Zonder camera tel je door met je neus op het scherm te tikken.'
      : e.name === 'NotAllowedError' ? (inClaude ? 'De camera is hier niet beschikbaar. In de Claude-app werkt hij niet: open deze pagina in Safari of Chrome. Gaf je net toestemming, tik dan nog eens op Start. Zonder camera kan overal.' : 'De camera is geblokkeerd. Sta hem toe in de instellingen van je browser.')
      : e.name === 'NotReadableError' ? 'Een andere app gebruikt de camera. Sluit die en probeer het opnieuw.'
      : 'De teller kon niet laden. Controleer je internet en probeer het opnieuw.');
  }
}
function teltMee(s, t) {
  s.n++; $('teller').textContent = s.n; geluidRep(s.n); if (s.tik) druk($('tikAtleet'));
  const T = $('teller'); T.classList.remove('plop'); void T.offsetWidth; T.classList.add('plop');
  if (s.duel && s.n === s.duel.n + 1) hint(`Je bent voorbij ${s.duel.van}`), s.hintTot = t + 2000;
}
let laatsteTs = 0;
function kijk(s) {
  if (S !== s) return;
  requestAnimationFrame(() => kijk(s));
  const v = $('beeld'), nu = performance.now();
  if (s.fase === 'loopt' && s.m) { const over = Math.ceil(s.m - (nu - s.t0) / 1000); klokTik(s, over); if (over <= 0) return stop(); }
  if (v.readyState < 2 || v.currentTime === s.vt || nu - (s.vorig || 0) < 45) return;
  s.vt = v.currentTime; s.vorig = nu;
  const ts = laatsteTs = Math.max(laatsteTs + 1, Math.round(nu));
  let r; try { r = model.detectForVideo(v, ts); } catch { return; }
  const l = r.landmarks[0], m = Opdruk.meet(l, r.worldLandmarks[0], v.videoWidth / v.videoHeight), u = s.teller.voeg(m, nu);
  tekenLijnen(v, l, u.klaar);
  $('diepte').firstElementChild.style.height = u.hoek ? Math.max(0, Math.min(100, (165 - u.hoek) / (165 - Opdruk.INST.laag) * 100)) + '%' : '0';
  if (s.fase === 'zoek') {
    if (u.klaar) { if (s.m) { s.fase = 'aftel'; s.af = nu; s.cijfer = 4; } else { s.fase = 'loopt'; s.t0 = nu; $('teller').textContent = '0'; hint('Ga'); piep(1320, .3); } }
    else hint(u.reden === 'zoek' ? 'Ik zie je armen nog niet. Schuif je telefoon iets naar achteren.' : 'Ga in push-uphouding, dan begint het');
  } else if (s.fase === 'aftel') {
    if (!u.klaar) { s.fase = 'zoek'; $('teller').textContent = ''; return; }
    const c = 3 - Math.floor((nu - s.af) / 1000);
    if (c <= 0) { s.fase = 'loopt'; s.t0 = nu; $('teller').textContent = '0'; hint('Ga'); piep(1320, .3); }
    else if (c !== s.cijfer) { s.cijfer = c; $('teller').textContent = c; hint('Hou vast'); piep(660); }
    return;
  }
  if (s.fase !== 'loopt') return;
  if (u.rep) { hint(''); teltMee(s, nu); }
  else if (u.ondiep) { hint('Dieper zakken, die telt niet'); piep(220, .25); s.hintTot = nu + 1800; }
  else if (nu > (s.hintTot || 0)) hint(u.reden === 'zoek' ? 'Ik zie je armen niet' : s.n || nu - s.t0 > 2500 ? '' : 'Ga');
}
function klokTik(s, over) { if (over !== s.over && over >= 0) { s.over = over; $('klok').textContent = mmss(over); if (over <= 3 && over) piep(660); } }
function tekenLijnen(v, l, ok) {
  const c = $('lijnen'), w = v.videoWidth, h = v.videoHeight; if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  const x = c.getContext('2d'); x.clearRect(0, 0, w, h); if (!l) return;
  x.lineWidth = w / 70; x.lineCap = x.lineJoin = 'round'; x.strokeStyle = ok ? '#d4ff00' : '#ffffffaa';
  for (const r of [[15, 13, 11, 12, 14, 16]]) { x.beginPath(); r.forEach((i, k) => x[k ? 'lineTo' : 'moveTo'](l[i].x * w, l[i].y * h)); x.stroke(); }
}
/* Neusmodus: elke aanraking is een push-up, de eerste start de klok. */
$('live').addEventListener('pointerdown', e => {
  const s = S; if (!s?.tik || e.target.id === 'stop') return;
  const nu = performance.now(); if (e.timeStamp - (s.raak ?? -1e9) < 300) return; s.raak = e.timeStamp;
  if (s.fase === 'klaar') { s.fase = 'loopt'; s.t0 = nu; hint(''); if (s.m) s.iv = setInterval(() => { const o = Math.ceil(s.m - (performance.now() - s.t0) / 1000); klokTik(s, o); if (o <= 0) stop(); }, 200); }
  teltMee(s, nu);
});
function ruimOp() {
  const s = S; S = null; if (!s) return;
  clearInterval(s.iv); s.stroom?.getTracks().forEach(t => t.stop()); $('beeld').srcObject = null; s.slot?.release?.().catch?.(() => {});
  $('live').hidden = true;
}
function stop() {
  const s = S; if (!s) return; ruimOp();
  if (!s.n) return toon();
  const vorigRecord = record(s.m), nu = Date.now();
  D.sets.push({ id: nu.toString(36), t: nu, n: s.n, m: s.m, ...(s.tik && { tik: 1 }) });
  let kop = s.n > vorigRecord && vorigRecord ? 'Nieuw record' : 'Goed gedaan', tekst = `push-up${s.n === 1 ? '' : 's'} ${modusTekst(s.m)}`;
  if (s.duel) {
    const d = s.duel; D.duels.push({ id: nu.toString(36), t: nu, van: d.van, hun: d.n, mijn: s.n, m: d.m });
    kop = s.n > d.n ? `Je wint van ${d.van}` : s.n < d.n ? `${d.van} wint` : `Gelijk met ${d.van}`; tekst += `, ${d.van} deed er ${d.n}`;
  }
  bewaar(); U = { m: s.m, n: s.n, duel: s.duel }; if (s.duel) sluitDuel(); else toon();
  $('uKop').textContent = kop; $('uAantal').textContent = 0; tel($('uAantal'), s.n); $('uTekst').textContent = tekst;
  $('uDaag').textContent = s.duel ? 'Stuur je score terug' : 'Daag een vriend uit'; $('uDaag').hidden = false; $('deel').hidden = true;
  $('uitslag').hidden = false; $('uitslag').scrollTop = 0; piep(1320, .4); druk($('uAtleet'), 3);
  const feest = s.duel ? s.n > s.duel.n : s.n > vorigRecord; $('uitslag').classList.toggle('feest', feest); if (feest) snippers();
}
let U;
$('uDaag').onclick = async () => {
  const link = duelLink(U.m, U.n), wat = `${U.n} push-up${U.n === 1 ? '' : 's'} ${modusTekst(U.m)}`;
  const tekst = U.duel ? `Jij deed er ${U.duel.n}, ik deed er ${wat}. Nog een keer?` : `Ik deed ${wat}. Doe jij er meer?`;
  if (navigator.share && !inClaude) { try { await navigator.share({ text: tekst, url: link }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  $('deelTekst').value = tekst + '\n' + link; $('deel').hidden = false; $('uDaag').hidden = true; $('kopieer').textContent = 'Kopieer';
};
$('kopieer').onclick = async () => { try { await navigator.clipboard.writeText($('deelTekst').value); $('kopieer').textContent = 'Gekopieerd'; } catch { $('deelTekst').select(); $('kopieer').textContent = 'Kopieer de tekst hierboven zelf'; } };
$('uKlaar').onclick = () => { const u = $('uitslag'), k = () => { u.hidden = true; u.classList.remove('weg'); }; if (kaal) return k(); u.classList.add('weg'); setTimeout(k, 250); };
$('uNog').onclick = () => { $('uitslag').hidden = true; begin(!!D.sets.at(-1)?.tik); };
$('startCamera').onclick = () => D.uitleg ? begin(false) : uitleg(true);
$('startTik').onclick = () => begin(true);
$('stop').onclick = stop;
document.addEventListener('visibilitychange', () => { if (document.hidden) { if (S && S.fase !== 'laden') stop(); } else toon(); });

/* ---------- installeren ---------- */
const alsApp = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
$('installeer').hidden = inClaude || alsApp;
let vraag; addEventListener('beforeinstallprompt', e => { e.preventDefault(); vraag = e; });
$('installeer').onclick = () => {
  if (vraag) { vraag.prompt(); vraag = null; return; }
  open(`<h2>Zet op je beginscherm</h2><p>Dan opent Opdruk als app, zonder de balken van je browser.</p><ol class="stappen"><li><span>Open deze pagina in Safari en tik op Deel <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V3m-4 4 4-4 4 4M8 10H5v11h14V10h-3"/></svg></span></li><li>Kies Zet op beginscherm.</li><li>Open Opdruk voortaan via het icoon.</li></ol><button class="groot" id="velOk">Begrepen</button>`, { velOk: () => dicht() });
};
if (!inClaude && 'serviceWorker' in navigator && self === top) {
  const had = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js').catch(() => {});
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had && !S && $('uitslag').hidden && !vel.open) location.reload(); });
}
zetBalk(); toon(); pakDuel();
}
