/* Live duel: twee telefoons rechtstreeks verbonden (WebRTC via PeerJS), met spraak en elkaars stand.
   De maker (host) heeft een willekeurige code in de link; wie de link heeft kan meedoen, met hoogstens twee tegelijk.
   Berichten: hoi, regels, klaar, positie, start, af, n, eind, stil, p/q (hartslag), dag, vol. */
const Live = (() => {
  const TIJDEN = MODI.slice(1), HASH = /^#live-([a-z0-9]{20})$/;
  let K = null;
  const nieuwJij = () => ({ naam: '', binnen: false, klaar: false, positie: false, stil: false, n: 0, eind: null });
  const heelGetal = x => Number.isInteger(x) && x >= 0 && x < 1000 ? x : null;
  const wie = () => K.jij.naam || 'je vriend';
  const stuur = d => { try { if (K?.conn?.open) K.conn.send(d); } catch { } };
  const laadPeer = () => window.Peer ? Promise.resolve() : new Promise((ok, nee) => { const s = document.createElement('script'); s.src = 'lib/peerjs.min.js'; s.onload = ok; s.onerror = () => { s.remove(); nee(new Error('peer')); }; document.head.append(s); });

  /* ---------- binnenkomen ---------- */
  function vraag(id) {
    if (K) return;
    if (inClaude) return open('<h2>Live duel</h2><p>Dit werkt alleen in de echte app. Open in Safari of Chrome: wasek-aldhahb.github.io/opdruk</p><button class="groot" id="velOk">Begrepen</button>', { velOk: () => dicht() });
    open(`<h2>${id ? 'Doe mee met het live duel' : 'Live duel'}</h2><p>Jullie trainen tegelijk, praten met elkaar en zien elkaars stand. Je telefoon vraagt zo om je microfoon.</p>
      <label class="veld"><span>Je naam</span><input id="velNaam" maxlength="20" autocomplete="nickname" enterkeyhint="done" value="${esc(D.naam)}"></label>
      <button class="groot" id="velJa">${id ? 'Doe mee' : 'Maak het duel'}</button><p class="klein">Je gesprek wordt niet opgenomen. De verbinding wordt gelegd via PeerJS, een openbare dienst.</p>`,
      { velJa: () => { D.naam = $('velNaam').value.trim().slice(0, 20); $('naam').value = D.naam; bewaar(); dicht(true); microfoon(id); } });
  }
  async function microfoon(id) {
    wekGeluid();
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw 0;
      start(id, await navigator.mediaDevices.getUserMedia({ video: false, audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }));
    } catch {
      open('<h2>Je microfoon staat uit</h2><p>Sta de microfoon toe in de instellingen van je browser. Je kunt ook meedoen zonder te praten; je hoort de ander dan wel.</p><button class="groot" id="velWeer">Probeer opnieuw</button><button class="stil" id="velZonder">Meedoen zonder te praten</button>',
        { velWeer: () => { dicht(true); microfoon(id); }, velZonder: () => { dicht(true); wekGeluid(); start(id, ac?.createMediaStreamDestination().stream || new MediaStream(), true); } });
    }
  }
  function start(id, mic, zonderMic) {
    if (K) return mic.getTracks().forEach(t => t.stop());
    const host = !id; id ??= [...crypto.getRandomValues(new Uint8Array(20))].map(b => (b % 36).toString(36)).join('');
    const k = K = { host, id, mic, zonderMic, stil: !!zonderMic, oef: D.oef, m: D.modus || 30, jij: nieuwJij(), klaar: false, positie: false, ronde: false, mijn: null, rtt: 0, melding: '' };
    if (host) duel = null;
    $('lobby').hidden = false; $('liveDeel').hidden = true;
    navigator.wakeLock?.request('screen').then(l => K === k ? k.slot = l : l.release()).catch(() => { });
    k.meterIk = meter(mic); k.iv = setInterval(tik, 1000); k.vuIv = setInterval(vu, 120); k.tik = Date.now();
    toonLobby(); verbinding(k);
  }

  /* ---------- verbinding ---------- */
  async function verbinding(k) {
    const later = () => setTimeout(() => { if (K === k) verbinding(k); }, 3000);
    try { await laadPeer(); } catch { if (K === k) { k.melding = 'Geen internet. Ik probeer het opnieuw.'; toonLobby(); later(); } return; }
    if (K !== k) return;
    const opties = { debug: 0, ...window.opdrukPeer }, p = k.peer = k.host ? new Peer('opdruk-' + k.id, opties) : new Peer(opties);
    p.on('open', () => { if (k.peer !== p) return; k.aan = true; k.melding = ''; if (!k.host) bel(); toonLobby(); });
    p.on('connection', c => {
      if (!k.host || K !== k) return c.close();
      if (k.jij.binnen && k.conn?.peer !== c.peer) { c.on('open', () => { c.send({ k: 'vol' }); setTimeout(() => c.close(), 800); }); return; }
      koppel(c);
    });
    p.on('call', g => { if (K !== k || k.conn?.peer !== g.peer) return g.close(); g.answer(k.mic); hoor(g); });
    p.on('disconnected', () => { k.aan = false; setTimeout(() => { if (K === k && k.peer === p && !p.destroyed && p.disconnected) p.reconnect(); }, 1500); });
    p.on('close', () => { if (K === k && k.peer === p) later(); });
    p.on('error', e => {
      if (K !== k) return;
      if (e.type === 'peer-unavailable') { k.poging = Date.now() - 7000; k.melding = 'De ander is er nog niet. Ik blijf proberen.'; }
      else if (e.type === 'browser-incompatible') k.melding = 'Deze browser kan geen live duel. Probeer Safari of Chrome.';
      else if (['network', 'server-error', 'socket-error', 'socket-closed', 'unavailable-id'].includes(e.type)) k.melding = 'Geen verbinding. Ik probeer het opnieuw.';
      toonLobby();
    });
  }
  function bel() { K.poging = Date.now(); try { K.conn?.close(); } catch { } const c = K.peer.connect('opdruk-' + K.id, { reliable: true, serialization: 'json' }); if (c) koppel(c); }
  function koppel(c) {
    const k = K; k.conn = c;
    c.on('open', () => {
      if (K !== k || k.conn !== c) return;
      k.gehoord = Date.now(); hoi(); stuur({ k: 'stil', v: k.stil });
      if (!k.host) hoor(k.peer.call('opdruk-' + k.id, k.mic));
    });
    c.on('data', d => { if (K === k && k.conn === c && d && typeof d === 'object') { k.gehoord = Date.now(); ontvang(d); } });
    c.on('close', () => { if (K === k && k.conn === c) kwijt(); });
  }
  function hoor(g) {
    const k = K; if (!g) return; if (k.gesprek && k.gesprek !== g) k.gesprek.close(); k.gesprek = g;
    g.on('stream', s => { if (K !== k || k.gesprek !== g || $('stem').srcObject === s) return; const a = $('stem'); a.srcObject = s; a.play().catch(() => addEventListener('pointerdown', () => a.play().catch(() => { }), { once: true })); k.meterJij = meter(s); });
  }
  const hoi = () => stuur({ k: 'hoi', naam: D.naam || 'Je vriend', oef: K.oef, m: K.m });
  function tik() {
    const k = K, nu = Date.now(); if (!k) return;
    if (nu - k.tik > 4000) k.gehoord = nu;            // de app stond stil op de achtergrond
    k.tik = nu; stuur({ k: 'p', t: nu });
    if (k.jij.binnen && nu - k.gehoord > 9000) kwijt();
    if (!k.host && !k.gestopt && !k.jij.binnen && k.aan && nu - (k.poging || 0) > 10000) bel();
  }
  function kwijt(tekst) {
    const k = K, was = k.jij.binnen, naam = k.jij.naam, eind = k.jij.eind; k.jij = { ...nieuwJij(), eind };
    try { k.conn?.close(); k.gesprek?.close(); } catch { } k.conn = k.gesprek = null; k.poging = Date.now() - 7000; $('stem').srcObject = null; k.meterJij = null;
    if (was) { k.weg = naam; k.melding = tekst || `${naam} is even weg. Ik probeer opnieuw te verbinden.`; if (S?.live) { $('tegen').textContent = `${naam} is weg`; } }
    if (S?.live && S.fase === 'wacht') S.fase = 'zoek';
    if (k.mijn !== null) afronden(); toonLobby();
  }
  function ontvang(d) {
    const k = K, j = k.jij;
    switch (d.k) {
      case 'p': stuur({ k: 'q', t: d.t }); break;
      case 'q': { const r = Date.now() - d.t; if (r >= 0 && r < 3000) k.rtt = r; break; }
      case 'hoi': j.naam = String(d.naam ?? '').trim().slice(0, 20) || 'Je vriend'; if (!j.binnen) piep(990, .2); j.binnen = true; k.melding = ''; regels(d);
        stuur({ k: 'klaar', v: k.klaar }); if (k.ronde) stuur(k.mijn === null ? { k: 'n', n: S?.n || 0 } : { k: 'eind', n: k.mijn }); else if (S?.live && S.fase === 'wacht') inPositie(); stand(); break;
      case 'regels': regels(d); break;
      case 'klaar': j.klaar = !!d.v; j.positie = false; if (S?.live && S.fase === 'wacht') wachtHint(); break;
      case 'positie': j.positie = true; probeer(); break;
      case 'start': if (!k.host) { if (S?.live && S.fase === 'wacht') begint(); else stuur({ k: 'af' }); } break;
      case 'af': if (k.ronde) { k.ronde = false; k.mijn = null; j.klaar = j.positie = false; if (S?.live) { S.fase = 'zoek'; S.n = 0; $('teller').textContent = ''; } } break;
      case 'n': { const n = heelGetal(d.n); if (n !== null) { j.n = n; stand(); } return; }
      case 'eind': { const n = heelGetal(d.n); if (n === null || !k.ronde) break; j.n = j.eind = n; j.klaar = j.positie = false; stand(); afronden(); break; }
      case 'stil': j.stil = !!d.v; break;
      case 'dag': if (!k.host) k.gestopt = true; kwijt(`${j.naam || 'De ander'} heeft opgehangen.`); return;
      case 'vol': k.melding = 'Er doen al twee mensen mee.'; k.poging = Date.now(); break;
    }
    toonLobby();
  }
  function regels(d) {
    if (K.host || K.ronde || !Object.hasOwn(OEF, d.oef) || !TIJDEN.some(x => x[0] === d.m) || (d.oef === K.oef && d.m === K.m)) return;
    K.oef = d.oef; K.m = d.m; if (S?.live) { ruimOp(); K.klaar = K.positie = false; stuur({ k: 'klaar', v: false }); }
  }

  /* ---------- een ronde ---------- */
  const wachtHint = () => hint(!K.jij.binnen ? 'Wacht tot de ander er weer is' : `Je staat goed. Wacht op ${wie()}`);
  const stand = () => { if (S?.live) $('tegen').innerHTML = K.jij.binnen ? `${esc(wie())}<b>${K.ronde ? K.jij.n : ''}</b>` : ''; };
  function klaar() { K.klaar = true; K.positie = false; stuur({ k: 'klaar', v: true }); stand(); toonLobby(); }          // begin() opent de camera
  function inPositie() { K.positie = true; stuur({ k: 'positie' }); wachtHint(); probeer(); }
  function probeer() { if (K.host && !K.ronde && K.positie && K.jij.positie && S?.live && S.fase === 'wacht') { stuur({ k: 'start' }); K.ronde = true; const k = K; setTimeout(() => { if (K === k && k.ronde && S?.live && S.fase === 'wacht') begint(); }, k.rtt / 2); } }
  function begint() { K.ronde = true; K.mijn = null; K.jij.n = 0; K.jij.eind = null; S.fase = 'aftel'; S.af = performance.now(); S.cijfer = 6; stand(); }
  function mislukt() { if (!K) return; K.klaar = K.positie = false; stuur({ k: 'klaar', v: false }); toonLobby(); }
  function gestopt(s) {
    ruimOp(); K.klaar = K.positie = false;
    if (!K.ronde) { stuur({ k: 'klaar', v: false }); return toonLobby(); }
    K.vorig = record(s.m, s.o); if (s.n) noteer(s);
    K.mijn = s.n; stuur({ k: 'eind', n: s.n }); toon(); toonLobby(); afronden();
  }
  function afronden(nu) {
    const k = K; if (k.mijn === null) return; clearTimeout(k.wacht);
    if (k.jij.eind === null && !nu) { if (!k.jij.binnen) k.wacht = setTimeout(() => { if (K === k) afronden(true); }, 7000); return; }
    const n = k.mijn, hun = k.jij.eind, van = k.jij.naam || k.weg || 'Je vriend', d = hun === null || (!n && !hun) ? null : { van, n: hun, m: k.m, o: k.oef };
    k.ronde = false; k.mijn = null; k.jij.eind = null;
    if (!d && !n) { meld('Niemand telde een herhaling'); return toonLobby(); }
    if (d) noteerDuel(d, n);
    uitslag({ m: k.m, n, o: k.oef, duel: d }, k.vorig || 0, true); toonLobby();
  }

  /* ---------- lobby ---------- */
  function meter(stroom) {
    try { if (!ac || !stroom.getAudioTracks().length) return null; const a = ac.createAnalyser(); a.fftSize = 256; const b = ac.createMediaStreamSource(stroom); b.connect(a); const v = new Uint8Array(256); return Object.assign(() => { a.getByteTimeDomainData(v); let m = 0; for (const x of v) m = Math.max(m, Math.abs(x - 128)); return Math.min(1, m / 50); }, { b }); } catch { return null; }
  }
  function vu() { if ($('lobby').hidden) return; $('lIk').style.setProperty('--v', K.stil ? 0 : K.meterIk?.() || 0); $('lJij').style.setProperty('--v', K.jij.stil ? 0 : K.meterJij?.() || 0); }
  function toonLobby() {
    const k = K; if (!k) return; const j = k.jij, vast = k.klaar || j.klaar || k.ronde;
    $('lobby').dataset.o = k.oef;
    for (const a of $('lobby').querySelectorAll('.atleet')) a.dataset.o = k.oef;
    $('lRegels').textContent = k.host || j.binnen ? `${OEF[k.oef].naam} ${modusTekst(k.m)}` : 'Verbinden met je vriend';
    $('lKies').hidden = !k.host || vast;
    if (k.host) { const zet = o => { Object.assign(k, o); stuur({ k: 'regels', oef: k.oef, m: k.m }); toonLobby(); }; keuze($('lOef'), oefKeuze, k.oef, oef => zet({ oef })); keuze($('lTijd'), TIJDEN, k.m, m => zet({ m })); }
    $('lNaamIk').textContent = D.naam || 'Jij'; $('lNaamJij').textContent = j.binnen ? j.naam : k.host ? 'Nog niemand' : 'Je vriend';
    $('lStatIk').textContent = k.stil ? 'Microfoon uit' : 'Je bent er';
    $('lStatJij').textContent = !j.binnen ? 'Nog niet binnen' : k.ronde && k.mijn !== null ? `Bezig, ${j.n}` : j.klaar ? 'Staat klaar' : j.stil ? 'Microfoon uit' : 'Binnen';
    $('lJij').classList.toggle('leeg', !j.binnen); $('lJij').classList.toggle('klaar', j.klaar);
    $('lMeld').textContent = k.melding || (k.mijn !== null ? `Wacht op de score van ${wie()}` : !j.binnen ? (k.host ? (k.aan ? 'Stuur de link naar één persoon. Hou dit scherm open.' : 'Duel klaarzetten') : 'Even geduld') : j.klaar ? `${j.naam} wacht op jou.` : 'Jullie kunnen nu praten. Druk allebei op Klaar.');
    $('lNodig').hidden = !k.host || j.binnen; $('lNodig').disabled = !k.aan; if (j.binnen) $('liveDeel').hidden = true;
    $('lKlaar').hidden = !j.binnen || k.mijn !== null;
    for (const b of [$('lStil'), $('stil')]) { b.classList.toggle('uit', k.stil); b.setAttribute('aria-pressed', k.stil); b.setAttribute('aria-label', k.stil ? 'Microfoon aanzetten' : 'Microfoon uitzetten'); b.hidden = k.zonderMic; }
  }
  const link = () => `${location.href.split('#')[0]}#live-${K.id}`;
  $('lNodig').onclick = async () => {
    const text = `Doe je mee met een live duel? ${OEF[K.oef].naam} ${modusTekst(K.m)}, en we kunnen praten.`;
    if (navigator.share) { try { await navigator.share({ text, url: link() }); return; } catch (e) { if (e.name === 'AbortError') return; } }
    if (!K) return; $('liveTekst').value = link(); $('liveDeel').hidden = false; $('lNodig').hidden = true;
  };
  $('liveKopie').onclick = async () => { try { await navigator.clipboard.writeText($('liveTekst').value); $('liveKopie').textContent = 'Gekopieerd'; } catch { $('liveTekst').select(); } };
  $('lKlaar').onclick = () => begin(false);
  $('lStil').onclick = $('stil').onclick = () => { K.stil = !K.stil; K.mic.getAudioTracks().forEach(t => t.enabled = !K.stil); stuur({ k: 'stil', v: K.stil }); toonLobby(); };
  function ophangen() {
    const k = K; if (!k) return; stuur({ k: 'dag' }); K = null; if (S?.live) ruimOp();
    clearInterval(k.iv); clearInterval(k.vuIv); clearTimeout(k.wacht); k.mic.getTracks().forEach(t => t.stop()); k.slot?.release?.().catch?.(() => { }); $('stem').srcObject = null;
    k.meterIk?.b.disconnect(); setTimeout(() => k.peer?.destroy(), 400);
    try { history.replaceState(null, '', location.pathname + location.search); } catch { }
    $('lobby').hidden = true; toon();
  }
  $('lDag').onclick = ophangen; $('nieuwLive').onclick = () => vraag();
  document.addEventListener('visibilitychange', () => { const k = K; if (document.hidden || !k) return; $('stem').play().catch(() => { }); if (k.peer?.disconnected && !k.peer.destroyed) k.peer.reconnect(); navigator.wakeLock?.request('screen').then(l => K === k ? k.slot = l : l.release()).catch(() => { }); });
  const pak = () => { const m = HASH.exec(location.hash); if (m) { naar('duels'); vraag(m[1]); } };
  addEventListener('hashchange', pak); pak();
  return { get k() { return K; }, klaar, inPositie, mislukt, gestopt, ophangen, rep: n => stuur({ k: 'n', n }) };
})();
