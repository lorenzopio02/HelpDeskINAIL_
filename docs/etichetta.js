/* etichetta.js - «Leggi l'etichetta»: dal testo di una foto o di una scritta ricava seriale, IMEI, ticket, indirizzo MAC e codici errore.
   Il testo lo legge l'iPhone, non l'app: nella casella si usa «Scansiona testo» (la fotocamera sulla tastiera) oppure si scatta una foto e
   si tiene premuto sulle scritte per copiarle. L'app non ha un suo lettore di testo (servirebbe un programma da scaricare).
   Poi l'app cerca nel testo i codici, li mostra uno per uno e, con un tocco, li scrive nelle caselle giuste.
   La parte che cerca i codici (estrai) non tocca lo schermo e si prova da sola. */
(function () {
  "use strict";
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  /* ---------------- cosa cerco ---------------- */
  function luhn(s) {
    let sum = 0;
    for (let i = 0; i < s.length; i++) {
      let d = +s[s.length - 1 - i];
      if (i % 2 === 1) { d *= 2; if (d > 9) d -= 9; }
      sum += d;
    }
    return sum % 10 === 0;
  }
  const imeiOk = s => /^\d{15}$/.test(s) && luhn(s);
  const pulisciTesto = t => String(t == null ? "" : t).replace(/[  -​  　]/g, " ").replace(/[‐-―−]/g, "-").replace(/\r/g, "");
  /* nelle cifre dell'IMEI scritte con l'etichetta, la lettura sbaglia spesso O per 0 e I o l per 1 */
  const cifreImei = s => s.replace(/[Oo]/g, "0").replace(/[Il]/g, "1").replace(/[^0-9]/g, "");
  const parolaDa = t => /^(?:made|model|input|output|batt|fcc|ce|rohs|weee|assembled|product|power)/i.test(t);

  function aggiungi(lista, valore, extra) {
    if (!valore || lista.some(x => x.valore === valore)) return;
    lista.push(Object.assign({ valore }, extra || {}));
  }

  /* -> { imei:[{valore,etichettato}], imeiDubbi:[testo letto], serial:[{valore,etichettato}], ticket:[{valore}], mac:[{valore}], errore:[{valore}] } */
  function estrai(testo) {
    const t = pulisciTesto(testo), out = { imei: [], imeiDubbi: [], serial: [], ticket: [], mac: [], errore: [] };
    if (!t.trim()) return out;
    let m;

    /* IMEI: prima quelli con la scritta «IMEI», poi qualunque 15 cifre di fila (anche a gruppi) con la cifra di controllo giusta */
    const reImeiEt = /IMEI\s*[12]?\s*[:#.\-]?\s*([0-9OoIl][0-9OoIl \-]{12,24})/gi;
    while ((m = reImeiEt.exec(t))) {
      let d = cifreImei(m[1]);
      if (d.length > 15) d = d.slice(0, 15);
      if (imeiOk(d)) aggiungi(out.imei, d, { etichettato: true });
      else if (d.length >= 14 && !out.imeiDubbi.includes(m[1].trim())) out.imeiDubbi.push(m[1].trim());
    }
    const reImei = /(^|[^0-9])((?:\d[ \-]?){14}\d)(?![0-9])/g;
    while ((m = reImei.exec(t))) {
      const d = m[2].replace(/[^0-9]/g, "");
      if (imeiOk(d)) aggiungi(out.imei, d, { etichettato: false });
    }

    /* ticket: INC0012345 (anche «INC 0012345»), RITM, REQ */
    const reTk = /\b(INC|RITM|REQ|CHG)[\s\-]*(\d{6,10})\b/gi;
    while ((m = reTk.exec(t))) aggiungi(out.ticket, m[1].toUpperCase() + m[2]);

    /* indirizzo MAC: aa:bb:cc:dd:ee:ff (anche con i trattini) o 12 caratteri dopo «MAC» */
    const reMac = /\b[0-9A-Fa-f]{2}(?:[:\-][0-9A-Fa-f]{2}){5}\b/g;
    while ((m = reMac.exec(t))) aggiungi(out.mac, m[0].toUpperCase().replace(/-/g, ":"));
    const reMac2 = /\bMAC\s*(?:address|addr\.?|indirizzo)?\s*[:#\-]?\s*([0-9A-Fa-f]{12})\b/gi;
    while ((m = reMac2.exec(t))) aggiungi(out.mac, m[1].toUpperCase().replace(/(..)(?=.)/g, "$1:"));

    /* seriale con la scritta davanti: S/N, SN, Serial number, Seriale, Numero di serie, Service Tag, Matricola */
    const reSn = /(?:\bS\s?\/\s?N\b|\bS\.?N\.?(?=\s*[:#.\-]|\s+[A-Za-z0-9]{4})|serial\s*(?:no\.?|number|n[°o.]?|nr\.?)?|seriale|n(?:umero|\.)?\s*di\s*serie|service\s*tag|matricola)\s*[:#.\-]?\s*([A-Za-z0-9][A-Za-z0-9\-]{3,24})/gi;
    const soloImei = new Set(out.imei.map(x => x.valore));
    while ((m = reSn.exec(t))) {
      const v = m[1].replace(/-+$/, "");
      if (!/\d/.test(v) || soloImei.has(v) || parolaDa(v) || /^(?:INC|RITM|REQ|CHG)\d/i.test(v)) continue;
      aggiungi(out.serial, v.toUpperCase(), { etichettato: true });
    }
    /* altri codici lunghi (lettere e cifre insieme): possibili seriali, in coda */
    const reTok = /\b[A-Za-z0-9][A-Za-z0-9\-]{5,19}\b/g;
    let altri = 0;
    while ((m = reTok.exec(t)) && altri < 6) {
      const v = m[0].replace(/-+$/, "");
      if (v.length < 6 || !/[A-Za-z]/.test(v) || (v.match(/\d/g) || []).length < 2) continue;
      if (/^\d+-\d+[A-Za-z]*$/.test(v) || /^\d+[xX]\d+$/.test(v) || /\d(?:V|A|W|VA|HZ|MA)$/i.test(v) || /^(?:INC|RITM|REQ|CHG)\d/i.test(v)) continue;
      if (/^[A-Za-z]{1,2}-?\d{3,5}$/.test(v)) continue;                      // sembra un codice errore
      const riga = t.slice(t.lastIndexOf("\n", m.index) + 1, m.index);                 // quello che c'è prima, sulla stessa riga
      if (/(?:model|modello|mod\.?|p\/n|part|product|prodotto|art\.?|fcc\s*id|type|tipo|\bmt|\bpn)\s*(?:no\.?|n\.?|number|nr\.?|#)?\s*[:#.\-]?\s*$/i.test(riga)) continue;     // modello e codice prodotto non sono seriali
      const up = v.toUpperCase();
      if (out.serial.some(x => x.valore === up) || soloImei.has(up)) continue;
      out.serial.push({ valore: up, etichettato: false }); altri++;
    }

    /* codici errore delle stampanti (C2557, SC3201, E102…) */
    const R = typeof window !== "undefined" ? window.REG : null;
    if (R && R.codiciNelTesto) for (const c of R.codiciNelTesto(t)) aggiungi(out.errore, c);
    else {
      const re = /(?:^|[^A-Za-z0-9])([A-Za-z]{1,2})[ \t-]?([0-9]{3,5})(?![A-Za-z0-9])/g;
      while ((m = re.exec(t))) aggiungi(out.errore, (m[1] + m[2]).toUpperCase());
    }
    return out;
  }

  const NOMI = { serial: "Seriale", imei: "IMEI", ticket: "Ticket", mac: "Indirizzo MAC", errore: "Codice errore" };
  const ORDINE = ["serial", "imei", "ticket", "mac", "errore"];
  /* l'elenco da mostrare: [{kind, nome, valore, nota}], solo per i tipi richiesti */
  function candidati(testo, kinds) {
    const x = estrai(testo), out = [];
    for (const k of ORDINE) {
      if (kinds && !kinds.includes(k)) continue;
      for (const c of x[k] || []) {
        let nota = "";
        if (k === "serial") nota = c.etichettato ? "dopo la scritta «S/N» o «Seriale»" : "codice lungo trovato nel testo: controlla";
        else if (k === "imei") nota = "la cifra di controllo torna";
        out.push({ kind: k, nome: NOMI[k], valore: c.valore, nota, sicuro: k !== "serial" || !!c.etichettato });
      }
    }
    return out;
  }
  const dubbi = (testo, kinds) => (!kinds || kinds.includes("imei")) ? estrai(testo).imeiDubbi : [];

  /* ---------------- le caselle dove scrivere ---------------- */
  const visibile = el => !!el && (el.offsetParent !== null || getComputedStyle(el).position === "fixed");
  function bersaglio(kind, partenza) {
    const sel = `[data-etic~="${kind}"]`;
    if (partenza && partenza.matches && partenza.matches(sel) && visibile(partenza)) return partenza;
    const tutti = Array.from(document.querySelectorAll(sel)).filter(visibile);
    return tutti[0] || null;
  }
  function scrivi(el, valore) {
    el.value = valore;
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
    try { el.style.transition = "box-shadow .3s"; el.style.boxShadow = "0 0 0 3px #2c954b"; setTimeout(() => { el.style.boxShadow = ""; }, 1400); } catch (e) { /* niente */ }
  }
  async function copia(testo) {
    try { await navigator.clipboard.writeText(testo); return true; } catch (e) { /* sotto */ }
    try {
      const ta = document.createElement("textarea"); ta.value = testo; ta.style.cssText = "position:fixed;opacity:0"; document.body.appendChild(ta);
      ta.select(); const ok = document.execCommand("copy"); ta.remove(); return ok;
    } catch (e) { return false; }
  }

  /* ---------------- la finestra ---------------- */
  let dom = null, S = null;
  function css() {
    if ($("etCss")) return;
    const st = document.createElement("style"); st.id = "etCss";
    st.textContent = `
#etOv{position:fixed;inset:0;z-index:99;background:rgba(0,20,40,.55);display:none;align-items:flex-end;justify-content:center}
#etOv.on{display:flex}
#etOv .sheet{background:var(--white,#fff);width:100%;max-width:560px;max-height:94%;overflow:auto;border-radius:16px 16px 0 0;padding:14px 14px max(16px,env(safe-area-inset-bottom));color:var(--text,#1c2733)}
#etOv h2{margin:0 0 6px;font-size:18px;color:var(--navyt,#002D5C)}
#etOv .how{background:var(--light,#f2f9fd);border:1px solid var(--border,#c5d3e0);border-radius:10px;padding:8px 10px;font-size:13px;line-height:1.4;margin:6px 0}
#etOv textarea{width:100%;box-sizing:border-box;min-height:84px;font:inherit;font-size:16px;border:1px solid var(--border,#c5d3e0);border-radius:10px;padding:8px}
#etOv .r2{display:flex;gap:8px;margin-top:8px}
#etOv .r2>*{flex:1}
#etOv .r2.dua>*{height:54px;box-sizing:border-box;padding-top:0;padding-bottom:0;display:flex;align-items:center;justify-content:center;text-align:center}
#etOv img.prev{max-width:100%;max-height:220px;display:block;margin:8px auto 0;border-radius:8px}
#etOv .cand{display:flex;align-items:center;gap:8px;border:1px solid var(--border,#c5d3e0);border-radius:10px;padding:8px 10px;margin-top:8px}
#etOv .cand .tx{flex:1;min-width:0}
#etOv .cand .k{font-size:12px;font-weight:700;color:var(--grey,#5b6b7d)}
#etOv .cand .v{font-size:17px;font-weight:800;word-break:break-all}
#etOv .cand .n{font-size:12px;color:var(--grey,#5b6b7d)}
#etOv .cand.deb{border-style:dashed}
#etOv .cand button{flex:0 0 auto;width:auto;margin:0;padding:10px 12px}
#etOv .msg{margin-top:8px;font-size:13px;font-weight:700}
#etOv .msg.err{color:var(--redt,#a91b29)}
.etbtn{display:block;width:100%;margin:6px 0 0;font:inherit;font-size:14px;font-weight:700;border:1px dashed var(--navyt,#002D5C);border-radius:10px;background:var(--light,#f2f9fd);color:var(--navyt,#002D5C);padding:9px 10px}`;
    document.head.appendChild(st);
  }
  function ensureDom() {
    if (dom) return dom;
    css();
    const d = document.createElement("div"); d.id = "etOv";
    d.innerHTML = `<div class="sheet" role="dialog" aria-label="Leggi l'etichetta">
      <h2>🔤 Leggi l'etichetta</h2>
      <div class="how"><b>Come si fa con l'iPhone:</b><br>1. Tocca la casella qui sotto e tieni premuto: scegli <b>«Scansiona testo»</b> (o tocca l'icona della fotocamera sulla tastiera).<br>2. Inquadra l'etichetta e tocca <b>«Inserisci»</b>: il testo arriva nella casella.<br>Oppure scatta una foto qui sotto, tieni premuto sulle scritte, scegli «Copia» e poi «Incolla» nella casella.</div>
      <textarea id="etTx" rows="4" placeholder="Qui compare il testo dell'etichetta" autocapitalize="off" autocorrect="off" spellcheck="false"></textarea>
      <div class="r2 dua"><button class="btn" type="button" id="etPaste">📋 Incolla</button><label class="btn" for="etFoto" style="display:flex;align-items:center;justify-content:center">📷 Foto<input id="etFoto" type="file" accept="image/*" style="position:absolute;inset:0;opacity:0;width:100%;height:100%"></label></div>
      <img class="prev" id="etPrev" alt="" hidden>
      <div id="etRes"></div>
      <div class="msg" id="etMsg" aria-live="polite"></div>
      <div class="r2"><button class="btn green" type="button" id="etTutto" hidden>✔ Usa tutto quello che ho trovato</button><button class="btn" type="button" id="etChiudi">Chiudi</button></div>
    </div>`;
    document.body.appendChild(d);
    dom = { ov: d, tx: $("etTx"), res: $("etRes"), msg: $("etMsg"), prev: $("etPrev"), tutto: $("etTutto") };
    $("etChiudi").onclick = chiudi;
    d.addEventListener("click", e => { if (e.target === d) chiudi(); });
    dom.tx.addEventListener("input", () => mostra());
    $("etPaste").onclick = async () => {
      try { const t = await navigator.clipboard.readText(); if (t) { dom.tx.value = (dom.tx.value ? dom.tx.value + "\n" : "") + t; mostra(); } else say("Negli appunti non c'è testo."); }
      catch (e) { say("Non posso leggere gli appunti da qui: tieni premuto nella casella e scegli «Incolla».", true); }
    };
    $("etFoto").onchange = e => {
      const f = e.target.files && e.target.files[0]; if (!f) return;
      if (S && S.url) URL.revokeObjectURL(S.url);
      S.url = URL.createObjectURL(f); dom.prev.src = S.url; dom.prev.hidden = false;
      say("Foto pronta. Tieni premuto sulle scritte nella foto, scegli «Copia» e poi «Incolla» nella casella. Se non compare, usa «Scansiona testo» nella casella.");
    };
    dom.tutto.onclick = usaTutto;
    return dom;
  }
  function say(t, err) { dom.msg.textContent = t || ""; dom.msg.className = "msg" + (err ? " err" : ""); }
  function chiudi() {
    if (!dom) return;
    dom.ov.classList.remove("on");
    if (S && S.url) { URL.revokeObjectURL(S.url); S.url = null; }
    dom.prev.hidden = true; dom.prev.removeAttribute("src");
    const from = S && S.da; S = null;
    if (from && from.focus) { try { from.focus({ preventScroll: true }); } catch (e) { /* niente */ } }
  }
  function mostra(tieniMessaggio) {
    const lista = candidati(dom.tx.value, S.kinds), db = dubbi(dom.tx.value, S.kinds);
    S.lista = lista;
    if (!dom.tx.value.trim()) { dom.res.innerHTML = ""; dom.tutto.hidden = true; if (tieniMessaggio !== true) say(""); return; }
    let h = "";
    lista.forEach((c, i) => {
      const b = bersaglio(c.kind, S.da), pieno = b && b.value && b.value.trim() && b.value.trim() !== c.valore;
      h += `<div class="cand"><div class="tx"><div class="k">${esc(c.nome)}</div><div class="v">${esc(c.valore)}</div>${c.nota ? `<div class="n">${esc(c.nota)}</div>` : ""}</div><button class="btn sm ${c.sicuro ? "green" : ""}" type="button" data-i="${i}">${b ? (pieno ? "Sostituisci" : "Usa") : "Copia"}</button></div>`;
    });
    for (const d of db) h += `<div class="cand deb"><div class="tx"><div class="k">IMEI da controllare</div><div class="v">${esc(d)}</div><div class="n">Non sembra un IMEI valido (15 cifre con la cifra di controllo giusta): controlla le cifre.</div></div></div>`;
    dom.res.innerHTML = h;
    dom.res.querySelectorAll("button[data-i]").forEach(bt => { bt.onclick = () => usa(+bt.dataset.i); });
    const pronti = lista.filter(c => c.sicuro && bersaglio(c.kind, S.da));
    dom.tutto.hidden = pronti.length < 2;
    if (tieniMessaggio === true) return;                                       // dopo «Usa» resta la conferma, non si riscrive «Trovati…»
    if (!lista.length && !db.length) say("Non trovo codici in questo testo. Controlla che ci siano seriale, IMEI o ticket, oppure riprova a scansionare da più vicino.", true);
    else say(lista.length ? `Trovati ${lista.length} ${lista.length === 1 ? "codice" : "codici"}. Tocca «Usa» per scriverlo nella casella.` : "");
  }
  async function usa(i) {
    const c = S && S.lista && S.lista[i]; if (!c) return;
    const b = bersaglio(c.kind, S.da);
    if (b) { scrivi(b, c.valore); say(`${c.nome} scritto nella casella.`); }
    else say((await copia(c.valore)) ? `${c.nome} copiato: incollalo dove ti serve.` : "Non sono riuscito a copiarlo: scrivilo a mano.", false);
    mostra(true);
  }
  function usaTutto() {
    if (!S) return;
    const fatti = [], visti = new Set();
    for (const c of S.lista) {
      if (!c.sicuro || visti.has(c.kind)) continue;
      const b = bersaglio(c.kind, null); if (!b) continue;
      if (b.value && b.value.trim()) continue;                                  // quello che c'è già non lo tocco
      scrivi(b, c.valore); visti.add(c.kind); fatti.push(c.nome);
    }
    say(fatti.length ? `Scritti: ${fatti.join(", ")}. Le caselle già piene non le ho toccate.` : "Le caselle sono già piene: usa «Sostituisci» sul codice che vuoi.");
    mostra(true);
  }

  /* kinds = quali codici cercare; da = la casella da cui hai aperto (per riempirla per prima) */
  function apri(opts) {
    opts = opts || {};
    ensureDom();
    S = { kinds: opts.kinds && opts.kinds.length ? opts.kinds : ORDINE.slice(), da: opts.da || null, lista: [], url: null };
    dom.tx.value = opts.testo || "";
    dom.res.innerHTML = ""; dom.tutto.hidden = true; say("");
    dom.ov.classList.add("on");
    if (opts.testo) mostra();
    return S;
  }

  /* ---------------- il pulsante sotto le caselle con data-etic-link ---------------- */
  function attach(inp) {
    css();                                  /* lo stile serve subito: il pulsante sta sulla pagina prima che si apra la finestra */
    inp.setAttribute("data-etic-on", "1");
    const kinds = String(inp.getAttribute("data-etic-link") || "").split(",").map(s => s.trim()).filter(Boolean);
    let at = inp.closest(".scw") || inp;
    const b = document.createElement("button");
    b.type = "button"; b.className = "etbtn"; b.textContent = "🔤 Leggi l'etichetta";
    b.setAttribute("aria-label", "Leggi il testo dell'etichetta");
    b.onclick = () => apri({ kinds, da: inp });
    at.parentNode.insertBefore(b, at.nextSibling);
  }
  function scanDom() { document.querySelectorAll("[data-etic-link]:not([data-etic-on])").forEach(attach); }
  function init() {
    scanDom();
    let pending = false;
    new MutationObserver(() => { if (pending) return; pending = true; Promise.resolve().then(() => { pending = false; scanDom(); }); }).observe(document.body, { childList: true, subtree: true });
  }

  const api = { estrai, candidati, dubbi, apri, chiudi, luhn, imeiOk, bersaglio, scanDom };
  if (typeof window !== "undefined") window.ETICHETTA = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (typeof document !== "undefined") { if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init(); }
})();
