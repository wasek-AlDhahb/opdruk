'use strict';
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
/* Link voor duels als de app binnen claude.ai draait; op eigen hosting geldt het eigen adres. */
const CLAUDE_LINK = 'https://claude.ai/artifact/7AX28GbDemYtQNNh5g3ECi';
const inClaude = !!window.claude;
const SLEUTEL = 'opdruk1';
const MODI = [[0, 'Vrij'], [30, '30 s'], [60, '60 s'], [120, '2 min']], GELUID = [['piep', 'Piep'], ['stem', 'Stem telt'], ['uit', 'Uit']];
const modusTekst = m => m ? `in ${m === 120 ? '2 minuten' : m + ' seconden'}` : 'zonder tijdslimiet';

const OEF = {
  pushup: { een: 'push-up', veel: 'push-ups', naam: 'Push-ups', deel: 'armen', rust: 165,
    zoek: 'Ik zie je armen nog niet. Schuif je telefoon iets naar achteren.', staat: 'Ga in push-uphouding, dan begint het', ondiep: 'Dieper zakken, die telt niet',
    stappen: ['Zet hem rechtop op de grond, met het scherm naar je toe.', 'Ga 1 tot 2 meter ervandaan in push-uphouding. Van voren of van opzij, allebei kan.', 'Zorg dat je hoofd, schouders en handen in beeld zijn.'] },
  squat: { een: 'squat', veel: 'squats', naam: 'Squats', deel: 'benen', rust: 166,
    zoek: 'Ik zie je benen nog niet. Ga verder naar achteren staan.', staat: 'Ga rechtop staan, dan begint het', ondiep: 'Dieper zakken, die telt niet',
    stappen: ['Zet hem rechtop op de grond, met het scherm naar je toe.', 'Ga 2 tot 3 meter ervoor staan.', 'Zorg dat je hele lichaam in beeld is, ook je voeten.'] },
  pullup: { een: 'pull-up', veel: 'pull-ups', naam: 'Pull-ups', deel: 'armen', rust: 155,
    zoek: 'Ik zie je armen nog niet. Zet je telefoon iets verder weg.', staat: 'Ga aan de stang hangen, dan begint het', ondiep: 'Hoger optrekken, die telt niet',
    stappen: ['Zet hem rechtop neer, recht voor de stang.', 'Hou 2 tot 3 meter afstand.', 'Zorg dat de stang, je handen en je schouders in beeld zijn.'] }
};
const OEFS = Object.keys(OEF), oefKeuze = OEFS.map(o => [o, OEF[o].naam]);
const woord = (o, n) => n === 1 ? OEF[o].een : OEF[o].veel;

/* ---------- opslag ---------- */
/* Een set: {id, t, n, m, o?, tik?, hand?}; zonder o is het een push-up. Water: {t, ml}. */
let D = { naam: '', geluid: 'piep', modus: 0, oef: 'pushup', sets: [], duels: [], water: [] };
try { D = { ...D, ...JSON.parse(localStorage.getItem(SLEUTEL) || '{}') }; } catch {}
D.doelen = { pushup: +D.doel || 30, squat: 30, pullup: 10, water: 2000, ...D.doelen }; delete D.doel;
D.doelen.water = Math.max(500, Math.round(D.doelen.water / 100) * 100);
D.profiel = { geboren: '', gewicht: null, soort: '', keer: null, ...D.profiel };
if (!OEF[D.oef]) D.oef = 'pushup';
if (typeof D.uitleg !== 'object' || !D.uitleg) D.uitleg = D.uitleg ? { pushup: 1 } : {};
const oefVan = x => x.o || 'pushup';
D.gewist ??= {};                                 // wat gewist is, zodat een ander toestel het niet terugzet
const wis = k => { D.gewist[k] = Date.now(); const o = Object.entries(D.gewist).sort((a, b) => b[1] - a[1]).slice(1000); for (const [x] of o) delete D.gewist[x]; };
const bewaar = () => { try { localStorage.setItem(SLEUTEL, JSON.stringify(D)); } catch {} window.accountGewijzigd?.(); };
const dag = t => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); };
const dagTerug = n => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate() - n).getTime(); };
const totaal = (d, o) => D.sets.reduce((s, x) => s + (dag(x.t) === d && (!o || oefVan(x) === o) ? x.n : 0), 0);
const water = d => D.water.reduce((s, x) => s + (dag(x.t) === d ? x.ml : 0), 0);
const record = (m, o = D.oef) => D.sets.reduce((s, x) => x.m === m && !x.hand && oefVan(x) === o ? Math.max(s, x.n) : s, 0);

