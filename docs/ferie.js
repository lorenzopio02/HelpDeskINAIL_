"use strict";
/* Ferie e permessi: quanti ne restano e il riepilogo dell'anno. Gemello di ferie.py (PC): stesso calcolo,
   controllato dal test v3/parity_ferie.py.
   Si scrive una volta sola quanti giorni di ferie e quante ore di permesso hai all'anno. Ogni richiesta toglie i suoi
   giorni di lavoro: sabati, domeniche e festivi non contano (feste nazionali, Pasquetta e festa del patrono della sede).
   Un giorno di lavoro vale 8 ore. «Ferie» toglie dalle ferie, «Permesso» dalle ore di permesso; «Malattia», «Visita medica»
   e «Altro» non tolgono niente ma si vedono nel riepilogo. Le richieste «Rifiutata» e quelle cancellate non contano. */
(function () {
  const R = window.REG;
  const GIORNO_MIN = 480, MAX_GIORNI = 400, ANNO_MIN = 1970, ANNO_MAX = 2100;
  const TIPI = ["Ferie", "Permesso", "Malattia", "Visita medica", "Altro"];
  const NOMI = ["Gennaio", "Febbraio", "Marzo", "Aprile", "Maggio", "Giugno", "Luglio", "Agosto", "Settembre", "Ottobre", "Novembre", "Dicembre"];
  const fl = Math.floor;

  /* ---------------- giorni di lavoro ---------------- */
  function pasqua(y) {
    const a = y % 19, b = fl(y / 100), c = y % 100, d = fl(b / 4), e = b % 4, f = fl((b + 8) / 25), g = fl((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30,
      i = fl(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = fl((a + 11 * h + 22 * l) / 451), mo = fl((h + l - 7 * m + 114) / 31), da = ((h + l - 7 * m + 114) % 31) + 1;
    return [mo, da];
  }
  function festiviAnno(y, patrono) {
    const s = new Set(["1-1", "6-1", "25-4", "1-5", "2-6", "15-8", "1-11", "8-12", "25-12", "26-12"].map(x => { const [g, m] = x.split("-"); return m + "-" + g; }));
    if (y >= 2026) s.add("10-4");
    const [pm, pg] = pasqua(y), dt = new Date(Date.UTC(y, pm - 1, pg + 1));
    s.add((dt.getUTCMonth() + 1) + "-" + dt.getUTCDate());
    const gm = R.puliscGm(patrono);
    if (gm) { const [g, m] = gm.split("/").map(Number); s.add(m + "-" + g); }
    return s;                      // chiavi «mese-giorno»
  }
  function dataUtc(iso) {
    const m = typeof iso === "string" ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso) : null;
    if (!m) return null;
    const y = +m[1], mo = +m[2], g = +m[3], d = new Date(Date.UTC(y, mo - 1, g));
    if (d.getUTCFullYear() !== y || d.getUTCMonth() !== mo - 1 || d.getUTCDate() !== g) return null;
    return y >= ANNO_MIN && y <= ANNO_MAX ? d : null;
  }
  const p2 = n => String(n).padStart(2, "0"), iso = d => `${String(d.getUTCFullYear()).padStart(4, "0")}-${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())}`;
  function giorniLavorativi(dal, al, patrono) {
    const a = dataUtc(dal), b0 = dataUtc(al || dal);
    if (!a || !b0 || b0 < a) return [];
    let b = b0;
    if (fl((b - a) / 86400000) >= MAX_GIORNI) b = new Date(a.getTime() + (MAX_GIORNI - 1) * 86400000);
    const cache = {}, out = [];
    for (let d = new Date(a.getTime()); d <= b; d = new Date(d.getTime() + 86400000)) {
      const w = d.getUTCDay();
      if (w === 0 || w === 6) continue;
      const y = d.getUTCFullYear();
      if (!cache[y]) cache[y] = festiviAnno(y, patrono);
      if (!cache[y].has((d.getUTCMonth() + 1) + "-" + d.getUTCDate())) out.push(iso(d));
    }
    return out;
  }
  function minOra(s) {
    const m = typeof s === "string" ? /^(\d{1,2}):(\d{2})$/.exec(s) : null;
    return m ? +m[1] * 60 + +m[2] : null;
  }
  const pocheOre = d => minOra(d.ora_da) !== null && minOra(d.ora_a) !== null;
  /* {"aaaa-mm": minuti} (in Python la chiave è la coppia (anno, mese)) */
  function minutiPerMese(dati, patrono) {
    const dal = dati.dal || "", al = dati.al || dati.dal || "", out = {};
    if (pocheOre(dati)) {
      const g = giorniLavorativi(dal, dal, patrono);
      if (g.length) out[g[0].slice(0, 7)] = Math.min(GIORNO_MIN, Math.max(0, minOra(dati.ora_a) - minOra(dati.ora_da)));
      return out;
    }
    for (const g of giorniLavorativi(dal, al, patrono)) { const k = g.slice(0, 7); out[k] = (out[k] || 0) + GIORNO_MIN; }
    return out;
  }
  function minutiPerAnno(dati, patrono) {
    const out = {};
    for (const [k, v] of Object.entries(minutiPerMese(dati, patrono))) { const y = +k.slice(0, 4); out[y] = (out[y] || 0) + v; }
    return out;
  }
  function vive(righe) {
    const out = [];
    for (const r of Array.isArray(righe) ? righe : []) {
      if (!r || typeof r !== "object" || Array.isArray(r) || r.eliminata) continue;
      const d = r.dati;
      if (d && typeof d === "object" && !Array.isArray(d) && d.stato !== "Rifiutata") out.push(d);
    }
    return out;
  }
  function usato(righe, anno, patrono) {
    const out = {}; for (const t of TIPI) out[t] = 0;
    for (const d of vive(righe)) if (typeof d.tipo === "string" && Object.prototype.hasOwnProperty.call(out, d.tipo)) out[d.tipo] += minutiPerAnno(d, patrono)[anno] || 0;
    return out;
  }

  /* ---------------- come si scrivono i numeri ---------------- */
  function testoOre(m) {
    const neg = m < 0; m = Math.abs(m);
    const h = fl(m / 60), mi = m % 60;
    const t = [h ? h + " h" : "", mi ? mi + " min" : ""].filter(Boolean).join(" ") || "0 h";
    return neg ? "-" + t : t;
  }
  function testoGiorni(m) {
    const neg = m < 0; m = Math.abs(m);
    const g = fl(m / GIORNO_MIN), r = m % GIORNO_MIN, parti = [];
    if (g || !r) parti.push(g + " " + (g === 1 ? "giorno" : "giorni"));
    if (r) parti.push(testoOre(r));
    const t = parti.join(" e ");
    return neg ? "-" + t : t;
  }
  function giorniNum(m) { const g = fl(m / GIORNO_MIN), r = m % GIORNO_MIN; return !r ? String(g) : testoGiorni(m); }
  function totMin(an, k) {
    const c = R.centesimi((an || {})[k]);
    if (!c) return null;
    return fl((c * (k === "ferie_annue" ? GIORNO_MIN : 60) + 50) / 100);
  }
  const mioAn = an => an && typeof an === "object" && !Array.isArray(an) ? an : {};
  const patronoDi = an => ("patrono" in an ? an.patrono : "24/06");
  function rimaste(righe, an, anno) {
    an = mioAn(an);
    const patrono = patronoDi(an), u = usato(righe, anno, patrono);
    const blocco = (k, tipo) => { const tot = totMin(an, k); return { tot, usate: u[tipo], resta: tot === null ? null : tot - u[tipo] }; };
    return { anno, patrono: R.puliscGm(patrono), ferie: blocco("ferie_annue", "Ferie"), permessi: blocco("permessi_ore", "Permesso"),
      malattia: u["Malattia"], visita: u["Visita medica"], altro: u["Altro"] };
  }
  function righeRimaste(r, altre) {
    if (altre === undefined) altre = true;
    const out = [], f = r.ferie, p = r.permessi;
    if (f.tot === null) out.push(`Ferie: scrivi quanti giorni hai all'anno per vedere quanti ne restano (usati: ${testoGiorni(f.usate)}).`);
    else if (f.resta < 0) out.push(`Ferie: hai superato di ${testoGiorni(-f.resta)} il limite di quest'anno (${testoGiorni(f.tot)}).`);
    else out.push(`Ferie rimaste: ${testoGiorni(f.resta)} su ${giorniNum(f.tot)}.`);
    if (p.tot === null) out.push(`Permessi: scrivi quante ore hai all'anno per vedere quante ne restano (usate: ${testoOre(p.usate)}).`);
    else if (p.resta < 0) out.push(`Permessi: hai superato di ${testoOre(-p.resta)} il limite di quest'anno (${testoOre(p.tot)}).`);
    else out.push(`Permessi rimasti: ${testoOre(p.resta)} su ${testoOre(p.tot)}.`);
    if (altre) {
      if (r.malattia) out.push(`Malattia: ${testoGiorni(r.malattia)}.`);
      if (r.visita) out.push(`Visite mediche: ${testoGiorni(r.visita)}.`);
      if (r.altro) out.push(`Altre assenze: ${testoGiorni(r.altro)}.`);
    }
    return out;
  }
  function rigaRimaste(r) {
    const parti = [], f = r.ferie, p = r.permessi;
    if (f.tot !== null) parti.push(f.resta >= 0 ? `ferie rimaste ${giorniNum(f.resta)} su ${giorniNum(f.tot)}` : `ferie finite: ${testoGiorni(-f.resta)} in più`);
    if (p.tot !== null) parti.push(p.resta >= 0 ? `permessi rimasti ${testoOre(p.resta)} su ${testoOre(p.tot)}` : `permessi finiti: ${testoOre(-p.resta)} in più`);
    return parti.join(" · ");
  }

  /* ---------------- riepilogo dell'anno (per il PDF) ---------------- */
  const INTEST_RICHIESTE = ["Mese", "Dal", "Al", "Tipo", "Quando", "Giorni", "Ore", "Stato"], PESI_RICHIESTE = [24, 22, 22, 28, 40, 16, 22, 26];
  const INTEST_MESI = ["Mese", "Ferie", "Permessi", "Malattia", "Visite e altro"], PESI_MESI = [34, 50, 50, 50, 50];
  function cella(m) {
    if (!m) return "—";
    return m >= GIORNO_MIN ? `${testoGiorni(m)} (${testoOre(m)})` : testoOre(m);
  }
  function riepilogoAnno(righe, an, anno) {
    an = mioAn(an);
    const patrono = patronoDi(an);
    const ordine = vive(righe).slice().sort((x, y) => {
      const st = v => (typeof v === "string" ? v : ""), kx = [st(x.dal), st(x.al), st(x.tipo)], ky = [st(y.dal), st(y.al), st(y.tipo)];
      for (let i = 0; i < 3; i++) if (kx[i] !== ky[i]) return kx[i] < ky[i] ? -1 : 1;
      return 0;
    });
    const righe1 = [], mesi = {};
    for (let m = 1; m <= 12; m++) mesi[m] = { "Ferie": 0, "Permesso": 0, "Malattia": 0, "Visita medica": 0, "Altro": 0 };
    for (const d of ordine) {
      const a = dataUtc(d.dal), b = dataUtc(d.al || d.dal);
      if (!a || !b || b < a || !(a.getUTCFullYear() <= anno && anno <= b.getUTCFullYear())) continue;
      const pm = minutiPerMese(d, patrono), nell = {};
      for (const [k, v] of Object.entries(pm)) if (+k.slice(0, 4) === anno) nell[+k.slice(5, 7)] = v;
      const tipo = typeof d.tipo === "string" ? d.tipo : "";
      for (const [m, v] of Object.entries(nell)) if (Object.prototype.hasOwnProperty.call(mesi[m], tipo)) mesi[m][tipo] += v;
      const tot = Object.values(nell).reduce((s, v) => s + v, 0), giorni = pocheOre(d) ? 0 : fl(tot / GIORNO_MIN);
      const m0 = a.getUTCFullYear() === anno ? a.getUTCMonth() + 1 : 1;
      righe1.push([NOMI[m0 - 1], R.dataIt(d.dal), d.al && d.al !== d.dal ? R.dataIt(d.al) : "", tipo, R.assenzaQuando(d), giorni ? String(giorni) : "—",
        tot ? testoOre(tot) : "—", typeof d.stato === "string" ? d.stato : ""]);
    }
    const righe2 = [];
    for (let m = 1; m <= 12; m++) {
      const x = mesi[m];
      if (Object.values(x).some(v => v)) righe2.push([NOMI[m - 1], cella(x["Ferie"]), cella(x["Permesso"]), cella(x["Malattia"]), cella(x["Visita medica"] + x["Altro"])]);
    }
    const t = {}; for (const k of Object.keys(mesi[1])) t[k] = Object.values(mesi).reduce((s, x) => s + x[k], 0);
    righe2.push([`TOTALE ${anno}`, cella(t["Ferie"]), cella(t["Permesso"]), cella(t["Malattia"]), cella(t["Visita medica"] + t["Altro"])]);
    const nome = [R.unaRiga(an.nome, 80), R.unaRiga(an.cognome, 80)].filter(Boolean).join(" ");
    return { titolo: `Ferie e permessi ${anno}` + (nome ? " · " + nome : ""), sotto: `anno ${anno}`, intest1: INTEST_RICHIESTE, pesi1: PESI_RICHIESTE, righe1,
      intest2: INTEST_MESI, pesi2: PESI_MESI, righe2, frasi: righeRimaste(rimaste(righe, an, anno), false),
      nota: "Un giorno di lavoro vale 8 ore. Sabati, domeniche e festivi non contano. Le richieste rifiutate e cancellate non sono incluse. Se una richiesta è a cavallo di due anni, qui conta solo la parte di quest'anno." };
  }
  function nomePdf(an, anno) {
    an = mioAn(an);
    const parti = [`Ferie e permessi ${anno}`, ...["cognome", "nome"].map(k => R.unaRiga(an[k], 80))];
    return parti.filter(Boolean).join(" ").replace(/[\\/:*?"<>|]/g, "") + ".pdf";
  }

  window.FERIE = { GIORNO_MIN, festiviAnno, giorniLavorativi, minutiPerMese, minutiPerAnno, usato, testoOre, testoGiorni, rimaste, righeRimaste, rigaRimaste, riepilogoAnno, nomePdf };
})();
