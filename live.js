/* Live duel: twee telefoons rechtstreeks verbonden (WebRTC via PeerJS), met beeld, spraak en elkaars stand.
   De maker (host) heeft een willekeurige code in de link; wie de link heeft kan meedoen, met hoogstens twee tegelijk.
   Berichten: hoi, regels, voorstel (keuze van de gast), klaar, positie, start, af, n, eind, stil, cam, p/q (hartslag), dag, vol. */
const Live = (() => {
  const TIJDEN = MODI.slice(1), HASH = /^#live-([a-z0-9]{20})(?:-([usp])(30|60|120)-([nh])-([A-Za-z0-9]{0,160}))?$/, LETTER = { u: 'pushup', s: 'squat', p: 'pullup' };
  let gast = null, voor = null;                    // gast: de uitnodiging waarmee iemand binnenkomt; voor: keuze bij een rematch
  D.kamers ??= {};                                 // code -> {host, naam, t}: zo werkt een rematch met dezelfde vriend zonder nieuwe link
  let K = null;
  const nieuwJij = () => ({ naam: '', binnen: false, klaar: false, positie: false, stil: false, cam: false, n: 0, eind: null });
  const heelGetal = x => Number.isInteger(x) && x >= 0 && x < 1000 ? x : null;
  const wie = () => K.jij.naam || 'je vriend';
  const stuur = d => { try { if (K?.conn?.open) K.conn.send(d); } catch { } };
  const laadPeer = () => window.Peer ? Promise.resolve() : new Promise((ok, nee) => { const s = document.createElement('script'); s.src = 'lib/peerjs.min.js'; s.onload = ok; s.onerror = () => { s.remove(); nee(new Error('peer')); }; document.head.append(s); });

  /* ---------- binnenkomen ---------- */
  /* Wie een link opent, ziet alleen de uitnodiging en niet de rest van de app. */
  function uitnodiging(g, na) {
    gast = g; $('thuis').hidden = $('balk').hidden = true; $('uitnodiging').hidden = false;
    $('iKop').textContent = na ? 'Duel afgelopen' : g.naam ? `${g.naam} daagt je uit` : 'Je bent uitgedaagd';
    $('iTekst').textContent = na ? (g.naam ? `Je speelde tegen ${g.naam}.` : '') : `Live duel${g.oef ? `: ${OEF[g.oef].veel} ${modusTekst(g.m)}` : ''}`;
    $('iAtleet').dataset.o = g.oef || 'pushup'; $('iForm').hidden = !!na; $('iNa').hidden = !na; $('iNaam').value = D.naam; $('uitnodiging').scrollTop = 0;
  }
  $('iForm').onsubmit = e => { e.preventDefault(); $('iNaam').blur(); D.naam = $('iNaam').value.trim().slice(0, 20); $('naam').value = D.naam; bewaar(); if (inClaude) return vraag(); voor = null; microfoon(gast.id); };
  $('iWeer').onclick = () => { voor = { van: gast.naam }; microfoon(gast.id); };
  $('iApp').onclick = () => { gast = null; $('uitnodiging').hidden = true; $('thuis').hidden = $('balk').hidden = false; toon(); };
  function vraag(keus) {
    if (K) return; voor = keus || null;
    if (keus?.kamer && !inClaude) return microfoon(keus.kamer);
    if (inClaude) return open('<h2>Live duel</h2><p>Dit werkt alleen in de echte app. Open in Safari of Chrome: wasek-aldhahb.github.io/opdruk</p><button class="groot" id="velOk">Begrepen</button>', { velOk: () => dicht() });
    open(`<h2>${keus ? 'Rematch' : 'Live duel'}</h2><p>Jullie zien en horen elkaar terwijl je traint. Je telefoon vraagt zo om je camera en microfoon.</p>
      <label class="veld"><span>Je naam</span><input id="velNaam" maxlength="20" autocomplete="nickname" enterkeyhint="done" value="${esc(D.naam)}"></label>
      <button class="groot" id="velJa">Maak het duel</button><p class="klein">Er wordt niets opgenomen. De verbinding wordt gelegd via PeerJS, een openbare dienst.</p>`,
      { velJa: () => { D.naam = $('velNaam').value.trim().slice(0, 20); $('naam').value = D.naam; bewaar(); dicht(true); microfoon(); } });
  }
  const GELUIDEIS = { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, BEELDEIS = { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 } };
  const haal = eis => navigator.mediaDevices?.getUserMedia ? navigator.mediaDevices.getUserMedia(eis) : Promise.reject();
  async function microfoon(id) {
    wekGeluid();
    try { start(id, await haal({ video: BEELDEIS, audio: GELUIDEIS })); } catch {
      open('<h2>Camera of microfoon staat uit</h2><p>Sta ze allebei toe in de instellingen van je browser. Zonder camera kan de ander je niet zien en telt de app niet mee.</p><button class="groot" id="velWeer">Probeer opnieuw</button><button class="stil" id="velZonder">Alleen meekijken en praten</button>',
        { velWeer: () => { dicht(true); microfoon(id); }, velZonder: async () => {
          dicht(true); wekGeluid(); let m; try { m = await haal({ audio: GELUIDEIS }); } catch { }
          const zonderMic = !m, stroom = m || new MediaStream();
          if (zonderMic) ac?.createMediaStreamDestination().stream.getTracks().forEach(t => stroom.addTrack(t));
          /* Een leeg beeldspoor, anders kan de ander zijn beeld niet terugsturen. */
          const c = document.createElement('canvas'); c.width = c.height = 16; c.getContext('2d').fillRect(0, 0, 16, 16); c.captureStream?.(1).getTracks().forEach(t => stroom.addTrack(t));
          start(id, stroom, zonderMic, true);
        } });
    }
  }
  function start(id, mic, zonderMic, zonderCam) {
    if (K) return mic.getTracks().forEach(t => t.stop());
    const host = !id || !!D.kamers[id]?.host; id ??= [...crypto.getRandomValues(new Uint8Array(20))].map(b => (b % 36).toString(36)).join('');
    const k = K = { host, id, mic, zonderMic, zonderCam, cam: !zonderCam, zien: !zonderCam, stil: !!zonderMic, oef: voor?.oef || (!host && gast?.oef) || D.oef, m: voor?.m || (!host && gast?.m) || D.modus || 30, jij: nieuwJij(), klaar: false, positie: false, ronde: false, mijn: null, rtt: 0, melding: '', weg: voor?.van || '', gespeeld: false };
    if (host) duel = null;
    $('lobby').hidden = false; $('liveDeel').hidden = true;
    navigator.wakeLock?.request('screen').then(l => K === k ? k.slot = l : l.release()).catch(() => { });
    k.meterIk = meter(mic); k.iv = setInterval(tik, 1000); k.vuIv = setInterval(vu, 120); k.tik = Date.now();
    if (k.cam) speel($('lCamIk'), mic); toonLobby(); verbinding(k);
  }

  const speel = (v, s) => { if (v.srcObject !== s) v.srcObject = s; if (s) v.play().catch(() => { }); };
  const beeldSpoor = k => k.mic.getVideoTracks()[0];
  const zender = (k, soort) => k.gesprek?.peerConnection?.getSenders().find(x => x.soort === soort || x.track?.kind === soort);
  /* Eigen beeld wel of niet versturen; de camera blijft aan om te tellen. */
  function stuurBeeld() { const k = K, z = zender(k, 'video'); if (z) { z.soort = 'video'; z.replaceTrack(k.zien || k.zonderCam ? beeldSpoor(k) : null).catch(() => { }); } stuur({ k: 'cam', v: k.zien }); }
  async function herstel(k) {                       // na de achtergrond kan de telefoon camera of microfoon gestopt hebben
    if (k.zonderCam || k.mic.getTracks().every(t => t.readyState === 'live')) return;
    try {
      const n = await haal({ video: BEELDEIS, audio: GELUIDEIS }); if (K !== k) return n.getTracks().forEach(t => t.stop());
      const oud = k.mic; k.mic = n; oud.getTracks().forEach(t => t.stop()); n.getAudioTracks().forEach(t => t.enabled = !k.stil);
      zender(k, 'audio')?.replaceTrack(n.getAudioTracks()[0]); stuurBeeld(); speel($('lCamIk'), n); toonNa(); if (S?.live) speel($('beeld'), n); k.meterIk?.b.disconnect(); k.meterIk = meter(n);
    } catch { }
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
      if (e.type === 'peer-unavailable') { k.poging = Date.now() - 7000; k.melding = k.weg ? '' : 'De ander is er nog niet. Ik blijf proberen.'; }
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
      k.gehoord = Date.now(); hoi(); stuur({ k: 'stil', v: k.stil }); stuur({ k: 'cam', v: k.zien });
      if (!k.host) hoor(k.peer.call('opdruk-' + k.id, k.mic));
    });
    c.on('data', d => { if (K === k && k.conn === c && d && typeof d === 'object') { k.gehoord = Date.now(); ontvang(d); } });
    c.on('close', () => { if (K === k && k.conn === c) kwijt(); });
  }
  function hoor(g) {
    const k = K; if (!g) return; if (k.gesprek && k.gesprek !== g) k.gesprek.close(); k.gesprek = g;
    g.on('stream', s => { if (K !== k || k.gesprek !== g || $('stem').srcObject === s) return; const a = $('stem'); a.srcObject = s; a.play().catch(() => addEventListener('pointerdown', () => a.play().catch(() => { }), { once: true })); k.meterJij = meter(s); speel($('lCamJij'), s); speel($('ander'), s); toonNa(); stuurBeeld(); });
  }
  const hoi = () => stuur({ k: 'hoi', naam: D.naam || 'Je vriend', oef: K.oef, m: K.m });
  function tik() {
    const k = K, nu = Date.now(); if (!k) return;
    if (nu - k.tik > 4000) k.gehoord = nu;            // de app stond stil op de achtergrond
    k.tik = nu; stuur({ k: 'p', t: nu });
    if (k.jij.binnen && nu - k.gehoord > 9000) kwijt();
    if (!k.host && !k.jij.binnen && k.aan && nu - (k.poging || 0) > 10000) bel();
  }
  function kwijt(tekst) {
    const k = K, was = k.jij.binnen, naam = k.jij.naam, eind = k.jij.eind; k.jij = { ...nieuwJij(), eind };
    try { k.conn?.close(); k.gesprek?.close(); } catch { } k.conn = k.gesprek = null; k.poging = Date.now() - 7000; $('stem').srcObject = $('lCamJij').srcObject = $('ander').srcObject = null; k.meterJij = null;
    if (was) { k.weg = naam; k.melding = tekst || `${naam} is even weg. Ik probeer opnieuw te verbinden.`; if (S?.live) { $('tegen').textContent = `${naam} is weg`; } }
    if (S?.live && S.fase === 'wacht') S.fase = 'zoek';
    if (k.mijn !== null) afronden(); toonLobby();
  }
  function ontvang(d) {
    const k = K, j = k.jij;
    switch (d.k) {
      case 'p': stuur({ k: 'q', t: d.t }); break;
      case 'q': { const r = Date.now() - d.t; if (r >= 0 && r < 3000) k.rtt = r; break; }
      case 'hoi': j.naam = String(d.naam ?? '').trim().slice(0, 20) || 'Je vriend'; if (!j.binnen) piep(990, .2); j.binnen = true; k.melding = ''; onthoud(k); regels(d);
        stuur({ k: 'klaar', v: k.klaar }); if (k.ronde) stuur(k.mijn === null ? { k: 'n', n: S?.n || 0 } : { k: 'eind', n: k.mijn }); else if (S?.live && S.fase === 'wacht') inPositie(); stand(); break;
      case 'regels': regels(d); break;
      case 'voorstel': if (k.host && !k.klaar && !j.klaar && !k.ronde && Object.hasOwn(OEF, d.oef) && TIJDEN.some(x => x[0] === d.m)) { k.oef = d.oef; k.m = d.m; } stuur({ k: 'regels', oef: k.oef, m: k.m }); break;
      case 'klaar': j.klaar = !!d.v; j.positie = false; if (S?.live && S.fase === 'wacht') wachtHint(); break;
      case 'positie': j.positie = true; probeer(); break;
      case 'start': if (!k.host) { if (S?.live && S.fase === 'wacht') begint(); else stuur({ k: 'af' }); } break;
      case 'af': if (k.ronde) { k.ronde = false; k.mijn = null; j.klaar = j.positie = false; if (S?.live) { S.fase = 'zoek'; S.n = 0; $('teller').textContent = ''; } } break;
      case 'n': { const n = heelGetal(d.n); if (n !== null) { j.n = n; stand(); toonNa(); } return; }
      case 'eind': { const n = heelGetal(d.n); if (n === null || !k.ronde) break; j.n = j.eind = n; j.klaar = j.positie = false; stand(); afronden(); break; }
      case 'stil': j.stil = !!d.v; break;
      case 'cam': j.cam = !!d.v; break;
      case 'dag': kwijt(`${j.naam || 'De ander'} heeft opgehangen.`); return;
      case 'vol': k.melding = 'Er doen al twee mensen mee.'; k.poging = Date.now(); break;
    }
    toonLobby();
  }
  function onthoud(k) {
    D.kamers[k.id] = { host: k.host ? 1 : 0, naam: k.jij.naam, t: Date.now() };
    const oud = Object.entries(D.kamers).sort((a, b) => b[1].t - a[1].t).slice(60); for (const [id] of oud) delete D.kamers[id];
    bewaar();
  }
  function regels(d) {
    if (K.host || K.ronde || !Object.hasOwn(OEF, d.oef) || !TIJDEN.some(x => x[0] === d.m) || (d.oef === K.oef && d.m === K.m)) return;
    K.oef = d.oef; K.m = d.m; if (S?.live) { ruimOp(); K.klaar = K.positie = false; stuur({ k: 'klaar', v: false }); }
  }

  /* ---------- napraten: na de ronde blijven jullie elkaar zien en horen ---------- */
  function openNa(uit) { K.na = { ...uit }; $('na').hidden = false; toonNa(); }
  function sluitNa() { if (K) K.na = null; $('na').hidden = true; $('naJij').srcObject = $('naIk').srcObject = null; }
  function toonNa() {
    const k = K, u = k?.na; if (!u) return; const j = k.jij, bezig = k.mijn !== null, van = j.naam || k.weg || 'Je vriend';
    const nu = `${OEF[k.oef].naam} ${modusTekst(k.m)}`, anders = !bezig && (k.oef !== u.o || k.m !== u.m);
    $('naTitel').textContent = !j.binnen ? k.melding || `${van} is weg` : bezig ? `${van} is nog bezig` : j.klaar ? `${van} wil een rematch` : u.kop;
    $('naTekst').textContent = anders ? `Volgende: ${nu.toLowerCase()}` : !bezig && u.kop && (!j.binnen || j.klaar) ? u.kop : nu;
    $('naNaamJij').textContent = van; $('naNaamIk').textContent = D.naam || 'Jij'; $('naNJij').textContent = bezig ? j.n : u.hun ?? ''; $('naNIk').textContent = u.n;
    $('na').classList.toggle('winst', !bezig && !!u.winst);
    $('naWeer').classList.toggle('roept', j.klaar && !bezig); $('naWeer').lastElementChild.textContent = j.klaar && !bezig ? 'Doe mee' : 'Rematch'; $('naWeer').disabled = $('naOef').disabled = bezig;
    speel($('naJij'), $('ander').srcObject); speel($('naIk'), k.zonderCam ? null : k.mic); $('naJij').hidden = !j.cam; $('naIk').hidden = !k.zien;
    $('naBoven').classList.toggle('leeg', !j.binnen);
  }
  $('naWeer').onclick = () => { const mee = K.jij.binnen; sluitNa(); toonLobby(); if (mee) begin(false); };
  $('naOef').onclick = () => { sluitNa(); toonLobby(); };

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
    K.mijn = s.n; stuur({ k: 'eind', n: s.n }); toon(); openNa({ n: s.n, m: s.m, o: s.o }); toonLobby(); afronden();
  }
  function afronden(nu) {
    const k = K; if (k.mijn === null) return; clearTimeout(k.wacht);
    if (k.jij.eind === null && !nu) { if (!k.jij.binnen) k.wacht = setTimeout(() => { if (K === k) afronden(true); }, 7000); return; }
    const n = k.mijn, hun = k.jij.eind, van = k.jij.naam || k.weg || 'Je vriend', d = hun === null || (!n && !hun) ? null : { live: 1, kamer: k.id, van, n: hun, m: k.m, o: k.oef };
    k.ronde = false; k.mijn = null; k.jij.eind = null;
    const u = k.na || {}; u.hun = hun; if (!d && !n) { u.kop = 'Niemand telde een herhaling'; return toonLobby(); }
    if (d) { noteerDuel(d, n); k.gespeeld = true; }
    u.kop = kopVan(n, d, k.vorig || 0); u.winst = d ? n > d.n : n > (k.vorig || 0); piep(1320, .4); if (u.winst) snippers(); toon(); toonLobby();
  }

  /* ---------- lobby ---------- */
  function meter(stroom) {
    try { if (!ac || !stroom.getAudioTracks().length) return null; const a = ac.createAnalyser(); a.fftSize = 256; const b = ac.createMediaStreamSource(stroom); b.connect(a); const v = new Uint8Array(256); return Object.assign(() => { a.getByteTimeDomainData(v); let m = 0; for (const x of v) m = Math.max(m, Math.abs(x - 128)); return Math.min(1, m / 50); }, { b }); } catch { return null; }
  }
  function vu() { if ($('lobby').hidden) return; $('lIk').style.setProperty('--v', K.stil ? 0 : K.meterIk?.() || 0); $('lJij').style.setProperty('--v', K.jij.stil ? 0 : K.meterJij?.() || 0); }
  function toonLobby() {
    const k = K; if (!k) return; const j = k.jij, vast = k.klaar || j.klaar || k.ronde;
    $('lobby').dataset.o = k.oef;
    for (const a of document.querySelectorAll('.tegel .atleet')) a.dataset.o = k.oef;
    $('lCamIk').hidden = !k.zien; $('lCamJij').hidden = $('ander').hidden = !j.cam;
    for (const b of [$('lCam'), $('naCam')]) { b.hidden = !!k.zonderCam; b.classList.toggle('uit', !k.zien); b.setAttribute('aria-pressed', !k.zien); b.setAttribute('aria-label', k.zien ? 'Mijn beeld verbergen' : 'Mijn beeld laten zien'); }
    $('lRegels').textContent = k.host || j.binnen || k.weg ? `${OEF[k.oef].naam} ${modusTekst(k.m)}` : 'Verbinden met je vriend';
    $('lKies').hidden = vast || !(k.host || j.binnen);
    { const zet = o => { if (k !== K) return; Object.assign(k, o); stuur({ k: k.host ? 'regels' : 'voorstel', oef: k.oef, m: k.m }); toonLobby(); }; keuze($('lOef'), oefKeuze, k.oef, oef => zet({ oef })); keuze($('lTijd'), TIJDEN, k.m, m => zet({ m })); }
    $('lNaamIk').textContent = D.naam || 'Jij'; $('lNaamJij').textContent = j.binnen ? j.naam : k.weg ? k.weg : k.host ? 'Nog niemand' : 'Je vriend';
    $('lStatIk').textContent = k.stil ? 'Microfoon uit' : 'Je bent er';
    $('lStatJij').textContent = !j.binnen ? 'Nog niet binnen' : k.ronde && k.mijn !== null ? `Bezig, ${j.n}` : j.klaar ? 'Staat klaar' : j.stil ? 'Microfoon uit' : 'Binnen';
    $('lJij').classList.toggle('leeg', !j.binnen); $('lJij').classList.toggle('klaar', j.klaar);
    $('lMeld').textContent = k.melding || (k.mijn !== null ? `Wacht op de score van ${wie()}` : !j.binnen ? (k.weg ? `Wacht op ${k.weg}. Vraag ${k.weg} om ook op Rematch te tikken.` : k.host ? (k.aan ? 'Stuur de link naar één persoon. Hou dit scherm open.' : 'Duel klaarzetten') : 'Even geduld') : j.klaar ? `${j.naam} wacht op jou.` : 'Zet je telefoon neer en druk allebei op Klaar.');
    $('lNodig').textContent = k.weg ? 'Stuur een seintje' : 'Stuur de link'; $('lNodig').hidden = !(k.host || k.weg) || j.binnen; $('lNodig').disabled = !k.aan; if (j.binnen) $('liveDeel').hidden = true;
    $('lKlaar').hidden = !j.binnen || k.mijn !== null;
    for (const b of [$('lStil'), $('stil'), $('naStil')]) { b.classList.toggle('uit', k.stil); b.setAttribute('aria-pressed', k.stil); b.setAttribute('aria-label', k.stil ? 'Microfoon aanzetten' : 'Microfoon uitzetten'); b.hidden = k.zonderMic; }
    toonNa();
  }
  const link = () => `${location.href.split('#')[0]}#live-${K.id}-${{ squat: 's', pullup: 'p' }[K.oef] || 'u'}${K.m}-${naamCode(D.naam)}`;
  $('lNodig').onclick = async () => {
    const text = K.weg ? `Rematch? ${OEF[K.oef].naam} ${modusTekst(K.m)}. Tik op de link, ik zit klaar.` : `Doe je mee met een live duel? ${OEF[K.oef].naam} ${modusTekst(K.m)}, we zien en horen elkaar.`;
    if (navigator.share) { try { await navigator.share({ text, url: link() }); return; } catch (e) { if (e.name === 'AbortError') return; } }
    if (!K) return; $('liveTekst').value = link(); $('liveDeel').hidden = false; $('lNodig').hidden = true;
  };
  $('liveKopie').onclick = async () => { try { await navigator.clipboard.writeText($('liveTekst').value); $('liveKopie').textContent = 'Gekopieerd'; } catch { $('liveTekst').select(); } };
  $('lKlaar').onclick = () => begin(false);
  $('lStil').onclick = $('stil').onclick = $('naStil').onclick = () => { K.stil = !K.stil; K.mic.getAudioTracks().forEach(t => t.enabled = !K.stil); stuur({ k: 'stil', v: K.stil }); toonLobby(); };
  $('lCam').onclick = $('naCam').onclick = () => { K.zien = !K.zien; stuurBeeld(); toonLobby(); };
  function ophangen() {
    const k = K; if (!k) return; stuur({ k: 'dag' }); sluitNa(); K = null; if (S?.live) ruimOp();
    clearInterval(k.iv); clearInterval(k.vuIv); clearTimeout(k.wacht); k.mic.getTracks().forEach(t => t.stop()); k.slot?.release?.().catch?.(() => { }); for (const x of ['stem', 'lCamIk', 'lCamJij', 'ander']) $(x).srcObject = null;
    k.meterIk?.b.disconnect(); setTimeout(() => k.peer?.destroy(), 400);
    try { history.replaceState(null, '', location.pathname + location.search); } catch { }
    $('lobby').hidden = true; toon(); const van = k.jij.naam || k.weg;
    if (gast) uitnodiging({ ...gast, oef: k.oef, m: k.m, naam: van || gast.naam }, true);
    else if (k.gespeeld) open(`<h2>Duel afgelopen</h2><p>Later nog een keer tegen ${esc(van)}? Tik allebei op Rematch, een nieuwe link is niet nodig. Je vindt de knop ook bij Duels, onder de naam.</p><button class="groot" id="velWeer">Rematch</button><button class="stil" id="velOk">Klaar</button>`,
      { velWeer: () => { dicht(true); vraag({ oef: k.oef, m: k.m, kamer: k.id, van }); }, velOk: () => dicht() });
  }
  $('lDag').onclick = $('naDag').onclick = ophangen; $('nieuwLive').onclick = () => vraag();
  document.addEventListener('visibilitychange', () => { const k = K; if (document.hidden || !k) return; for (const x of ['stem', 'lCamIk', 'lCamJij', 'ander', 'naIk', 'naJij']) if ($(x).srcObject) $(x).play().catch(() => { }); herstel(k); if (k.peer?.disconnected && !k.peer.destroyed) k.peer.reconnect(); navigator.wakeLock?.request('screen').then(l => K === k ? k.slot = l : l.release()).catch(() => { }); });
  const pak = () => { const m = HASH.exec(location.hash); if (!m || K) return;
    if (D.kamers[m[1]]?.host) return vraag({ oef: LETTER[m[2]], m: +m[3] || 0, kamer: m[1], van: D.kamers[m[1]].naam });   // je eigen link: jij bent weer de maker
    uitnodiging({ id: m[1], oef: LETTER[m[2]], m: +m[3] || 0, naam: m[4] ? leesNaam(m[4], m[5]) : '' }); };
  addEventListener('hashchange', pak); pak();
  return { get k() { return K; }, vraag, klaar, inPositie, mislukt, gestopt, ophangen, rep: n => stuur({ k: 'n', n }) };
})();
