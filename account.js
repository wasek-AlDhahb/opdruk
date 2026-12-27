/* Account: e-mail en wachtwoord via Supabase. Alles blijft ook op het toestel staan; met een account komt er een kopie online,
   die andere gebruikers niet kunnen lezen (rijbeveiliging in supabase.sql). De sleutel hieronder is de openbare. */
const Account = (() => {
  const { url: BASIS, sleutel: PUBLIEK } = window.opdrukServer || { url: 'https://vjqqhtshvwafnfiuggdt.supabase.co', sleutel: 'sb_publishable_dWcyTSv1U5zvACYot4157w_D1iPVCmY' };
  const PLEK = 'opdruk-sessie', INSTEL = ['naam', 'geluid', 'modus', 'oef', 'doelen', 'profiel', 'uitleg'];
  let sessie = null, klok, bezig = null, opnieuw = false, status = '';
  try { sessie = JSON.parse(localStorage.getItem(PLEK)); } catch { }
  const onthoudSessie = s => { sessie = s; try { s ? localStorage.setItem(PLEK, JSON.stringify(s)) : localStorage.removeItem(PLEK); } catch { } };

  const FOUTEN = {
    invalid_credentials: 'E-mail of wachtwoord klopt niet.', user_already_exists: 'Er is al een account met dit e-mailadres. Kies Inloggen.', email_exists: 'Er is al een account met dit e-mailadres. Kies Inloggen.',
    weak_password: 'Dit wachtwoord is te makkelijk. Neem een langer wachtwoord.', email_address_invalid: 'Dit e-mailadres klopt niet.', validation_failed: 'Dit e-mailadres klopt niet.',
    email_not_confirmed: 'Bevestig eerst je e-mailadres via de mail die je kreeg.', signup_disabled: 'Nieuwe accounts staan uit.',
    email_address_not_authorized: 'Er kan nog geen bevestigingsmail naar dit adres.', over_email_send_rate_limit: 'Er zijn te veel mails verstuurd. Probeer het over een uur opnieuw.', over_request_rate_limit: 'Te veel pogingen. Wacht een paar minuten.',
    PGRST205: 'De online opslag is nog niet klaar.'
  };
  async function vraag(pad, { lijf, metSessie, ...opties } = {}) {
    let r;
    try { r = await fetch(BASIS + pad, { method: lijf === undefined ? 'GET' : 'POST', ...opties, body: lijf === undefined ? undefined : JSON.stringify(lijf), headers: { apikey: PUBLIEK, 'Content-Type': 'application/json', ...(metSessie && { Authorization: 'Bearer ' + sessie.access_token }), ...opties.headers } }); }
    catch { throw Object.assign(new Error('Geen internet. Probeer het zo opnieuw.'), { net: true }); }
    const t = await r.text(); let j = null; try { j = t ? JSON.parse(t) : null; } catch { }
    if (!r.ok) { const code = j?.error_code || j?.code || ''; throw Object.assign(new Error(FOUTEN[code] || 'Dat lukte niet. Probeer het later opnieuw.'), { code, http: r.status }); }
    return j;
  }
  const bewaarSessie = j => onthoudSessie({ access_token: j.access_token, refresh_token: j.refresh_token, tot: Date.now() + (j.expires_in || 3600) * 1000, id: j.user.id, email: j.user.email });
  async function geldig() {
    if (sessie.tot - Date.now() > 60000) return;
    try { bewaarSessie(await vraag('/auth/v1/token?grant_type=refresh_token', { lijf: { refresh_token: sessie.refresh_token } })); }
    catch (e) { if (!e.net && e.http >= 400 && e.http < 500 && e.http !== 429) { sessie.verlopen = true; onthoudSessie(sessie); } throw e; }
  }

  /* ---------- samenvoegen: niets raakt kwijt als je op twee toestellen traint ---------- */
  const waterSleutel = x => 'w' + x.t + '-' + x.ml;
  const instellingen = d => Object.fromEntries(INSTEL.map(k => [k, d[k]]));
  function samen(hier, daar) {
    if (!daar || typeof daar !== 'object') return hier;
    const gewist = { ...daar.gewist, ...hier.gewist }, lijst = x => Array.isArray(x) ? x : [];
    const een = (a, b, sleutel) => { const m = new Map(); for (const x of [...lijst(b), ...lijst(a)]) if (x && x.t > 0 && !gewist[sleutel(x)]) m.set(sleutel(x), x); return [...m.values()].sort((p, q) => p.t - q.t); };
    const nieuwste = (daar.tInst || 0) > (hier.tInst || 0) ? daar : hier, kamers = { ...daar.kamers };
    for (const [k, v] of Object.entries(hier.kamers || {})) if (!kamers[k] || kamers[k].t < v.t) kamers[k] = v;
    const inst = instellingen(nieuwste); for (const k of INSTEL) if (inst[k] === undefined) inst[k] = hier[k];
    return { ...hier, ...inst, tInst: nieuwste.tInst || 0, gewist, kamers, sets: een(hier.sets, daar.sets, x => 's' + x.id), duels: een(hier.duels, daar.duels, x => 'd' + x.id), water: een(hier.water, daar.water, waterSleutel) };
  }

  /* ---------- gelijk zetten ---------- */
  let vorigInst = JSON.stringify(instellingen(D));
  function gewijzigd() {                             // na elke bewaar()
    const nu = JSON.stringify(instellingen(D)); if (nu !== vorigInst) { vorigInst = nu; D.tInst = Date.now(); schrijf(); }
    if (sessie && !sessie.verlopen) { clearTimeout(klok); klok = setTimeout(gelijk, 2500); }
  }
  const schrijf = () => { try { localStorage.setItem(SLEUTEL, JSON.stringify(D)); } catch { } };
  function gelijk() {
    clearTimeout(klok);
    if (!sessie || sessie.verlopen) return Promise.resolve(false);
    if (bezig) { opnieuw = true; return bezig; }
    return bezig = (async () => {
      try {
        do {
          opnieuw = false; await geldig();
          const wie = sessie.id, r = await vraag('/rest/v1/gegevens?select=data&user_id=eq.' + wie, { metSessie: true });
          if (sessie?.id !== wie) return false;
          const voor = JSON.stringify(D); if (!r[0]) D.tInst = Date.now();   // eerste kopie: deze instellingen gelden
          Object.assign(D, samen(D, r[0]?.data)); vorigInst = JSON.stringify(instellingen(D));
          if (JSON.stringify(D) !== voor) { schrijf(); vulVelden(); if (!S) toon(); }
          await vraag('/rest/v1/gegevens?on_conflict=user_id', { metSessie: true, lijf: { user_id: wie, data: D, bijgewerkt: new Date().toISOString() }, headers: { Prefer: 'resolution=merge-duplicates,return=minimal' } });
        } while (opnieuw);
        status = 'Alles staat online'; return true;
      } catch (e) { status = sessie?.verlopen ? 'Log opnieuw in om verder te bewaren' : e.message; return false; }
      finally { bezig = null; toonKaart(); }
    })();
  }

  /* ---------- schermen ---------- */
  function toonKaart() {
    $('account').hidden = inClaude; $('iAccount').hidden = inClaude || !!sessie;
    $('aTitel').textContent = sessie ? sessie.email : 'Nog geen account';
    $('aTekst').textContent = sessie ? status || 'Bezig met opslaan' : 'Met een account raak je niets kwijt en kun je op een ander toestel verder.';
    $('aMaak').hidden = $('aLogin').hidden = !!sessie && !sessie.verlopen; if (sessie?.verlopen) $('aMaak').hidden = true;
    $('aUit').hidden = $('aWeg').hidden = !sessie;
  }
  function paneel(nieuw, uitnodiging) {
    open(`<h2>Account</h2><div class="keuze" id="acKeuze" role="group" aria-label="Nieuw of bestaand account"></div>
      <form id="acForm"><label class="veld"><span>E-mail</span><input id="acMail" type="email" autocomplete="username" autocapitalize="none" spellcheck="false" required></label>
      <label class="veld"><span>Wachtwoord</span><input id="acWw" type="password" required></label>
      <label class="vink" id="acRegel"><input type="checkbox" id="acOud"><span>Ik ben 16 jaar of ouder en vind het goed dat mijn profiel, sets, water en duels online worden bewaard. Andere gebruikers kunnen ze niet zien.</span></label>
      <p class="mis" id="acFout" role="alert" hidden></p><button class="groot" id="acGa"></button></form>`);
    const zet = n => {
      nieuw = n; keuze($('acKeuze'), [[true, 'Nieuw account'], [false, 'Inloggen']], n, zet);
      $('velKop').textContent = $('acGa').textContent = n ? 'Account maken' : 'Inloggen';
      $('acWw').autocomplete = n ? 'new-password' : 'current-password'; $('acWw').minLength = n ? 8 : 0; $('acRegel').hidden = !n; $('acOud').required = n; $('acFout').hidden = true;
    };
    if (sessie?.verlopen) { $('acMail').value = sessie.email; }
    zet(nieuw);
    $('acForm').onsubmit = async e => {
      e.preventDefault(); const knop = $('acGa'), mis = t => { $('acFout').textContent = t; $('acFout').hidden = false; }; if (knop.disabled) return;
      knop.disabled = true; $('acFout').hidden = true;
      try {
        const lijf = { email: $('acMail').value.trim(), password: $('acWw').value }, j = await vraag(nieuw ? '/auth/v1/signup' : '/auth/v1/token?grant_type=password', { lijf });
        if (!j.access_token) { knop.disabled = false; zet(false); return mis('Je account is gemaakt. Bevestig het via de mail die je kreeg en log daarna in.'); }
        if (D.eigenaar && D.eigenaar !== j.user.id) leeg();       // gegevens van een ander account nooit mengen
        bewaarSessie(j); if (D.eigenaar !== j.user.id) D.tInst = -1;     // op een nieuw toestel winnen de instellingen van het account
        D.eigenaar = j.user.id; schrijf(); status = ''; toonKaart();
        const goed = await gelijk(); if ($('acForm')) dicht();
        if (uitnodiging) $('iApp').click(); toon(); meld(goed ? 'Je bent ingelogd' : `Ingelogd, maar opslaan lukte nog niet. ${status}`);
      } catch (f) { knop.disabled = false; if ($('acFout')) mis(f.message); }
    };
  }
  const LEEG = () => ({ naam: '', geluid: 'piep', modus: 0, oef: 'pushup', sets: [], duels: [], water: [], doelen: { pushup: 30, squat: 30, pullup: 10, water: 2000 }, uitleg: {}, profiel: { geboren: '', gewicht: null, soort: '', keer: null }, kamers: {}, gewist: {}, tInst: 0 });
  function leeg() { for (const k of Object.keys(D)) delete D[k]; Object.assign(D, LEEG()); vorigInst = JSON.stringify(instellingen(D)); schrijf(); vulVelden(); }
  $('aMaak').onclick = () => paneel(true); $('aLogin').onclick = () => paneel(false); $('iAccount').onclick = () => paneel(true, true);
  $('aUit').onclick = () => open('<h2>Uitloggen</h2><p>Je gegevens gaan van dit toestel af. Ze blijven online staan, dus na inloggen zijn ze terug.</p><button class="groot" id="velUit">Uitloggen</button><button class="stil" id="velOk">Annuleer</button>', {
    velOk: () => dicht(), velUit: async () => {
      $('velUit').disabled = true;
      if (!sessie.verlopen && !await gelijk()) { dicht(); return meld('Eerst opslaan lukt nu niet, dus je blijft ingelogd'); }
      if (sessie.verlopen) { dicht(); return meld('Log eerst opnieuw in, anders raak je gegevens kwijt'); }
      vraag('/auth/v1/logout?scope=local', { metSessie: true, lijf: {} }).catch(() => { }); clearTimeout(klok); onthoudSessie(null); leeg(); toonKaart(); dicht(); toon(); meld('Je bent uitgelogd');
    } });
  $('aWeg').onclick = () => open('<h2>Account verwijderen</h2><p>Je account en je online gegevens worden voorgoed gewist. Wat op dit toestel staat, blijft staan.</p><button class="groot gevaar" id="velWeg">Verwijder mijn account</button><button class="stil" id="velOk">Annuleer</button>', {
    velOk: () => dicht(), velWeg: async () => {
      $('velWeg').disabled = true;
      try { clearTimeout(klok); await bezig; await geldig(); await vraag('/rest/v1/rpc/verwijder_account', { metSessie: true, lijf: {} }); clearTimeout(klok); onthoudSessie(null); delete D.eigenaar; schrijf(); toonKaart(); dicht(); meld('Je account is verwijderd'); }
      catch (e) { dicht(); meld(e.message); toonKaart(); }
    } });
  addEventListener('online', gelijk); document.addEventListener('visibilitychange', () => { if (!document.hidden) gelijk(); });
  window.accountGewijzigd = gewijzigd; toonKaart(); if (!inClaude) gelijk();
  return { gewijzigd, waterSleutel, samen, get ingelogd() { return !!sessie; } };
})();