/* ---------- schermen, paneel, keuzebalk ---------- */
const TABS = ['vandaag', 'dashboard', 'kalender', 'duels', 'jij'];
let tab = 'vandaag';
function naar(t) {
  if (t === tab) { $('s-' + t).scrollTo({ top: 0, behavior: 'smooth' }); return; }
  const van = TABS.indexOf(tab), i = TABS.indexOf(t); tab = t;
  for (const x of TABS) $('s-' + x).hidden = x !== t;
  $('s-' + t).style.setProperty('--van', i > van ? '28px' : '-28px'); $('s-' + t).scrollTop = 0;
  zetBalk(); toon();
  if (t === 'dashboard' || t === 'jij') { const s = $('s-' + t); s.classList.add('vers'); setTimeout(() => s.classList.remove('vers'), 1000); }
}
function zetBalk() { $('balk').style.setProperty('--i', TABS.indexOf(tab)); for (const b of $('balk').querySelectorAll('button')) b.dataset.tab === tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'); }
$('balk').onclick = e => { const b = e.target.closest('button'); if (b) naar(b.dataset.tab); };
/* Knoppen blijven staan, zodat het witte vlak ertussen kan schuiven. */
function keuze(el, opties, waarde, kies) {
  el.kies = kies;                                 // altijd de nieuwste, de knoppen zelf worden hergebruikt
  if (!el.firstChild) { el.innerHTML = opties.map(([w, t]) => `<button data-w="${w}">${t}</button>`).join(''); el.onclick = e => { const b = e.target.closest('button'); if (b) el.kies(opties[[...el.children].indexOf(b)][0]); }; }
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
  const m = /^#duel-(\d{1,3})-(\d{1,4})-([nh])-([A-Za-z0-9]{0,160})(?:-([sp]))?$/.exec(location.hash);
  if (!m || !MODI.some(x => x[0] === +m[1])) return null;
  return { m: +m[1], n: +m[2], van: leesNaam(m[3], m[4]) || 'Een vriend', o: { s: 'squat', p: 'pullup' }[m[5]] || 'pushup' };
}
function leesNaam(soort, van) {
  if (soort === 'h') { try { van = new TextDecoder().decode(new Uint8Array((van.match(/../g) || []).map(x => parseInt(x, 16)))); } catch { van = ''; } }
  return van.slice(0, 20);
}
function duelLink(m, n, o) {
  const basis = inClaude && CLAUDE_LINK ? CLAUDE_LINK : location.href.split('#')[0];
  return `${basis}#duel-${m}-${n}-${naamCode(D.naam || 'Een vriend')}${{ squat: '-s', pullup: '-p' }[o] || ''}`;
}
function pakDuel() { const d = leesDuel(); if (d) { duel = d; D.modus = d.m; D.oef = d.o; naar('vandaag'); toon(); } }
addEventListener('hashchange', pakDuel);
function sluitDuel() { duel = null; try { history.replaceState(null, '', location.pathname + location.search); } catch { } toon(); }
$('duelWeg').onclick = sluitDuel;

/* ---------- beginscherm ---------- */
const wanneer = t => { const d = dag(t), u = new Date(t).toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' });
  return (d === dagTerug(0) ? 'Vandaag' : d === dagTerug(1) ? 'Gisteren' : new Date(t).toLocaleDateString('nl-NL', { weekday: 'short', day: 'numeric', month: 'short' })) + ' ' + u; };
let alles = false;
const sleutelVan = n => String(n).trim().toLowerCase();
const uitkomst = d => Math.sign(d.mijn - d.hun);
const wl = d => { const u = uitkomst(d); return `<i class="wl ${u > 0 ? 'w' : u < 0 ? 'l' : ''}" role="img" aria-label="${u > 0 ? 'Gewonnen' : u < 0 ? 'Verloren' : 'Gelijk'}">${u > 0 ? 'W' : u < 0 ? 'L' : '='}</i>`; };
const stand = r => { const g = r.filter(d => uitkomst(d) > 0).length, v = r.filter(d => uitkomst(d) < 0).length, x = r.length - g - v; return `${g} gewonnen, ${v} verloren${x ? `, ${x} gelijk` : ''}`; };
const duelRij = (d, naam) => `<div class="rij">${wl(d)}<span>${naam ? esc(d.van) : (OEF[d.o] || OEF.pushup).naam}<small>${naam ? (OEF[d.o] || OEF.pushup).naam + ' ' : ''}${modusTekst(d.m)}, ${wanneer(d.t).toLowerCase()}</small></span><em>${+d.mijn} – ${+d.hun}</em></div>`;
$('duels').onclick = e => {
  const w = e.target.closest('[data-wie]')?.dataset.wie; if (w === undefined) return;
  const r = D.duels.filter(d => sleutelVan(d.van) === w).reverse(); if (!r.length) return;
  open(`<h2>Tegen ${esc(r[0].van)}</h2><p>${stand(r)}. Jouw score staat steeds vooraan.</p><div class="lijst">${r.map(d => duelRij(d)).join('')}</div><button class="groot" id="velRematch">Rematch</button>`,
    { velRematch: () => { dicht(true); const kamer = r.find(d => d.kamer && D.kamers?.[d.kamer])?.kamer; Live.vraag({ oef: OEF[r[0].o] ? r[0].o : 'pushup', m: r[0].m || 30, van: r[0].van, ...(kamer && { kamer }) }); } });
};
function toon() {
  const o = D.oef, doel = D.doelen[o], n = totaal(dagTerug(0), o);
  keuze($('oefeningen'), oefKeuze, o, x => { if (duel) return; D.oef = x; bewaar(); toon(); }); $('oefeningen').hidden = !!duel;
  document.querySelector('.podium').dataset.o = $('atleet').dataset.o = o;
  tel($('nu'), n); $('nuTekst').textContent = ` ${woord(o, n)} vandaag`; document.querySelector('h1').dataset.l = Math.min(4, String(n).length); $('doelTekst').textContent = doel; $('van').textContent = n;
  $('nog').textContent = n >= doel ? 'Doel gehaald' : n ? `Nog ${doel - n}` : 'Vandaag';
  $('vol').style.width = Math.min(100, n / doel * 100) + '%';
  $('meter').setAttribute('aria-label', `${n} van ${doel} ${OEF[o].veel} vandaag`);
  $('startTik').textContent = o === 'pushup' ? 'Zonder camera' : 'Zelf invullen';
  $('duelKaart').hidden = !duel; $('modi').hidden = !!duel;
  if (duel) { $('duelTitel').textContent = `${duel.van} deed er ${duel.n}`; $('duelUitleg').textContent = `Doe meer ${OEF[duel.o].veel}, ${modusTekst(duel.m)}`; }
  keuze($('modi'), MODI, D.modus, m => { D.modus = m; bewaar(); toon(); });
  keuze($('geluid'), GELUID, D.geluid, g => { D.geluid = g; bewaar(); wekGeluid(); geluidRep(1); toon(); });
  const week = [6, 5, 4, 3, 2, 1, 0].map(dagTerug);
  $('stippen').innerHTML = week.map(d => { const x = totaal(d, o); return `<i class="${x >= doel ? 'vol' : x ? 'deels' : ''}"></i>`; }).join('');
  $('stippen').setAttribute('aria-label', `Doel gehaald op ${week.filter(d => totaal(d, o) >= doel).length} van de laatste 7 dagen`);
  if ($('waterDoel2')) $('waterDoel2').querySelector('em').textContent = `${liter(D.doelen.water)} liter`;
  if (tab === 'dashboard') toonDashboard(week);
  if (tab === 'kalender') toonKalender();
  if (tab === 'jij') toonProfiel(week);
  if (tab === 'duels') {
    $('tussen').hidden = !D.duels.length;
    $('wGewonnen').textContent = D.duels.filter(d => d.mijn > d.hun).length; $('wVerloren').textContent = D.duels.filter(d => d.mijn < d.hun).length;
    const recent = [...D.duels].reverse(), groep = new Map(); for (const d of recent) { const k = sleutelVan(d.van); groep.has(k) ? groep.get(k).push(d) : groep.set(k, [d]); }
    const wie = [...groep.values()];
    $('duels').innerHTML = recent.length ? '<h3>Tegen wie</h3><div class="lijst">' + wie.map(r => `<button class="rij" data-wie="${esc(sleutelVan(r[0].van))}"><span>${esc(r[0].van)}<small>${stand(r)}</small></span><span class="reeks" aria-hidden="true">${r.slice(0, 5).reverse().map(wl).join('')}</span></button>`).join('') + '</div><h3>Laatste duels</h3><div class="lijst">' + recent.slice(0, 20).map(d => duelRij(d, true)).join('') + '</div>'
      : '<div class="leegte"><b>Nog geen duels</b>Start een live duel en stuur de link naar je vriend.</div>';
  }
}

/* ---------- dashboard ---------- */
let kijk1 = D.oef, maand = 0;
const getal = n => n.toLocaleString('nl-NL'), liter = ml => (ml / 1000).toLocaleString('nl-NL', { maximumFractionDigits: 2 });
/* Balken bijwerken in plaats van opnieuw maken, dan groeien ze vloeiend mee. */
function balken(el, week, waarde, doel, hoogte, tekst) {
  const w = week.map(waarde), top = Math.max(doel, ...w);
  if (!el.firstChild) el.innerHTML = '<hr>' + week.map((d, k) => `<div><b></b><i style="--k:${k}"></i><span></span></div>`).join('');
  el.firstChild.style.setProperty('--h', Math.round(doel / top * hoogte) + 'px');
  week.forEach((d, k) => { const v = el.children[k + 1], [b, i, s] = v.children; v.className = k === 6 ? 'nu' : ''; b.textContent = w[k] ? tekst(w[k]) : ''; b.hidden = !w[k]; i.className = w[k] ? w[k] >= doel ? 'gehaald' : '' : 'leeg'; i.style.height = Math.round(w[k] / top * hoogte) + 'px'; s.textContent = new Date(d).toLocaleDateString('nl-NL', { weekday: 'short' }); });
  return w;
}
function toonDashboard(week) {
  const nu = dagTerug(0), W = water(nu);
  const ringen = [...OEFS.map(o => [o, OEF[o].naam, totaal(nu, o), D.doelen[o], getal]), ['water', 'Water', W, D.doelen.water, liter]];
  const R = $('ringen');
  if (!R.firstChild) R.innerHTML = ringen.map(([o, naam]) => `<button data-o="${o}"><span><svg viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="15.9155"/><circle cx="18" cy="18" r="15.9155" stroke-dasharray="100 100"/></svg><b></b></span>${naam}</button>`).join('');
  ringen.forEach(([, naam, n, doel, f], i) => { const b = R.children[i], c = b.querySelectorAll('circle')[1]; c.style.strokeDashoffset = 100 - Math.min(100, n / doel * 100); c.style.opacity = n ? 1 : 0; b.querySelector('b').textContent = f(n); b.setAttribute('aria-label', `${naam}: ${f(n)} van ${f(doel)}`); });

  keuze($('kijk'), oefKeuze, kijk1, x => { kijk1 = x; toon(); });
  const w = balken($('week'), week, d => totaal(d, kijk1), D.doelen[kijk1], 124, getal), som = w.reduce((a, b) => a + b, 0), beste = w.indexOf(Math.max(...w));
  $('weekTotaal').textContent = getal(som);
  $('weekTekst').textContent = som ? `in 7 dagen, beste dag ${new Date(week[beste]).toLocaleDateString('nl-NL', { weekday: 'short' })}` : `${OEF[kijk1].veel} in 7 dagen`;

  let reeks = 0; for (let i = totaal(nu) ? 0 : 1; totaal(dagTerug(i)); i++) reeks++;
  $('cijfers').innerHTML = [[reeks, reeks === 1 ? 'dag op rij' : 'dagen op rij'], [getal(D.sets.reduce((s, x) => s + (oefVan(x) === kijk1 ? x.n : 0), 0)), `${OEF[kijk1].veel} in totaal`]].map(([a, b]) => `<div><b>${a}</b><span>${b}</span></div>`).join('');

  balken($('waterWeek'), week, water, D.doelen.water, 76, liter);
  $('waterNu').textContent = liter(W); $('waterTekst').textContent = `van ${liter(D.doelen.water)} liter water vandaag`; waterBalk(W);

  $('recordKop').textContent = `Records ${OEF[kijk1].veel}`;
  $('records').innerHTML = MODI.map(([m]) => `<div class="regel"><span>${m ? (m === 120 ? '2 minuten' : m + ' seconden') : 'Vrij'}</span><b>${record(m, kijk1) || '–'}</b></div>`).join('');
  const s = [...D.sets].reverse();
  $('sets').innerHTML = s.length ? '<div class="lijst">' + (alles ? s : s.slice(0, 5)).map(x => `<div class="rij"><b>${+x.n}</b><span>${OEF[oefVan(x)].naam}<small>${wanneer(x.t)}, ${x.hand ? 'zelf ingevuld' : (x.m ? modusTekst(x.m) : 'vrij') + (x.tik ? ', zonder camera' : '')}</small></span><button data-wis="${esc(x.id)}" aria-label="Wis set van ${+x.n}"><svg viewBox="0 0 24 24"><path d="M5 7h14M10 7V4.500h4V7M7 7l.8 12.500h8.400L17 7"/></svg></button></div>`).join('') + '</div>' + (s.length > 5 ? `<button class="meer" id="meer">${alles ? 'Toon minder' : `Toon alle ${s.length}`}</button>` : '')
    : '<div class="leegte"><b>Nog geen sets</b>Je eerste set komt hier te staan.</div>';
}

/* ---------- kalender ---------- */
let gekozen = dagTerug(0);
function toonKalender() {
  const nu = dagTerug(0), h = new Date(), m1 = new Date(h.getFullYear(), h.getMonth() + maand, 1), dagen = new Date(m1.getFullYear(), m1.getMonth() + 1, 0).getDate();
  $('maandNaam').textContent = m1.toLocaleDateString('nl-NL', { month: 'long', year: 'numeric' }); $('maandVerder').disabled = maand >= 0;
  let k = ['ma', 'di', 'wo', 'do', 'vr', 'za', 'zo'].map(x => `<span>${x}</span>`).join('') + '<i></i>'.repeat((m1.getDay() + 6) % 7);
  for (let i = 1; i <= dagen; i++) {
    const d = new Date(m1.getFullYear(), m1.getMonth(), i).getTime(), vol = OEFS.some(o => totaal(d, o) >= D.doelen[o]), iets = totaal(d);
    k += `<button data-dag="${d}" class="${vol ? 'vol' : iets ? 'deels' : ''}${d === nu ? ' nu' : ''}" aria-pressed="${d === gekozen}"${d > nu ? ' disabled' : ''} aria-label="${i}${vol ? ', doel gehaald' : iets ? ', getraind' : ''}">${i}</button>`;
  }
  $('kalender').innerHTML = k;
  const W = water(gekozen), rijen = [...OEFS.map(o => [OEF[o].naam, totaal(gekozen, o), D.sets.filter(x => dag(x.t) === gekozen && oefVan(x) === o).length])].filter(x => x[1]);
  $('dagDetail').innerHTML = `<h3>${new Date(gekozen).toLocaleDateString('nl-NL', { weekday: 'long', day: 'numeric', month: 'long' })}</h3>` + (rijen.length || W ? '<div class="lijst">' + rijen.map(([naam, n, sets]) => `<div class="regel"><span>${naam}, ${sets} ${sets === 1 ? 'set' : 'sets'}</span><b>${getal(n)}</b></div>`).join('') + (W ? `<div class="regel"><span>Water in liter</span><b>${liter(W)}</b></div>` : '') + '</div>' : '<div class="leegte">Niets bijgehouden op deze dag.</div>');
}
$('kalender').onclick = e => { const d = e.target.closest('button')?.dataset.dag; if (d) { gekozen = +d; toon(); } };

/* ---------- profiel ---------- */
/* Wat 'goed' is per set, voor 20-29, 30-39, 40-49, 50-59 en 60+. Bronnen in LEESMIJ.md. Push-ups voor vrouwen zijn vanaf de knieen gemeten. */
const NORM = {
  pushup: { m: [[22, 28], [17, 21], [13, 16], [10, 12], [8, 10]], v: [[15, 20], [13, 19], [11, 14], [7, 10], [5, 11]] },
  squat: { m: [[30, 34], [27, 31], [24, 28], [22, 26], [19, 23]], v: [[25, 29], [22, 26], [19, 23], [17, 21], [14, 18]] },
  pullup: { m: [[9, 14], [8, 12], [6, 10], [5, 8], [2, 5]], v: [[3, 5], [3, 4], [2, 3], [1, 2], [0, 1]] }
};
/* Eigen vuistregels, geen gemeten normen: hoeveel gewicht en trainingsdagen meetellen. */
const GEWICHTMEE = { pushup: .35, squat: .2, pullup: .9 }, KEER = [.6, .75, .9, 1, 1.1, 1.2, 1.2, 1.2], JONG = { pushup: .6, squat: .85, pullup: .6 };
function schat(o, l) {
  const P = D.profiel, i = Math.max(0, Math.min(4, Math.floor(l / 10) - 2)), jong = l < 18;
  const een = g => { const f = (jong ? JONG[o] : 1) * KEER[P.keer ?? 3] * (P.gewicht ? Math.max(.5, Math.min(1.25, ((jong ? { m: 58, v: 54 } : { m: 80, v: 68 })[g] / P.gewicht) ** GEWICHTMEE[o])) : 1); return NORM[o][g][i].map(x => Math.round(x * f)); };
  return P.soort ? een(P.soort) : [een('v')[0], een('m')[1]];
}
function toonSchatting(l) {
  const uit = $('schat');
  if (l === null || l < 13) { uit.innerHTML = l === null ? 'Vul je geboortedatum in, dan zie je hier hoeveel herhalingen bij je passen.' : 'Onder de 13 jaar geven we geen inschatting. Train wat goed voelt.'; return; }
  uit.innerHTML = '<div class="schat">' + OEFS.map(o => {
    const [a, b] = schat(o, l), beste = D.sets.reduce((m, x) => oefVan(x) === o && !x.hand ? Math.max(m, x.n) : m, 0), knie = o === 'pushup' && D.profiel.soort === 'v';
    return `<div><span>${OEF[o].naam}${knie ? ' vanaf je knieën' : ''}</span><b>${a === b ? a : `${a}–${b}`}</b><i style="--w:${Math.min(100, a ? beste / a * 100 : beste ? 100 : 0)}%"></i><small>${!beste ? 'Nog geen set met de camera' : beste > b ? `Je beste set is ${beste}, beter dan goed` : beste >= a ? `Je beste set is ${beste}, precies goed` : `Je beste set is ${beste}, nog ${a - beste} erbij`}</small></div>`;
  }).join('') + `</div><p class="klein">Zoveel per set is een goede score voor jouw leeftijd${D.profiel.gewicht ? ', gewicht' : ''}${D.profiel.keer !== null ? ' en trainingsdagen' : ''}. Het is een ruwe schatting. Stop bij pijn.</p>`;
}
const SOORT = [['m', 'Man'], ['v', 'Vrouw'], ['', 'Anders']];
function leeftijd(iso) {
  const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(iso || ''); if (!m) return null;
  const h = new Date(); let l = h.getFullYear() - m[1]; if (h.getMonth() + 1 < +m[2] || (h.getMonth() + 1 === +m[2] && h.getDate() < +m[3])) l--;
  return l >= 0 && l < 120 ? l : null;
}
function toonProfiel(week) {
  const P = D.profiel, l = leeftijd(P.geboren);
  $('pNaam').textContent = D.naam || 'Profiel';
  $('pRegel').textContent = [l !== null && `${l} jaar`, P.gewicht && `${String(P.gewicht).replace('.', ',')} kg`].filter(Boolean).join(', ') || 'Vul je gegevens in';
  $('pKeer').querySelector('em').textContent = P.keer === null ? 'Kies' : `${P.keer} keer`;
  keuze($('pSoort'), SOORT, P.soort, x => { P.soort = x; bewaar(); toon(); });
  balken($('pWaterWeek'), week, water, D.doelen.water, 76, liter);
  const W = water(dagTerug(0)); $('pWaterNu').textContent = liter(W); $('pWaterTekst').textContent = `van ${liter(D.doelen.water)} liter vandaag`;
  toonSchatting(l);
}
$('pGeboren').max = new Date().toLocaleDateString('sv'); $('pGeboren').min = '1920-01-01';
$('pGeboren').value = D.profiel.geboren; $('pGewicht').value = D.profiel.gewicht ? String(D.profiel.gewicht).replace('.', ',') : '';
function vulVelden() {                            // na inloggen of gelijk zetten
  const zet = (id, v) => { if (document.activeElement !== $(id)) $(id).value = v; };
  zet('naam', D.naam); zet('pGeboren', D.profiel.geboren || ''); zet('pGewicht', D.profiel.gewicht ? String(D.profiel.gewicht).replace('.', ',') : ''); for (const o of OEFS) zet('doel-' + o, D.doelen[o]);
}
$('pGeboren').onchange = () => { D.profiel.geboren = leeftijd($('pGeboren').value) === null ? '' : $('pGeboren').value; bewaar(); toon(); };
$('pGewicht').oninput = () => { const g = Math.round(parseFloat($('pGewicht').value.replace(',', '.')) * 10) / 10; D.profiel.gewicht = g >= 25 && g <= 300 ? g : null; bewaar(); toon(); };
$('pGewicht').onkeydown = e => { if (e.key === 'Enter') e.target.blur(); };
$('pKeer').onclick = () => {
  let n = D.profiel.keer ?? 3;
  open(`<h2>Trainen per week</h2><div class="invul"><button id="velMin" aria-label="Minder">${PM[0]}</button><input id="velN" readonly tabindex="-1" aria-label="Keer per week"><button id="velPlus" aria-label="Meer">${PM[1]}</button></div><button class="groot" id="velBewaar">Bewaar</button>`,
    { velMin: () => zet(-1), velPlus: () => zet(1), velBewaar: () => { D.profiel.keer = n; bewaar(); dicht(); toon(); } });
  const zet = d => { n = Math.max(0, Math.min(7, n + d)); $('velN').value = n; }; zet(0);
};
$('ringen').onclick = e => { const o = e.target.closest('button')?.dataset.o; if (!o) return; if (OEF[o]) { kijk1 = o; toon(); } (o === 'water' ? $('waterNu') : $('weekKaart')).scrollIntoView({ behavior: 'smooth', block: 'center' }); };
/* Watermeter: schuif naar het totaal van vandaag. De knop klikt vast op elke 100 ml; pas bij loslaten wordt het bewaard. */
const STAP = 100;
function zetWater(v) {
  const nu = dagTerug(0); let te = water(nu) - v;
  if (te < 0) D.water.push({ t: Date.now(), ml: -te });
  while (te > 0) { const i = D.water.findLastIndex(x => dag(x.t) === nu); if (i < 0) break; const [x] = D.water.splice(i, 1); wis('w' + x.t + '-' + x.ml); if (x.ml > te) { delete D.gewist['w' + x.t + '-' + (x.ml - te)]; D.water.push({ t: x.t, ml: x.ml - te }); } te -= x.ml; }
  D.water.sort((a, b) => a.t - b.t); bewaar(); toon();
}
/* Eén schuifbalk: laat(v) tijdens het schuiven, klaar(v) bij loslaten. Omhoog of omlaag vegen blijft gewoon scrollen. */
function schuifbalk(el, inp, laat, klaar) {
  let v = 0, begin = 0; const grens = () => [+inp.min, +inp.max];
  const toonV = n => { const [l, h] = grens(); v = n; inp.value = n; inp.setAttribute('aria-valuetext', `${liter(n)} liter`); el.style.setProperty('--p', Math.min(1, (n - l) / (h - l))); };
  const op = e => { const [l, h] = grens(), r = el.getBoundingClientRect(), n = Math.max(l, Math.min(h, Math.round((l + (e.clientX - r.left) / r.width * (h - l)) / STAP) * STAP)); if (n !== v) { toonV(n); navigator.vibrate?.(8); laat(n); } };
  let van = null;                                  // eerst zien of het schuiven is of scrollen
  const vast = () => el.classList.contains('vast'), los = () => { van = null; el.classList.remove('vast'); };
  el.onpointerdown = e => { begin = v; van = e; if (e.pointerType === 'mouse') { el.classList.add('vast'); op(e); } el.setPointerCapture(e.pointerId); };
  el.onpointermove = e => { if (!van) return; if (!vast()) { const dx = Math.abs(e.clientX - van.clientX), dy = Math.abs(e.clientY - van.clientY); if (dy > 8 && dy > dx) return los(); if (dx < 5) return; el.classList.add('vast'); } op(e); };
  el.onpointerup = e => { if (!van) return; op(e); los(); if (v !== begin) klaar(v); };
  el.onpointercancel = () => { if (!van) return; los(); toonV(begin); laat(begin); };
  inp.oninput = () => { const n = +inp.value; toonV(n); laat(n); klaar(n); };
  return toonV;
}
const toonWaterBalk = schuifbalk($('waterSchuif'), $('waterIn'), v => { $('waterNu').textContent = liter(v); }, zetWater);
function waterBalk(W) {
  if ($('waterSchuif').classList.contains('vast')) return;
  const doel = D.doelen.water, max = Math.max(Math.ceil(doel * 1.25 / 500) * 500, Math.floor(W / 500) * 500 + 500);
  if (+$('waterIn').max !== max || !$('waterStreep').childElementCount) { $('waterIn').max = max; $('waterStreep').innerHTML = '<i></i>'.repeat(max / STAP + 1); $('waterMax').textContent = `${liter(max)} liter`; }
  $('waterSchuif').style.setProperty('--doel', doel / max); toonWaterBalk(W);
}
$('maandTerug').onclick = () => { maand--; toon(); }; $('maandVerder').onclick = () => { maand++; toon(); };
const PM = ['<path d="M6 12h12"/>', '<path d="M6 12h12M12 6v12"/>'].map(p => `<svg viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`);
function invullen(o) {
  open(`<h2>Set invullen</h2><div class="keuze" id="velOef" role="group" aria-label="Oefening"></div><div class="invul"><button id="velMin" aria-label="Minder">${PM[0]}</button><input id="velN" type="number" inputmode="numeric" min="1" max="999" value="10" aria-label="Aantal"><button id="velPlus" aria-label="Meer">${PM[1]}</button></div><button class="groot" id="velBewaar">Bewaar</button>`,
    { velMin: () => zetN(-1), velPlus: () => zetN(1), velBewaar: () => { const n = Math.round(+$('velN').value); if (!(n > 0 && n < 1000)) return $('velN').focus(); const t = Date.now(); D.sets.push({ id: t.toString(36), t, n, m: 0, hand: 1, ...(o !== 'pushup' && { o }) }); bewaar(); dicht(); toon(); } });
  const zetN = d => { $('velN').value = Math.max(1, Math.min(999, (Math.round(+$('velN').value) || 0) + d)); };
  const zet = () => keuze($('velOef'), oefKeuze, o, x => { o = x; zet(); }); zet();
}
$('zelf').onclick = () => invullen(kijk1);

/* ---------- export en import ---------- */
const twee = n => String(n).padStart(2, '0');
function csv() {
  const rij = (t, soort, n, eenheid, m, hoe) => { const d = new Date(t); return [`${d.getFullYear()}-${twee(d.getMonth() + 1)}-${twee(d.getDate())}`, `${twee(d.getHours())}:${twee(d.getMinutes())}:${twee(d.getSeconds())}`, soort, n, eenheid, m || '', hoe].join(';'); };
  const r = [...D.sets.map(x => [x.t, rij(x.t, oefVan(x), x.n, 'herhalingen', x.m, x.hand ? 'hand' : x.tik ? 'neus' : 'camera')]), ...D.water.map(x => [x.t, rij(x.t, 'water', x.ml, 'ml', 0, 'hand')])].sort((a, b) => a[0] - b[0]).map(x => x[1]);
  return '\ufeff' + ['datum;tijd;soort;aantal;eenheid;tijdslimiet_sec;manier', ...r].join('\r\n') + '\r\n';
}
const meld = (t, knop, f) => { const T = $('toast'); T.firstElementChild.textContent = t; T.lastElementChild.hidden = !knop; T.lastElementChild.textContent = knop || ''; T.lastElementChild.onclick = () => { f?.(); T.hidden = true; }; T.hidden = false; clearTimeout(toastKlok); toastKlok = setTimeout(() => T.hidden = true, 6000); };
$('exporteer').onclick = async () => {
  if (!D.sets.length && !D.water.length) return meld('Er is nog niets om te exporteren');
  const naam = `opdruk-${new Date().toLocaleDateString('sv')}.csv`, f = new File([csv()], naam, { type: 'text/csv' });
  if (navigator.canShare?.({ files: [f] }) && matchMedia('(pointer: coarse)').matches) { try { await navigator.share({ files: [f] }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = naam; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
};
$('importeer').onclick = () => $('bestand').click();
$('bestand').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  const sec = t => Math.floor(t / 1000), al = new Set([...D.sets.map(x => sec(x.t) + oefVan(x) + x.n), ...D.water.map(x => sec(x.t) + 'water' + x.ml)]); let bij = 0, goed = 0;
  for (const regel of (await f.text()).split(/\r?\n/)) {
    const [d, u, soort, aantal, , m, hoe] = regel.split(/[;,]/), t = /^\d{4}-\d\d-\d\d$/.test(d.replace('\ufeff', '')) ? new Date(`${d.replace('\ufeff', '')}T${u}`).getTime() : NaN, n = Math.round(+aantal);
    if (!(t > 0) || !(n > 0 && n < 100000) || !(OEF[soort] || soort === 'water')) continue;
    goed++; const s = sec(t) + soort + n; if (al.has(s)) continue; al.add(s); bij++;
    if (soort === 'water') { delete D.gewist['w' + t + '-' + n]; D.water.push({ t, ml: n }); }
    else D.sets.push({ id: t.toString(36) + bij, t, n, m: MODI.some(x => x[0] === +m) ? +m : 0, ...(soort !== 'pushup' && { o: soort }), ...(hoe === 'neus' && { tik: 1 }), ...(hoe === 'hand' && { hand: 1 }) });
  }
  D.sets.sort((a, b) => a.t - b.t); D.water.sort((a, b) => a.t - b.t); bewaar(); toon();
  meld(!goed ? 'Dit is geen export van Opdruk' : bij ? `${bij} ${bij === 1 ? 'regel' : 'regels'} teruggezet` : 'Alles stond er al in');
};
let toastKlok;
$('sets').onclick = e => {
  if (e.target.id === 'meer') { alles = !alles; return toon(); }
  const id = e.target.closest('[data-wis]')?.dataset.wis; if (!id) return;
  const i = D.sets.findIndex(x => x.id === id), weg = D.sets.splice(i, 1)[0]; wis('s' + id); bewaar(); toon();
  meld(`Set van ${weg.n} gewist`, 'Zet terug', () => { delete D.gewist['s' + id]; D.sets.push(weg); D.sets.sort((a, b) => a.t - b.t); bewaar(); toon(); });
};
$('naam').value = D.naam;
$('naam').oninput = e => { D.naam = e.target.value; bewaar(); };
const DOELEN = OEFS.map(o => [o, OEF[o].naam, 5, 2000]);
$('doelen').innerHTML = DOELEN.map(([o, naam]) => `<div class="regel"><label for="doel-${o}">${naam}</label><span class="stap"><button data-d="-1" aria-label="${naam} lager">${PM[0]}</button><input id="doel-${o}" type="number" inputmode="numeric" min="1" enterkeyhint="done"><button data-d="1" aria-label="${naam} hoger">${PM[1]}</button></span></div>`).join('') + '<button class="regel" id="waterDoel2"><span>Water</span><em></em><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg></button>';
/* Waterdoel: de knop springt altijd naar het dichtstbijzijnde streepje van 100 ml. */
function waterDoel() {
  const LAAG = 500, HOOG = 5000;
  open(`<h2>Water per dag</h2><p class="groot-getal"><b id="wdGetal"></b>liter</p><div class="schuif" id="wdSchuif"><i></i><u></u><input id="wdIn" type="range" min="${LAAG}" max="${HOOG}" step="${STAP}" aria-label="Waterdoel per dag"></div><div class="streepjes" aria-hidden="true">${'<i></i>'.repeat((HOOG - LAAG) / STAP + 1)}</div><div class="uiteinden"><span>0,5 liter</span><span>5 liter</span></div><button class="groot" id="wdKlaar">Klaar</button>`, { wdKlaar: () => dicht() });
  const getalNu = v => { $('wdGetal').textContent = (v / 1000).toLocaleString('nl-NL', { minimumFractionDigits: 1 }); };
  const zet = schuifbalk($('wdSchuif'), $('wdIn'), getalNu, v => { D.doelen.water = v; bewaar(); toon(); }), nu = Math.min(HOOG, D.doelen.water);
  zet(nu); getalNu(nu);
}
$('waterDoel').onclick = $('waterDoel2').onclick = waterDoel;
DOELEN.forEach(([o, , stap, max], i) => {
  const rij = $('doelen').children[i], inp = $('doel-' + o); inp.value = D.doelen[o];
  rij.onclick = e => { const d = +e.target.closest('button')?.dataset.d; if (!d) return; const v = D.doelen[o]; D.doelen[o] = Math.max(stap, Math.min(max, (d > 0 ? Math.floor(v / stap) : Math.ceil(v / stap)) * stap + d * stap)); inp.value = D.doelen[o]; bewaar(); toon(); };
  inp.oninput = () => { const v = Math.round(+inp.value); if (v > 0 && v <= max) { D.doelen[o] = v; bewaar(); toon(); } };
  inp.onblur = () => { inp.value = D.doelen[o]; }; inp.onkeydown = e => { if (e.key === 'Enter') inp.blur(); };
});
$('naam').onkeydown = e => { if (e.key === 'Enter') e.target.blur(); };

/* ---------- panelen ---------- */
const TELEFOON = '<svg viewBox="0 0 42 74"><path fill="#071827" d="M9 1h24a8 8 0 0 1 8 8v56a8 8 0 0 1-8 8H9a8 8 0 0 1-8-8V9a8 8 0 0 1 8-8z"/><path fill="#d4ff00" d="M10 6h22a4 4 0 0 1 4 4v54a4 4 0 0 1-4 4H10a4 4 0 0 1-4-4V10a4 4 0 0 1 4-4z"/></svg>';
function uitleg(start) {
  open(`<h2>Zet je telefoon neer</h2><div class="opstel"><div class="atleet" data-o="${D.oef}"></div>${TELEFOON}</div>
    <ol class="stappen">${OEF[D.oef].stappen.map(x => `<li>${x}</li>`).join('')}</ol>
    <button class="groot" id="velStart">${start ? 'Start' : 'Begrepen'}</button><p class="klein">Er wordt geen video opgeslagen of verstuurd.</p>`,
    { velStart: () => { D.uitleg[D.oef] = 1; bewaar(); dicht(start); if (start) begin(false); } });
}
const fout = tekst => open(`<h2>De camera start niet</h2><p>${tekst}</p><button class="groot" id="velWeer">Probeer opnieuw</button><button class="stil" id="velTik">${Live.k ? 'Terug' : D.oef === 'pushup' ? 'Zonder camera' : 'Zelf invullen'}</button>`,
  { velWeer: () => { dicht(true); begin(false); }, velTik: () => { dicht(true); if (!Live.k) zonder(); } });
const zonder = () => D.oef === 'pushup' ? begin(true) : invullen(D.oef);
$('hulp').onclick = $('hulp2').onclick = () => uitleg(false);
$('nieuwDuel').onclick = () => {
  let m = D.modus || 30, o = D.oef;
  open(`<h2>Stuur je score</h2><p>Doe eerst zelf een set. Daarna stuur je je score als link.</p><div class="keuze" id="velOef" role="group" aria-label="Oefening"></div><div class="keuze" id="velModi" role="group" aria-label="Hoe lang"></div><button class="groot" id="velGa">Start je set</button><button class="stil" id="velTik">Zonder camera</button>`,
    { velGa: () => ga(false), velTik: () => ga(true) });
  const zet = () => keuze($('velModi'), MODI.slice(1), m, x => { m = x; zet(); }); zet();
  const zetO = () => { keuze($('velOef'), oefKeuze, o, x => { o = x; zetO(); }); $('velTik').hidden = o !== 'pushup'; }; zetO();
  const ga = tik => { dicht(true); if (duel) sluitDuel(); D.modus = m; D.oef = o; bewaar(); naar('vandaag'); begin(tik); };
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
let model;                                       // {kijk(video, ts) -> uitslag of belofte}
const iOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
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
  const opties = { runningMode: 'VIDEO', numPoses: 1, minPoseDetectionConfidence: .3, minPosePresenceConfidence: .3, minTrackingConfidence: .3 };   // soepel: ook van verder weg of bij weinig licht
  const taakBuf = await new Blob(taak).arrayBuffer();
  if (!iOS) try { return model = await opDraad(new Blob(wasm, { type: 'application/wasm' }), taakBuf, opties); } catch {}   // lukt dat niet, dan gewoon hier
  let pad = DELEN[0][0];
  try { const u = URL.createObjectURL(new Blob(wasm, { type: 'application/wasm' })); if ((await fetch(u)).ok) pad = u; } catch {}
  const pl = await PoseLandmarker.createFromOptions({ wasmLoaderPath: 'lib/vision_wasm_internal.js', wasmBinaryPath: pad },
    { baseOptions: { modelAssetBuffer: new Uint8Array(taakBuf), delegate: 'CPU' }, ...opties });
  return model = { kijk: (v, ts) => pl.detectForVideo(v, ts) };
}
async function opDraad(wasm, taak, opties) {
  if (!window.Worker || !window.createImageBitmap) throw 0;
  const w = new Worker('denker.js'); let klaar;
  const antwoord = tijd => new Promise((ja, nee) => { klaar = ja; w.onerror = nee; if (tijd) setTimeout(nee, tijd); });
  w.onmessage = e => klaar(e.data);
  try { const a = antwoord(20000); w.postMessage({ wasm, taak, opties, lader: new URL('lib/vision_wasm_internal.js', location.href).href }); if (!(await a).klaar) throw 0; } catch (e) { w.terminate(); throw e; }
  return { draad: true, kijk: async (v, ts) => { const beeld = await createImageBitmap(v), a = antwoord(); w.postMessage({ beeld, ts }, [beeld]); return (await a).uit; } };
}

/* ---------- een set ---------- */
let S = null;                                    // lopende set
const hint = t => { if ($('hint').textContent !== t) $('hint').textContent = t; };
const mmss = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
async function begin(tik) {
  wekGeluid();
  const live = Live.k, d = live ? null : duel, o = live ? live.oef : d ? d.o : D.oef;
  const s = S = { tik, o, live, m: live ? live.m : d ? d.m : D.modus, duel: d, n: 0, fase: 'laden', teller: new Opdruk.Teller(o), t0: 0, stroom: null, slot: null };
  $('live').hidden = false; $('live').classList.toggle('tik', tik); $('live').classList.toggle('samen', !!live);
  $('teller').textContent = ''; $('klok').textContent = s.m ? mmss(s.m) : ''; $('stop').textContent = 'Stop';
  $('tegen').textContent = s.duel ? `${s.duel.van}: ${s.duel.n}` : '';
  if (live) Live.klaar();
  navigator.wakeLock?.request('screen').then(l => { if (S === s) s.slot = l; else l.release(); }).catch(() => {});
  if (tik) { s.fase = 'klaar'; $('teller').textContent = '0'; hint('Leg je telefoon onder je gezicht. Tik bij elke push-up met je neus op het scherm.'); return; }
  hint('Camera starten');
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error(), { name: 'NotAllowedError' });
    const st = live?.cam ? live.mic : await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } } });
    s.gedeeld = !!live?.cam;                      // in een live duel staat de camera al aan
    if (S !== s) return s.gedeeld || st.getTracks().forEach(t => t.stop());
    s.stroom = st; $('beeld').srcObject = st; await $('beeld').play();
    hint('Teller laden');
    await laadModel(p => { if (S === s) hint(`Teller laden: ${p}%`); });
    if (S !== s) return;
    s.fase = 'zoek'; kijk(s);
  } catch (e) {
    if (S !== s) return;
    ruimOp(); if (live) Live.mislukt(); fout(e.name === 'NotFoundError' ? 'Er is geen camera gevonden. Zonder camera tel je door met je neus op het scherm te tikken.'
      : e.name === 'NotAllowedError' ? (inClaude ? 'De camera is hier niet beschikbaar. In de Claude-app werkt hij niet: open deze pagina in Safari of Chrome. Gaf je net toestemming, tik dan nog eens op Start. Zonder camera kan overal.' : 'De camera is geblokkeerd. Sta hem toe in de instellingen van je browser.')
      : e.name === 'NotReadableError' ? 'Een andere app gebruikt de camera. Sluit die en probeer het opnieuw.'
      : 'De teller kon niet laden. Controleer je internet en probeer het opnieuw.');
  }
}
function teltMee(s, t) {
  s.n++; if (s.live) Live.rep(s.n); $('teller').textContent = s.n; geluidRep(s.n); if (s.tik) druk($('tikAtleet'));
  const T = $('teller'); T.classList.remove('plop'); void T.offsetWidth; T.classList.add('plop');
  if (s.duel && s.n === s.duel.n + 1) hint(`Je bent voorbij ${s.duel.van}`), s.hintTot = t + 2000;
}
let laatsteTs = 0;
function kijk(s) {
  if (S !== s) return;
  requestAnimationFrame(() => kijk(s));
  const v = $('beeld'), nu = performance.now();
  if (s.fase === 'loopt' && s.m) { const over = Math.ceil(s.m - (nu - s.t0) / 1000); klokTik(s, over); if (over <= 0) return stop(); }
  if (v.readyState < 2 || v.currentTime === s.vt || nu - (s.vorig || 0) < 45 || s.bezig) return;
  s.vt = v.currentTime; s.vorig = nu;
  const ts = laatsteTs = Math.max(laatsteTs + 1, Math.round(nu));
  let r; try { r = model.kijk(v, ts); } catch { return; }
  if (!r?.then) return r && verwerk(s, r, nu);
  s.bezig = true; r.then(x => { s.bezig = false; if (S === s && x) verwerk(s, x, nu); }, () => { s.bezig = false; });
}
function verwerk(s, r, nu) {
  const v = $('beeld');
  const l = r.landmarks[0], m = Opdruk.meet(l, r.worldLandmarks[0], v.videoWidth / v.videoHeight, s.o), u = s.teller.voeg(m, nu);
  tekenLijnen(v, l, u.klaar, s.o); const I = Opdruk.OEF[s.o], rust = OEF[s.o].rust;
  $('diepte').firstElementChild.style.height = u.hoek ? Math.max(0, Math.min(100, (rust - u.hoek) / (rust - I.laag) * 100)) + '%' : '0';
  if (s.fase === 'zoek') {
    if (u.klaar) { if (s.live) { s.fase = 'wacht'; Live.inPositie(); } else if (s.m) { s.fase = 'aftel'; s.af = nu; s.cijfer = 4; } else { s.fase = 'loopt'; s.t0 = nu; $('teller').textContent = '0'; hint('Ga'); piep(1320, .3); } }
    else hint(OEF[s.o][u.reden === 'zoek' ? 'zoek' : 'staat']);
  } else if (s.fase === 'aftel') {
    if (!u.klaar && !s.live) { s.fase = 'zoek'; $('teller').textContent = ''; return; }
    const c = (s.live ? 5 : 3) - Math.floor((nu - s.af) / 1000);
    if (c <= 0) { s.fase = 'loopt'; s.t0 = nu; $('teller').textContent = '0'; hint('Ga'); piep(1320, .3); }
    else if (c !== s.cijfer) { s.cijfer = c; $('teller').textContent = c; hint(s.live && !u.klaar ? 'Ga in houding' : 'Hou vast'); piep(660); }
    return;
  }
  if (s.fase !== 'loopt') return;
  if (u.rep) { hint(''); teltMee(s, nu); }
  else if (u.ondiep) { hint(OEF[s.o].ondiep); piep(220, .25); s.hintTot = nu + 1800; }
  else if (nu > (s.hintTot || 0)) hint(u.reden === 'zoek' ? `Ik zie je ${OEF[s.o].deel} niet` : s.n || nu - s.t0 > 2500 ? '' : 'Ga');
}
function klokTik(s, over) { if (over !== s.over && over >= 0) { s.over = over; $('klok').textContent = mmss(over); if (over <= 3 && over) piep(660); } }
function tekenLijnen(v, l, ok, o) {
  const c = $('lijnen'), w = v.videoWidth, h = v.videoHeight; if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  const x = c.getContext('2d'); x.clearRect(0, 0, w, h); if (!l) return;
  x.lineWidth = w / 70; x.lineCap = x.lineJoin = 'round'; x.strokeStyle = ok ? '#d4ff00' : '#ffffffaa';
  for (const r of o === 'squat' ? [[27, 25, 23, 24, 26, 28]] : [[15, 13, 11, 12, 14, 16]]) { x.beginPath(); r.forEach((i, k) => x[k ? 'lineTo' : 'moveTo'](l[i].x * w, l[i].y * h)); x.stroke(); }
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
  clearInterval(s.iv); if (!s.gedeeld) s.stroom?.getTracks().forEach(t => t.stop()); $('beeld').srcObject = null; s.slot?.release?.().catch?.(() => {});
  $('live').hidden = true;
}
function noteer(s) { const t = Date.now(); D.sets.push({ id: t.toString(36), t, n: s.n, m: s.m, ...(s.o !== 'pushup' && { o: s.o }), ...(s.tik && { tik: 1 }) }); bewaar(); }
function noteerDuel(d, mijn) { const t = Date.now(); D.duels.push({ id: t.toString(36), t, van: d.van, hun: d.n, mijn, m: d.m, o: d.o, ...(d.live && { live: 1, kamer: d.kamer }) }); bewaar(); }
function stop() {
  const s = S; if (!s) return; if (s.live) return Live.gestopt(s);
  ruimOp(); if (!s.n) return toon();
  const vorig = record(s.m, s.o); noteer(s); if (s.duel) noteerDuel(s.duel, s.n);
  if (s.duel) sluitDuel(); else toon();
  uitslag(s, vorig);
}
const kopVan = (n, d, vorig) => d ? n > d.n ? `Je wint van ${d.van}` : n < d.n ? `${d.van} wint` : `Gelijk met ${d.van}` : n > vorig && vorig ? 'Nieuw record' : 'Goed gedaan';
function uitslag({ m, n, o, duel: d }, vorig) {
  U = { m, n, o, duel: d }; kijk1 = o; toon();
  let tekst = `${woord(o, n)} ${modusTekst(m)}`; if (d) tekst += `, ${d.van} deed er ${d.n}`;
  $('uKop').textContent = kopVan(n, d, vorig);
  $('uAtleet').dataset.o = o; $('uAantal').textContent = 0; tel($('uAantal'), n); $('uTekst').textContent = tekst;
  $('uDaag').textContent = d ? 'Stuur je score terug' : 'Daag een vriend uit'; $('uDaag').hidden = false; $('deel').hidden = true;
  $('uitslag').hidden = false; $('uitslag').scrollTop = 0; piep(1320, .4); druk($('uAtleet'), 3);
  const feest = d ? n > d.n : n > vorig; $('uitslag').classList.toggle('feest', feest); if (feest) snippers();
}
let U;
const uDicht = () => { const u = $('uitslag'), k = () => { u.hidden = true; u.classList.remove('weg'); }; if (kaal) return k(); u.classList.add('weg'); setTimeout(k, 250); };
$('uDaag').onclick = async () => {
  const link = duelLink(U.m, U.n, U.o), wat = `${U.n} ${woord(U.o, U.n)} ${modusTekst(U.m)}`;
  const tekst = U.duel ? `Jij deed er ${U.duel.n}, ik deed er ${wat}. Nog een keer?` : `Ik deed ${wat}. Doe jij er meer?`;
  if (navigator.share && !inClaude) { try { await navigator.share({ text: tekst, url: link }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  $('deelTekst').value = tekst + '\n' + link; $('deel').hidden = false; $('uDaag').hidden = true; $('kopieer').textContent = 'Kopieer';
};
$('kopieer').onclick = async () => { try { await navigator.clipboard.writeText($('deelTekst').value); $('kopieer').textContent = 'Gekopieerd'; } catch { $('deelTekst').select(); $('kopieer').textContent = 'Kopieer de tekst hierboven zelf'; } };
$('uKlaar').onclick = uDicht;
$('uNog').onclick = () => { $('uitslag').hidden = true; begin(!!D.sets.at(-1)?.tik); };
$('startCamera').onclick = () => D.uitleg[D.oef] ? begin(false) : uitleg(true);
$('startTik').onclick = zonder;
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
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had && !S && !Live.k && $('uitslag').hidden && !vel.open) location.reload(); });
}
navigator.storage?.persist?.().catch(() => {});
zetBalk(); toon(); pakDuel();
