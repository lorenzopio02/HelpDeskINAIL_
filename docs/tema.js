"use strict";
/* Aspetto del telefono: schermo scuro e pulsanti grandi.
   La scelta si salva su questo telefono (localStorage) e non viaggia con i file di scambio: ogni dispositivo ha la sua.
   Le tre scelte dello schermo: Automatico (segue l'iPhone: scuro la sera, chiaro di giorno), Chiaro, Scuro.
   Gli stili scuri stanno in tema.css; qui c'è solo la scelta e la pagina in Altro › «Aspetto». */
(function () {
  const K_TEMA = "hdTema", K_GRANDI = "hdGrandi";
  const leggi = k => { try { return localStorage.getItem(k) || ""; } catch (e) { return ""; } };
  const scrivi = (k, v) => { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch (e) { /* senza memoria vale finché l'app è aperta */ } };
  let memoria = { tema: "", grandi: "" };                       // se il telefono non lascia salvare, la scelta resta qui finché l'app è aperta
  const pulisciTema = v => (v === "scuro" || v === "chiaro") ? v : "auto";
  const scelta = () => pulisciTema(leggi(K_TEMA) || memoria.tema);
  const grandi = () => (leggi(K_GRANDI) || memoria.grandi) === "1";
  const vuolScuro = () => { try { return !!(window.matchMedia && matchMedia("(prefers-color-scheme: dark)").matches); } catch (e) { return false; } };
  const scuroOra = (s) => { s = pulisciTema(s == null ? scelta() : s); return s === "scuro" || (s === "auto" && vuolScuro()); };
  function applica() {
    const r = document.documentElement, sc = scuroOra();
    if (sc) r.setAttribute("data-tema", "scuro"); else r.removeAttribute("data-tema");
    if (grandi()) r.setAttribute("data-grandi", "1"); else r.removeAttribute("data-grandi");
    const m = document.querySelector('meta[name="theme-color"]'); if (m) m.setAttribute("content", sc ? "#0e1621" : "#002D5C");
  }
  function imposta(s) { s = pulisciTema(s); memoria.tema = s === "auto" ? "" : s; scrivi(K_TEMA, memoria.tema); applica(); }
  function impostaGrandi(on) { memoria.grandi = on ? "1" : ""; scrivi(K_GRANDI, memoria.grandi); applica(); }
  try { if (window.matchMedia) { const mq = matchMedia("(prefers-color-scheme: dark)"); const f = () => { if (scelta() === "auto") applica(); }; if (mq.addEventListener) mq.addEventListener("change", f); else if (mq.addListener) mq.addListener(f); } } catch (e) { /* vecchi browser */ }
  applica();

  const NOMI = { auto: "Automatico", chiaro: "Chiaro", scuro: "Scuro" };
  const SOTTO = { auto: "come l'iPhone: scuro la sera, chiaro di giorno", chiaro: "sempre chiaro", scuro: "sempre scuro" };
  function apri(host, indietro) {
    function disegna() {
      const s = scelta(), g = grandi();
      host.innerHTML = `<div class="row" style="align-items:center;gap:8px"><div style="flex:0 0 auto"><button class="btn sm" type="button" id="teBack" style="margin:0">←</button></div><h2 style="margin:0;flex:1">🌙 Aspetto</h2></div>
        <div class="hint">Come si vede lo schermo di questo telefono. La scelta resta salvata qui e non cambia i dati.</div>
        <div class="card"><h3>Schermo</h3>
          <div class="seg" id="teSeg">${["auto", "chiaro", "scuro"].map(k => `<button type="button" data-t="${k}" class="${k === s ? "on" : ""}" aria-pressed="${k === s}">${NOMI[k]}</button>`).join("")}</div>
          <div class="hint" id="teSotto">${SOTTO[s]}${s === "auto" ? (scuroOra() ? " (ora è scuro)" : " (ora è chiaro)") : ""}</div></div>
        <div class="card"><h3>Pulsanti e scritte</h3>
          <div class="seg" id="teGr">${[[false, "Normali"], [true, "Grandi"]].map(([v, t]) => `<button type="button" data-g="${v ? 1 : 0}" class="${v === g ? "on" : ""}" aria-pressed="${v === g}">${t}</button>`).join("")}</div>
          <div class="hint">Con «Grandi» i pulsanti, le caselle e le scritte sono più alti e più facili da toccare, anche con i guanti o in piedi.</div></div>
        <div class="card"><h3>Prova</h3><div class="meta">Così si vedono pulsanti e scritte con la scelta di adesso.</div>
          <button class="btn navy" type="button" id="teProva1">Pulsante di esempio</button>
          <label for="teProva2">Casella di esempio</label><input id="teProva2" type="text" placeholder="Scrivi qui"></div>`;
      host.querySelector("#teBack").onclick = indietro;
      host.querySelectorAll("#teSeg button").forEach(b => b.onclick = () => { imposta(b.dataset.t); disegna(); });
      host.querySelectorAll("#teGr button").forEach(b => b.onclick = () => { impostaGrandi(b.dataset.g === "1"); disegna(); });
    }
    disegna();
  }
  window.TEMA = { K_TEMA, K_GRANDI, scelta, grandi, scuroOra, applica, imposta, impostaGrandi, apri };
  if (window.OTH) OTH.addTool({ id: "aspetto", icona: "🌙", titolo: "Aspetto: schermo scuro e pulsanti grandi", sotto: "automatico, chiaro o scuro · pulsanti più grandi", open: apri });
})();
