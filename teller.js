/* Push-upteller. Krijgt per beeld de lichaamspunten van MediaPipe en telt herhalingen.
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
    glad: 90          // ms, demping van trillingen
  };
  function hoek(a, b, c) {
    const u = a.map((v, i) => v - b[i]), w = c.map((v, i) => v - b[i]);
    const d = u.reduce((s, v, i) => s + v * w[i], 0) / (Math.hypot(...u) * Math.hypot(...w) || 1);
    return Math.acos(Math.max(-1, Math.min(1, d))) * 180 / Math.PI;
  }
  const xyz = p => [p.x, p.y, p.z];

  /* Zet één beeld om in: ellebooghoek, ligt de romp plat, zijn de armen zichtbaar. */
  function meet(l, w, verhouding) {
    if (!l || !w) return null;
    const armen = [];
    for (const s of [11, 12]) {
      const z = Math.min(l[s].visibility, l[s + 2].visibility, l[s + 4].visibility);
      if (z < INST.zicht) continue;
      const plat = p => [p.x * verhouding, p.y];
      const h3 = hoek(xyz(w[s]), xyz(w[s + 2]), xyz(w[s + 4]));
      const h2 = hoek(plat(l[s]), plat(l[s + 2]), plat(l[s + 4]));
      armen.push({ z, h: (h3 + h2) / 2, steunt: l[s + 4].y > l[s].y });
    }
    if (!armen.length) return { zichtbaar: false };
    const som = armen.reduce((t, a) => t + a.z, 0);
    const mid = (a, b) => [0, 1, 2].map(i => (xyz(w[a])[i] + xyz(w[b])[i]) / 2);
    const sch = mid(11, 12), heup = mid(23, 24), romp = heup.map((v, i) => v - sch[i]);
    const kantel = Math.abs(romp[1]) / (Math.hypot(...romp) || 1);
    return {
      zichtbaar: true,
      hoek: armen.reduce((t, a) => t + a.h * a.z, 0) / som,
      kantel,
      inHouding: kantel < INST.kantel && armen.some(a => a.steunt)
    };
  }

  class Teller {
    constructor() { this.reset(); }
    reset() {
      this.aantal = 0; this.fase = 'wacht'; this.h = null; this.t = 0;
      this.top = 0; this.dal = 999; this.sinds = null; this.uit = null; this.laatste = -1e9;
      this.klaar = false;
    }
    /* Geeft {klaar, hoek, rep, ondiep, reden} terug. */
    voeg(m, t) {
      const uitslag = { rep: false, ondiep: false, reden: '' };
      const goed = m && m.zichtbaar && m.inHouding;
      if (!goed) {
        this.uit ??= t;
        if (t - this.uit > 500) { this.sinds = null; this.klaar = false; this.fase = 'wacht'; this.h = null; }
        uitslag.reden = !m || !m.zichtbaar ? 'zoek' : 'staat';
        uitslag.klaar = this.klaar; uitslag.hoek = this.h; return uitslag;
      }
      this.uit = null; this.sinds ??= t;
      const a = this.h === null ? 1 : 1 - Math.exp(-(t - this.t) / INST.glad);
      this.h = this.h === null ? m.hoek : this.h + a * (m.hoek - this.h);
      this.t = t; const h = this.h;
      if (!this.klaar && t - this.sinds >= INST.houding) this.klaar = true;
      if (this.fase === 'wacht') {
        if (this.klaar && h > INST.hoog) { this.fase = 'omlaag'; this.top = h; this.dal = h; }
      } else if (this.fase === 'omlaag') {
        if (h > this.top) { this.top = h; this.dal = h; }
        this.dal = Math.min(this.dal, h);
        if (h < INST.laag && this.top - h > INST.zwaai) this.fase = 'omhoog';
        else if (this.top - this.dal > 15 && h > this.dal + 12 && h > INST.hoog) { uitslag.ondiep = true; this.top = h; this.dal = h; }
      } else {
        this.dal = Math.min(this.dal, h);
        if (h > INST.hoog && h - this.dal > INST.zwaai) {
          this.fase = 'omlaag'; this.top = h; this.dal = h;
          if (t - this.laatste >= INST.minTijd) { this.aantal++; this.laatste = t; uitslag.rep = true; }
        }
      }
      uitslag.klaar = this.klaar; uitslag.hoek = h; return uitslag;
    }
  }
  root.Opdruk = { Teller, meet, INST };
})(typeof window === 'undefined' ? globalThis : window);
