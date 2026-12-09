"use strict";
/* «Da fare oggi» (gemello di oggi.py del programma del PC: stesse regole, stesso risultato).
   Una lista delle cose che oggi hanno bisogno di te: presenze del mese, interventi aperti, verbali da firmare,
   tecnico Konica da far venire, toner quasi finito, scorta toner, stampanti fuori servizio.
   La parte che decide (compila) è una funzione pura: riceve i dati già pronti. Il test parity_oggi controlla che
   PC e telefono diano lo stesso risultato. Sotto c'è la parte che legge i dati del telefono e la pagina. */
(function () {
  const SOGLIA_TONER = 20, GIORNI_VERBALI = 30, SOGLIA_VUOTI = 6, GIORNI_SPEDIZIONE = 5, STATI_APERTI = ["Aperto", "In attesa"];
  const NOMI_MESI = ["Gennaio", "Febbraio", "Marzo", "Aprile", "Maggio", "Giugno", "Luglio", "Agosto", "Settembre", "Ottobre", "Novembre", "Dicembre"];
  const TIPI_VERBALE = {
    trasferimento: ["Trasferimento apparato", [["tecnico", "firma tecnico di presidio"]]],
    presa_in_carico: ["Consegna e presa in carico", [["utente", "firma utente consegnatario"], ["tecnico", "firma tecnico CED/IT"]]],
    assegnazione: ["Assegnazione materiale", [["tecnico", "firma tecnico CED/IT"]]],
    censimento: ["Censimento materiale", [["tecnico", "firma tecnico di presidio"]]],
    smarrimento_furto: ["Smarrimento o furto", [["utente", "firma del dichiarante"], ["tecnico", "firma tecnico CED/IT"]]],
  };
  const GRUPPI = [["presenze", "Presenze del mese"], ["interventi", "Interventi aperti"], ["verbali", "Verbali da firmare"], ["tecnico", "Tecnico Konica da far venire"],
    ["toner", "Toner quasi finito"], ["scorte", "Scorta toner"], ["vuoti", "Toner vuoti da smaltire"], ["spedizioni", "Spedizioni da controllare"], ["fuori_servizio", "Stampanti fuori servizio"]];

  const s = x => (x === null || x === undefined ? "" : String(x));
  const cp = t => Array.from(t);                                      /* come Python: si contano i caratteri, non le unità UTF-16 */
  const unaRiga = (t, limite = 70) => { const x = cp(s(t).split(/\s+/).filter(Boolean).join(" ")); return x.length <= limite ? x.join("") : x.slice(0, limite - 1).join("") + "…"; };
  const num = x => (typeof x === "number" && Number.isFinite(x) ? x : null);
  const r = x => Math.floor(x + 0.5);
  const p2 = n => String(n).padStart(2, "0"), p4 = n => String(n).padStart(4, "0");
  /* «aaaa-mm-gg…» o «gg/mm/aaaa…» -> { giorni (dal 1970), iso, it } oppure null */
  function dataDi(x) {
    const t = s(x).trim(); let m = /^(\d{4})-(\d{2})-(\d{2})/.exec(t), y, mo, d;
    if (m) { y = +m[1]; mo = +m[2]; d = +m[3]; }
    else { m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(t); if (!m) return null; d = +m[1]; mo = +m[2]; y = +m[3]; }
    if (y < 1) return null;
    const dt = new Date(Date.UTC(y, mo - 1, d)); dt.setUTCFullYear(y);
    if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
    return { giorni: Math.round(dt.getTime() / 864e5), iso: p4(y) + "-" + p2(mo) + "-" + p2(d), it: p2(d) + "/" + p2(mo) + "/" + p4(y) };
  }
  const daGiorni = n => (n <= 0 ? "oggi" : n === 1 ? "da ieri" : "da " + n + " giorni");
  const lista = (dati, k) => (dati && Array.isArray(dati[k]) ? dati[k].filter(x => x && typeof x === "object" && !Array.isArray(x)) : []);
  const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

  function compila(dati, oggi) {
    const od = dataDi(oggi);
    if (!od) return { oggi: "", gruppi: [], totale: 0 };
    dati = dati && typeof dati === "object" && !Array.isArray(dati) ? dati : {};
    const out = {}; GRUPPI.forEach(g => { out[g[0]] = []; });
    for (const p of lista(dati, "presenze")) {
      const m = num(p.m), a = num(p.anno);
      if (m === null || a === null || Math.trunc(m) < 0 || Math.trunc(m) > 11) continue;
      const rit = Math.trunc(num(p.ritardo) || 0);
      out.presenze.push({ _ord: s(p.mese), tipo: "presenze", id: s(p.mese), titolo: "Invia le presenze di " + NOMI_MESI[Math.trunc(m)] + " " + Math.trunc(a),
        sotto: rit <= 0 ? "oggi è l'ultimo giorno lavorativo" : "sono passati " + rit + " " + (rit === 1 ? "giorno" : "giorni") + " dall'ultimo giorno lavorativo" });
    }
    for (const i of lista(dati, "interventi")) {
      if (!STATI_APERTI.includes(s(i.stato))) continue;
      const d = dataDi(i.data_ora), giorni = d ? od.giorni - d.giorni : 0;
      const extra = [s(i.stato), d ? daGiorni(giorni) : ""], tk = s(i.ticket).trim();
      if (tk) extra.push(unaRiga(tk, 24));
      const nome = unaRiga(i.utente, 40), rich = unaRiga(i.richiesta, 70);
      out.interventi.push({ _ord: d ? d.iso : "9999", tipo: "intervento", id: s(i.id), titolo: [nome, rich].filter(Boolean).join(" · ") || "Intervento senza testo", sotto: extra.filter(Boolean).join(" · ") });
    }
    const limite = od.giorni - GIORNI_VERBALI;
    for (const v of lista(dati, "verbali")) {
      const tipo = s(v.tipo);
      if (!Object.prototype.hasOwnProperty.call(TIPI_VERBALE, tipo) || v.scansione === true) continue;
      const firme = new Set(Array.isArray(v.firme) ? v.firme.map(s) : []), cart = new Set(Array.isArray(v.cartaceo) ? v.cartaceo.map(s) : []);
      const manca = TIPI_VERBALE[tipo][1].filter(([k]) => !firme.has(k) && !cart.has(k)).map(x => x[1]);
      if (!manca.length) continue;
      const d = dataDi(v.data);
      if (d && d.giorni < limite) continue;
      const persona = unaRiga(v.persona, 40);
      out.verbali.push({ _ord: d ? d.iso : "0000", tipo: "verbale", id: s(v.id), titolo: [TIPI_VERBALE[tipo][0], persona].filter(Boolean).join(" · "),
        sotto: "manca la " + manca.join(" e la ") + (d ? " · del " + d.it : "") });
    }
    for (const t of lista(dati, "tecnico")) {
      if (s(t.stato) !== "Richiesto") continue;
      const d = dataDi(t.data_ora), sotto = d ? ["richiesto il " + d.it] : [];
      if (s(t.problema).trim()) sotto.push(unaRiga(t.problema, 60));
      out.tecnico.push({ _ord: d ? d.iso : "9999", tipo: "stampante", id: s(t.stampante_id || t.id), titolo: (unaRiga(t.stampante, 50) || "Stampante") + " · intervento del tecnico da eseguire", sotto: sotto.join(" · ") });
    }
    for (const t of lista(dati, "toner")) {
      const pct = num(t.pct);
      if (pct === null || pct > SOGLIA_TONER) continue;
      const nome = unaRiga(t.stampante, 50) || "Stampante", col = s(t.colore).toLowerCase();
      out.toner.push({ _ord: p4(Math.max(0, Math.min(999, r(pct)))).slice(1) + nome.toLowerCase() + s(t.colore), tipo: "stampante", id: s(t.id),
        titolo: col === "vaschetta" ? nome + " · vaschetta" : nome + " · toner " + col, sotto: r(pct) > 0 ? "stimato circa " + r(pct) + "%" : "stimato finito" });
    }
    for (const x of lista(dati, "scorte")) {
      const q = num(x.quantita); if (q === null) continue;
      const sg = num(x.soglia) === null ? 0 : num(x.soglia);
      if (q > sg && q > 0) continue;
      const finito = q <= 0;
      out.scorte.push({ _ord: (finito ? "0" : "1") + s(x.modello).toLowerCase() + s(x.colore).toLowerCase(), tipo: "scorta", id: s(x.modello) + "|" + s(x.colore),
        titolo: (unaRiga(x.modello, 40) || "Modello") + " · scorta " + s(x.colore).toLowerCase(), sotto: finito ? "finita" : "in esaurimento, ne restano " + Math.trunc(q) });
    }
    for (const v of lista(dati, "vuoti")) {
      const t0 = num(v.toner), v0 = num(v.vaschette), t = t0 === null ? 0 : Math.max(0, Math.trunc(t0)), vs = v0 === null ? 0 : Math.max(0, Math.trunc(v0));
      if (t < SOGLIA_VUOTI) continue;
      const ultimo = dataDi(v.ultimo_ritiro);
      out.vuoti.push({ _ord: "0", tipo: "vuoti", id: "vuoti", titolo: t + " toner vuoti in ufficio" + (vs ? " e " + vs + " " + (vs === 1 ? "vaschetta" : "vaschette") : ""),
        sotto: ultimo ? "ultimo ritiro il " + ultimo.it : "nessun ritiro registrato" });
    }
    for (const sp of lista(dati, "spedizioni")) {
      const stato = s(sp.stato), d = dataDi(sp.data), giorni = d ? od.giorni - d.giorni : null;
      if (!(stato === "Problema" || (stato === "Spedito" && giorni !== null && giorni >= GIORNI_SPEDIZIONE))) continue;
      const dove = unaRiga(sp.a, 40), cosa = unaRiga(sp.cosa, 60), sotto = [stato === "Problema" ? "problema segnalato" : "non risulta ancora arrivata"];
      if (giorni !== null) sotto.push("spedita " + daGiorni(giorni));
      if (s(sp.corriere).trim()) sotto.push(unaRiga(sp.corriere, 30));
      out.spedizioni.push({ _ord: d ? d.iso : "9999", tipo: "spedizione", id: s(sp.id), titolo: [dove ? "Spedizione a " + dove : "Spedizione", cosa].filter(Boolean).join(" · "), sotto: sotto.join(" · ") });
    }
    for (const p of lista(dati, "fuori_servizio")) {
      const nome = unaRiga(p.nome, 50) || "Stampante";
      out.fuori_servizio.push({ _ord: nome.toLowerCase(), tipo: "stampante", id: s(p.id), titolo: nome, sotto: ["fuori servizio", unaRiga(p.dove, 60)].filter(Boolean).join(" · ") });
    }
    const gruppi = []; let totale = 0;
    for (const [chiave, titolo] of GRUPPI) {
      const righe = out[chiave].slice().sort((a, b) => cmp(a._ord, b._ord) || cmp(a.id, b.id));
      if (!righe.length) continue;
      righe.forEach(x => { delete x._ord; });
      gruppi.push({ chiave, titolo, righe }); totale += righe.length;
    }
    return { oggi: od.iso, gruppi, totale };
  }
  const riassunto = res => (!res.totale ? "Oggi non hai niente da fare: tutto in ordine." : "Oggi hai " + res.totale + " " + (res.totale === 1 ? "cosa" : "cose") + " da fare.");

  const api = { compila, riassunto, SOGLIA_TONER, GIORNI_VERBALI, SOGLIA_VUOTI, GIORNI_SPEDIZIONE, GRUPPI };
  if (typeof window !== "undefined") window.OGGI = api;
  if (typeof document === "undefined" || !document.head || typeof window === "undefined" || !window.OTH || typeof getAll !== "function") return;

  /* ================= i dati del telefono ================= */
  const E = x => s(x).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const $id = id => document.getElementById(id);
  const oggiIso = () => { const n = new Date(); return n.getFullYear() + "-" + p2(n.getMonth() + 1) + "-" + p2(n.getDate()); };
  async function metaOr(k, v0) { try { const v = await getMeta(k); return v === null || v === undefined ? v0 : v; } catch (e) { return v0; } }
  async function datiOggi() {
    try { if (typeof loadPrn === "function") await loadPrn(); } catch (e) { /* senza stampanti: il resto c'è lo stesso */ }
    const nomeDi = nome => { const u = (typeof users !== "undefined" ? users : []).find(x => x.key === keyOf(nome || "")); return (u && (u.ordine || u.nome)) || nome || ""; };
    const interventi = (await getAll("interventi")).map(i => ({ id: i.uid, data_ora: i.data_ora || "", utente: nomeDi(i.utente) + ((i.altri || []).length ? " +" + i.altri.length : ""), richiesta: i.richiesta || "", stato: i.stato || "Risolto", ticket: i.ticket || "" }));
    const verbali = (await getAll("verbali")).map(v => {
      const rs = window.VER && VER.riassunto ? VER.riassunto(v.tipo, v.dati || {}) : ["", ""];
      return { id: v.uid, tipo: v.tipo, data: (v.dati || {}).data || "", persona: rs[0] || "", firme: Object.keys(v.firme || {}).filter(k => v.firme[k]),
        cartaceo: Object.keys(v.cartaceo || {}).filter(k => v.cartaceo[k]), scansione: !!v.scansione };
    });
    const pr = typeof stampanti !== "undefined" ? stampanti : [], nomeP = x => (typeof printerName === "function" ? printerName(x) : (x.nome || x.modello || "Stampante"));
    const toner = [];
    if (typeof tonerEst === "function" && typeof COLORI !== "undefined") {
      for (const st of pr) { if (st.fuori_servizio) continue; for (const c of COLORI) { const e = tonerEst(st, c[0]); if (e && e.pct !== null && e.pct !== undefined) toner.push({ id: st.uid, stampante: nomeP(st), colore: c[0], pct: e.pct }); } }
    }
    const scorte = typeof scorteNow === "function" ? scorteNow().map(x => ({ modello: x.modello, colore: x.colore, quantita: x.ora, soglia: typeof toInt === "function" ? toInt(x.soglia) : (+x.soglia || 0) })) : [];
    const tecnico = (typeof manutAll !== "undefined" ? manutAll : []).filter(x => x.stato === "Richiesto").map(x => {
      const st = pr.find(y => y.uid === x.stampante_uid); return { id: x.uid, stampante_id: x.stampante_uid, stampante: st ? nomeP(st) : "", data_ora: x.data_ora || "", problema: x.problema || "", stato: x.stato };
    });
    const ed = typeof edifici !== "undefined" ? edifici : [];
    const fuori = pr.filter(x => x.fuori_servizio).map(x => { const e = ed.find(y => y.uid === x.edificio_uid); return { id: x.uid, nome: nomeP(x), dove: [e ? e.nome : "", typeof floorLabel === "function" ? floorLabel(x.piano) : ""].filter(Boolean).join(" - ") }; });
    let presenze = [];
    try { if (window.PRES_PROM) { const fatti = await metaOr("presenzeFatte", []); presenze = PRES_PROM.promemoriaDovuti(oggiIso(), Array.isArray(fatti) ? fatti.map(String) : []); } } catch (e) { presenze = []; }
    let vuoti = [], spedizioni = [];
    try {
      if (window.REG) {
        const cambi = (await getAll("toner")).map(t => ({ colore: t.colore, data_ora: t.data_ora })), c = REG.vuotiConta(cambi, await REG.lista("vuoti"));
        vuoti = [{ toner: c.toner, vaschette: c.vaschette, ultimo_ritiro: c.ultimo_ritiro }];
        spedizioni = (await REG.lista("spedizione")).map(r => ({ id: r.uid, data: r.dati.data, a: r.dati.a, cosa: r.dati.cosa, corriere: r.dati.corriere, stato: r.dati.stato }));
      }
    } catch (e) { /* senza queste liste il resto c'è lo stesso */ }
    return { interventi, verbali, toner, scorte, tecnico, vuoti, spedizioni, fuori_servizio: fuori, presenze };
  }

  /* ================= la pagina ================= */
  const sty = document.createElement("style");
  sty.textContent = `.ogT{font-size:12px;font-weight:800;text-transform:uppercase;letter-spacing:.04em;color:var(--navy,#0b2a4a);margin:14px 0 2px}
.ogR{cursor:pointer;margin:6px 0}.ogR h3{margin:0 0 2px;font-size:16px}.ogR .meta{white-space:normal}
#oggiBanner{background:#e8f1fb;border-bottom:2px solid #7fa8d6;color:#0b2a4a;padding:10px 14px;font-weight:700;font-size:14px}`;
  document.head.appendChild(sty);
  async function vai(x) {
    try {
      if (x.tipo === "intervento") return openDetail(x.id);
      if (x.tipo === "verbale") { go("ver"); if (window.VER && VER.mostra) return VER.mostra(x.id); return; }
      if (x.tipo === "stampante") return openPrinter(x.id);
      if (x.tipo === "scorta") { go("prn"); prnTab = "d"; return renderPrn(); }
      if (x.tipo === "vuoti" || x.tipo === "spedizione") { go("oth"); setTimeout(() => { if (window.OTH) OTH.lista(x.tipo === "vuoti" ? "vuoti" : "spedizione"); }, 80); return; }
      if (x.tipo === "presenze") { go("oth"); setTimeout(() => { if (window.OTH) OTH.apriTool("presenze"); }, 80); }
    } catch (e) { /* una scheda che non si apre non deve rompere la pagina */ }
  }
  async function apri(host, indietro) {
    host.innerHTML = `<div class="row" style="align-items:center;gap:8px"><div style="flex:0 0 auto"><button class="btn sm" type="button" id="ogBack" style="margin:0">←</button></div><h2 style="margin:0;flex:1">📋 Da fare oggi</h2></div>
      <div id="ogRes"><div class="hint">Controllo…</div></div>`;
    host.querySelector("#ogBack").onclick = indietro;
    const res = host.querySelector("#ogRes");
    let r0;
    try { r0 = compila(await datiOggi(), oggiIso()); } catch (e) { res.innerHTML = `<div class="msg err">Non riesco a leggere i dati: ${E(e.message)}</div>`; return; }
    const piatte = []; let h = `<div class="hint">${E(riassunto(r0))} Tocca una riga per aprire la scheda giusta. Niente cambia da solo.</div>`;
    for (const g of r0.gruppi) {
      h += `<div class="ogT">${E(g.titolo)} (${g.righe.length})</div>` + g.righe.map(x => { piatte.push(x); return `<div class="card ogR" data-i="${piatte.length - 1}" role="button" tabindex="0"><h3>${E(x.titolo)}</h3>${x.sotto ? `<div class="meta">${E(x.sotto)}</div>` : ""}</div>`; }).join("");
    }
    res.innerHTML = h;
    res.addEventListener("click", ev => { const c = ev.target.closest(".ogR"); if (c && piatte[+c.dataset.i]) vai(piatte[+c.dataset.i]); });
    res.addEventListener("keydown", ev => { if (ev.key === "Enter") { const c = ev.target.closest(".ogR"); if (c && piatte[+c.dataset.i]) vai(piatte[+c.dataset.i]); } });
  }

  /* ---- avviso sopra le schede: una volta al giorno, «Più tardi» lo nasconde fino a domani ---- */
  async function banner() {
    let b = $id("oggiBanner");
    try {
      if ((await metaOr("oggiNascosto", "")) === oggiIso()) { if (b) b.remove(); return; }
      const r0 = compila(await datiOggi(), oggiIso());
      if (!r0.totale) { if (b) b.remove(); return; }
      if (!b) { b = document.createElement("div"); b.id = "oggiBanner"; const sb = $id("presBanner") || $id("syncBar"); if (!sb || !sb.parentNode) return; sb.parentNode.insertBefore(b, sb.nextSibling); }
      b.innerHTML = `📋 ${E(riassunto(r0))}<div style="display:flex;gap:8px;margin-top:8px"><button type="button" class="btn sm navy" id="ogbApri" style="margin:0;flex:1">Apri la lista</button><button type="button" class="btn sm" id="ogbDopo" style="margin:0;flex:1">Più tardi</button></div>`;
      $id("ogbApri").onclick = () => { const nav = document.querySelector("nav button[data-p=oth]"); if (nav) nav.click(); setTimeout(() => { if (window.OTH) OTH.apriTool("oggi"); }, 80); };
      $id("ogbDopo").onclick = async () => { try { await setMeta("oggiNascosto", oggiIso()); } catch (e) { /* niente */ } const x = $id("oggiBanner"); if (x) x.remove(); };
    } catch (e) { /* senza avviso l'app funziona lo stesso */ }
  }
  window.OGGI_BANNER = banner;
  window.OGGI.datiOggi = datiOggi;
  const parti = () => setTimeout(banner, 1500);
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", parti); else parti();
  document.addEventListener("visibilitychange", () => { if (!document.hidden) setTimeout(banner, 400); });
  OTH.addTool({ id: "oggi", icona: "📋", titolo: "Da fare oggi", sotto: "interventi aperti, verbali, toner, tecnico, presenze", open: apri });
})();
