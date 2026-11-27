"use strict";
/* Contatore pagine della stampante (stesse regole di contatore.py: v3/parity_contatore.py le confronta). Solo numeri interi. */
(function (root) {
  const GIORNI_MIN = 3;
  function pulisciContatore(testo) {
    let s = String(testo == null ? "" : testo).replace(/[.\s']/g, "");
    s = s.replace(/pag(ine)?$/i, "");
    return /^\d{1,9}$/.test(s) ? parseInt(s, 10) : 0;
  }
  function giorno(dataOra) {
    const m = /^(\d{4})-(\d\d)-(\d\d)/.exec(String(dataOra || "")); if (!m) return null;
    const y = +m[1], mo = +m[2], d = +m[3], t = new Date(Date.UTC(y, mo - 1, d));
    if (t.getUTCFullYear() !== y || t.getUTCMonth() !== mo - 1 || t.getUTCDate() !== d) return null;
    return Math.round(t.getTime() / 864e5);
  }
  function mediana(v) { const s = [...v].sort((a, b) => a - b), n = s.length, h = n >> 1; if (!n) return 0; return n % 2 ? s[h] : Math.floor((s[h - 1] + s[h] + 1) / 2); }
  const arrotonda = (a, b) => Math.floor((2 * a + b) / (2 * b));
  function letture(cambi, colore) {
    const per = new Map();
    for (const c of cambi) {
      if (c.colore !== colore) continue;
      const cnt = pulisciContatore(c.contatore), g = giorno(c.data_ora);
      if (cnt > 0 && g !== null) { const p = per.get(g); if (!p || String(c.data_ora) >= p[2]) per.set(g, [g, cnt, String(c.data_ora)]); }
    }
    return [...per.keys()].sort((a, b) => a - b).map(g => per.get(g));
  }
  function rese(cambi, colore) {
    const ls = letture(cambi, colore), out = [];
    for (let i = 1; i < ls.length; i++) { const giorni = ls[i][0] - ls[i - 1][0], pagine = ls[i][1] - ls[i - 1][1]; if (giorni >= GIORNI_MIN && pagine > 0) out.push([pagine, giorni]); }
    return out;
  }
  /* oggi: "aaaa-mm-gg" (o data_ora); senza, la data di oggi */
  function riepilogo(cambi, colore, oggi) {
    const r = rese(cambi, colore); if (!r.length) return null;
    const ls = letture(cambi, colore), resa = mediana(r.map(x => x[0]));
    const ps = r.reduce((a, x) => a + x[0], 0), gs = r.reduce((a, x) => a + x[1], 0), pg = Math.max(1, arrotonda(ps, gs));
    const ult = ls[ls.length - 1], og = oggi ? giorno(oggi) : Math.round(Date.now() / 864e5 - new Date().getTimezoneOffset() / 1440);
    const durata = Math.max(1, arrotonda(resa, pg)), restano = Math.max(0, durata - Math.max(0, og - ult[0]));
    return { n: r.length, resa, pagine_giorno: pg, ultimo_contatore: ult[1], ultima_data: ult[2].slice(0, 10), prossimo_contatore: ult[1] + resa, giorni_previsti: restano };
  }
  const migliaia = n => String(Math.trunc(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  function testo(r) {
    if (!r) return "Scrivi il contatore a ogni cambio: dopo due cambi calcolo resa e previsione.";
    const giorni = r.giorni_previsti <= 1 ? "oggi o domani" : `tra circa ${r.giorni_previsti} giorni`;
    return `Resa tipica ${migliaia(r.resa)} pagine (circa ${migliaia(r.pagine_giorno)} al giorno). Prossimo cambio verso il contatore ${migliaia(r.prossimo_contatore)}, ${giorni}.`;
  }
  root.CONTA = { pulisciContatore, letture, rese, riepilogo, testo, migliaia };
})(window);
