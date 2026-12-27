/* Teller voor push-ups, squats en pull-ups. Krijgt per beeld de lichaamspunten van MediaPipe en telt herhalingen.
   Geen DOM, geen camera: daardoor los te testen op opgenomen clips. */
(function (root) {
  const INST = {
    laag: 130,        // elleboog moet hieronder komen (graden)
    hoog: 142,        // en daarna weer hierboven
    zwaai: 24,        // minimale beweging tussen hoogste en laagste punt
    minTijd: 450,     // ms tussen twee herhalingen
    zicht: 0.5,       // hoe zeker het model van een arm moet zijn
    kantel: 0.78,     // 0 = romp ligt plat, 1 = romp staat rechtop
    houding: 350,     // ms in push-uphouding voordat er geteld wordt
    glad: 90,         // ms, demping van trillingen
    /* Van dichtbij of schuin lijkt een arm nooit helemaal gestrekt. Dan telt hoe ver de schouders naar de handen zakken. */
    zak: 0.25,        // deel van de hoogte dat de schouders moeten zakken
    terug: 0.7,       // deel daarvan dat ze weer omhoog moeten
    buig: 10          // graden die de elleboog daarbij minstens buigt
  };
  /* Zelfde namen, andere grenzen. bij: 'laag' telt zodra het diepste punt er is (kin bij de stang). */
  const OEF = {
    pushup: INST,
    squat: { laag: 140, hoog: 155, zwaai: 20, minTijd: 600, zicht: 0.5, kantel: 0.6, houding: 350, glad: 90 },
    pullup: { laag: 100, hoog: 130, zwaai: 35, minTijd: 700, zicht: 0.4, houding: 350, glad: 70, bij: 'laag' }
  };
  function hoek(a, b, c) {
    const u = a.map((v, i) => v - b[i]), w = c.map((v, i) => v - b[i]);
    const d = u.reduce((s, v, i) => s + v * w[i], 0) / (Math.hypot(...u) * Math.hypot(...w) || 1);
    return Math.acos(Math.max(-1, Math.min(1, d))) * 180 / Math.PI;
  }
  const xyz = p => [p.x, p.y, p.z];

  const midden = (w, a, b) => [0, 1, 2].map(i => (xyz(w[a])[i] + xyz(w[b])[i]) / 2);
  /* Squat: kniehoek samen met hoe ver de heup naar de knie zakt. Het minst gebogen been telt, dus een knie heffen telt niet. */
  function meetSquat(l, w, verhouding) {
    const I = OEF.squat, plat = p => [p.x * verhouding, p.y], benen = [];
    for (const h of [23, 24]) {
      if (Math.min(l[h].visibility, l[h + 2].visibility, l[h + 4].visibility) < I.zicht) return { zichtbaar: false };
      const kuit = l[h + 4].y - l[h + 2].y, zak = Math.max(-20, Math.min(110, (l[h + 2].y - l[h].y) / (kuit || 1) * 100));
      const knie = (hoek(xyz(w[h]), xyz(w[h + 2]), xyz(w[h + 4])) + hoek(plat(l[h]), plat(l[h + 2]), plat(l[h + 4]))) / 2;
      benen.push({ h: (knie + 60 + zak) / 2, kuit });
    }
    const sch = midden(w, 11, 12), heup = midden(w, 23, 24), romp = heup.map((v, i) => v - sch[i]);
    const hoog = Math.abs(l[23].y + l[24].y - l[11].y - l[12].y) / 2;
    return { zichtbaar: true, hoek: Math.max(benen[0].h, benen[1].h),
      inHouding: romp[1] / (Math.hypot(...romp) || 1) > I.kantel && benen.every(b => b.kuit > hoog * .3) };
  }
  /* Pull-up: ellebooghoek, alleen zolang de handen boven de schouders blijven. */
  function meetPullup(l, w, verhouding) {
    const I = OEF.pullup, plat = p => [p.x * verhouding, p.y], armen = [];
    const romp = Math.hypot((l[11].x + l[12].x - l[23].x - l[24].x) * verhouding, l[11].y + l[12].y - l[23].y - l[24].y) / 2;
    for (const s of [11, 12]) {
      const z = Math.min(l[s].visibility, l[s + 2].visibility, l[s + 4].visibility);
      if (z < I.zicht) continue;
      armen.push({ z, h: (hoek(xyz(w[s]), xyz(w[s + 2]), xyz(w[s + 4])) + hoek(plat(l[s]), plat(l[s + 2]), plat(l[s + 4]))) / 2, op: l[s].y - l[s + 4].y > -.15 * romp });
    }
    if (!armen.length) return { zichtbaar: false };
    return { zichtbaar: true, hoek: armen.reduce((t, a) => t + a.h * a.z, 0) / armen.reduce((t, a) => t + a.z, 0), inHouding: armen.every(a => a.op) };
  }

  /* Zet één beeld om in: ellebooghoek, ligt de romp plat, zijn de armen zichtbaar. */
  function meet(l, w, verhouding, oef) {
    if (!l || !w) return null;
    if (oef === 'squat') return meetSquat(l, w, verhouding);
    if (oef === 'pullup') return meetPullup(l, w, verhouding);
    const armen = [];
    for (const s of [11, 12]) {
      const z = Math.min(l[s].visibility, l[s + 2].visibility, l[s + 4].visibility);
      if (z < INST.zicht) continue;
      const plat = p => [p.x * verhouding, p.y];
      const h3 = hoek(xyz(w[s]), xyz(w[s + 2]), xyz(w[s + 4]));
      const h2 = hoek(plat(l[s]), plat(l[s + 2]), plat(l[s + 4]));
      armen.push({ z, h: (h3 + h2) / 2, steunt: l[s + 4].y > l[s].y, op: l[s + 4].y - l[s].y });
    }
    if (!armen.length) return { zichtbaar: false };
    const som = armen.reduce((t, a) => t + a.z, 0);
    const mid = (a, b) => [0, 1, 2].map(i => (xyz(w[a])[i] + xyz(w[b])[i]) / 2);
    const sch = mid(11, 12), heup = mid(23, 24), romp = heup.map((v, i) => v - sch[i]);
    const kantel = Math.abs(romp[1]) / (Math.hypot(...romp) || 1);
    return {
      zichtbaar: true,
      hoek: armen.reduce((t, a) => t + a.h * a.z, 0) / som,
      hoogte: armen.reduce((t, a) => t + a.op * a.z, 0) / som,
      kantel,
      inHouding: kantel < INST.kantel && armen.some(a => a.steunt)
    };
  }

  class Teller {
    constructor(oef = 'pushup') { this.inst = OEF[oef]; this.reset(); }
    reset() {
      this.aantal = 0; this.fase = 'wacht'; this.h = null; this.t = 0;
      this.top = 0; this.dal = 999; this.sinds = null; this.uit = null; this.laatste = -1e9;
      this.klaar = false; this.s = null; this.sTop = 0; this.sDal = 9;
    }
    telMee(t, u) { if (t - this.laatste >= this.inst.minTijd) { this.aantal++; this.laatste = t; u.rep = true; } }
    /* Geeft {klaar, hoek, rep, ondiep, reden} terug. */
    voeg(m, t) {
      const I = this.inst;
      const uitslag = { rep: false, ondiep: false, reden: '' };
      const goed = m && m.zichtbaar && m.inHouding;
      if (!goed) {
        this.uit ??= t;
        if (t - this.uit > 500) { this.sinds = null; this.klaar = false; this.fase = 'wacht'; this.h = this.s = null; }
        uitslag.reden = !m || !m.zichtbaar ? 'zoek' : 'staat';
        uitslag.klaar = this.klaar; uitslag.hoek = this.h; return uitslag;
      }
      this.uit = null; this.sinds ??= t;
      const a = this.h === null ? 1 : 1 - Math.exp(-(t - this.t) / I.glad);
      this.h = this.h === null ? m.hoek : this.h + a * (m.hoek - this.h);
      if (m.hoogte !== undefined) this.s = this.s === null ? m.hoogte : this.s + a * (m.hoogte - this.s);
      this.t = t; const h = this.h, s = this.s, S = I.zak && s !== null;
      if (!this.klaar && t - this.sinds >= I.houding) this.klaar = true;
      if (this.fase === 'wacht') {
        if (this.klaar && (S || h > I.hoog)) { this.fase = 'omlaag'; this.top = this.dal = h; this.sTop = this.sDal = s; }
      } else if (this.fase === 'omlaag') {
        if (h > this.top) { this.top = h; this.dal = h; }
        this.dal = Math.min(this.dal, h); if (S) { this.sTop = Math.max(this.sTop, s); this.sDal = s; }
        const gezakt = S && this.sTop > 0.04 && this.sTop - s > this.sTop * I.zak && this.top - h > I.buig;
        if ((h < I.laag && this.top - h > I.zwaai) || gezakt) { this.fase = 'omhoog'; if (I.bij === 'laag') this.telMee(t, uitslag); }
        else if (this.top - this.dal > 15 && h > this.dal + 12 && h > I.hoog) { uitslag.ondiep = true; this.top = h; this.dal = h; }
      } else {
        this.dal = Math.min(this.dal, h); if (S) this.sDal = Math.min(this.sDal, s);
        const diep = this.sTop - this.sDal, op = S && diep > this.sTop * I.zak && s - this.sDal > diep * I.terug && h - this.dal > I.buig;
        if ((h > I.hoog && h - this.dal > I.zwaai) || op) {
          this.fase = 'omlaag'; this.top = h; this.dal = h; this.sTop = this.sDal = s;
          if (I.bij !== 'laag') this.telMee(t, uitslag);
        }
      }
      uitslag.klaar = this.klaar; uitslag.hoek = h; return uitslag;
    }
  }
  root.Opdruk = { Teller, meet, INST, OEF };
})(typeof window === 'undefined' ? globalThis : window);
