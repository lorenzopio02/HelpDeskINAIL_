"use strict";
/* Un intervento per più persone (stesse regole di gruppo.py: v3/parity_gruppo.py le confronta). Solo testi, niente pagina. */
(function (root) {
  const MASSIMO_ALTRI = 40;
  const SPAZI = /[ \t\r\n\f\v ]+/g;
  const spazi = t => (typeof t === "string" ? t : "").replace(SPAZI, " ").replace(/^ +| +$/g, "");
  const chiave = nome => { const s = spazi(nome); return s ? s.toLowerCase().split(" ").sort().join(" ") : ""; };
  function elenco(valore) {
    if (Array.isArray(valore)) return valore;
    if (typeof valore === "string") {
      const s = valore.trim();
      if (s.startsWith("[")) { try { const v = JSON.parse(s); return Array.isArray(v) ? v : []; } catch (e) { return []; } }
      return s ? s.split(/[;\n]/) : [];
    }
    return [];
  }
  function pulisciAltri(valore, principale, normalizza, massimo) {
    const max = massimo == null ? MASSIMO_ALTRI : massimo, visti = new Set(), fuori = [], prima = chiave(principale || "");
    if (prima) visti.add(prima);
    for (const x of elenco(valore)) {
      if (typeof x !== "string") continue;
      let nome = spazi(x);
      if (nome && normalizza) nome = spazi(normalizza(nome));
      if (!nome) continue;
      const k = chiave(nome);
      if (visti.has(k)) continue;
      visti.add(k); fuori.push(nome);
      if (fuori.length >= max) break;
    }
    return fuori;
  }
  const etichetta = (principale, altri) => { const n = (altri || []).length; return n ? `${principale} +${n}` : principale; };
  const testoAltri = altri => (altri || []).join(", ");
  const corrisponde = (termini, persone) => { const ts = (termini || []).map(t => String(t).toLowerCase()); return (persone || []).some(p => ts.every(t => String(p).toLowerCase().includes(t))); };
  const aJson = altri => (altri && altri.length ? JSON.stringify(altri) : "");
  root.GRUPPO = { MASSIMO_ALTRI, spazi, chiave, pulisciAltri, etichetta, testoAltri, corrisponde, aJson };
})(window);
