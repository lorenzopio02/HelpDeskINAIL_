"use strict";
/* «Foglio per chi mi sostituisce» (gemello di sostituto.py del programma del PC: stesse regole, stesso risultato).
   Una pagina con quello che serve a un collega mentre sei via: interventi da seguire, tecnico Konica, stampanti con problemi,
   spedizioni in corso, a chi rivolgersi, e le istruzioni scritte da te. La parte che decide (compila) è una funzione pura:
   v3/parity_sostituto.py controlla che PC e telefono diano lo stesso risultato. Sotto c'è la pagina (strumento in «Altro»). */
(function () {
  const TITOLO = "Foglio per chi mi sostituisce", STATI_APERTI = ["Aperto", "In attesa"], SOGLIA_TONER = 20, LIMITE_GUIDA = 1500;
  const RUOLI = ["Tecnico Konica", "Assistenza", "Referente locale", "Fornitore", "Altro"];
  const SEZIONI = [["interventi", "Interventi da seguire"], ["tecnico", "Tecnico Konica da far venire"], ["stampanti", "Stampanti con problemi"], ["spedizioni", "Spedizioni in corso"], ["contatti", "A chi rivolgersi"]];
  const VUOTO = { interventi: "Nessun intervento aperto.", tecnico: "Nessun intervento del tecnico da far fare.", stampanti: "Nessuna stampante con problemi.", spedizioni: "Nessuna spedizione in corso.", contatti: "Nessun contatto in rubrica." };
  const MASSIMI = { interventi: 10, tecnico: 5, stampanti: 8, spedizioni: 6, contatti: 12 };

  const s = x => (x === null || x === undefined ? "" : String(x));
  const cp = t => Array.from(t);
  const unaRiga = (t, limite = 70) => { const x = cp(s(t).split(/\s+/).filter(Boolean).join(" ")); return x.length <= limite ? x.join("") : x.slice(0, limite - 1).join("") + "…"; };
  const num = x => (typeof x === "number" && Number.isFinite(x) ? x : null);
  const r = x => Math.floor(x + 0.5);
  const p2 = n => String(n).padStart(2, "0"), p3 = n => String(n).padStart(3, "0"), p4 = n => String(n).padStart(4, "0");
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

  function periodoTesto(dal, al) {
    const d = dataDi(dal), a = dataDi(al);
    if (d && a) return "dal " + d.it + " al " + a.it;
    if (d) return "dal " + d.it;
    if (a) return "fino al " + a.it;
    return "";
  }
  function guidaTesto(testo, limite = LIMITE_GUIDA) {
    let t = s(testo).replace(/\r\n?/g, "\n");
    t = t.split("\n").map(riga => riga.replace(/[ \t]+$/, "")).join("\n");
    t = t.replace(/\n{3,}/g, "\n\n").trim();
    const ch = cp(t);
    return ch.length <= limite ? t : ch.slice(0, limite - 1).join("").replace(/\s+$/, "") + "…";
  }
  const altreTesto = n => (n === 1 ? "…e un'altra voce." : n > 1 ? "…e altre " + n + " voci." : "");

  function compila(dati, oggi, dal, al, massimi) {
    dal = dal === undefined ? "" : dal; al = al === undefined ? "" : al;
    const od = dataDi(oggi);
    if (!od) return { oggi: "", titolo: TITOLO, da: "", dal: "", al: "", periodo: "", sezioni: [], guida: "" };
    dati = dati && typeof dati === "object" && !Array.isArray(dati) ? dati : {};
    const cap = Object.assign({}, MASSIMI);
    if (massimi && typeof massimi === "object" && !Array.isArray(massimi)) for (const k of Object.keys(massimi)) { const n = num(massimi[k]); if (Object.prototype.hasOwnProperty.call(cap, k) && n !== null && n >= 1) cap[k] = Math.trunc(n); }
    const out = {}; SEZIONI.forEach(g => { out[g[0]] = []; });
    for (const i of lista(dati, "interventi")) {
      if (!STATI_APERTI.includes(s(i.stato))) continue;
      const d = dataDi(i.data_ora), giorni = d ? od.giorni - d.giorni : 0;
      const nome = unaRiga(i.utente, 40), rich = unaRiga(i.richiesta, 80);
      const sotto = [s(i.stato), d ? daGiorni(giorni) : "", unaRiga(s(i.ticket).trim(), 24)];
      out.interventi.push({ _ord: d ? d.iso : "9999", _id: s(i.id), titolo: [nome, rich].filter(Boolean).join(" · ") || "Intervento senza testo", sotto: sotto.filter(Boolean).join(" · ") });
    }
    for (const t of lista(dati, "tecnico")) {
      if (s(t.stato) !== "Richiesto") continue;
      const d = dataDi(t.data_ora), sotto = d ? ["richiesto il " + d.it] : [];
      if (s(t.problema).trim()) sotto.push(unaRiga(t.problema, 60));
      out.tecnico.push({ _ord: d ? d.iso : "9999", _id: s(t.id), titolo: unaRiga(t.stampante, 50) || "Stampante", sotto: sotto.join(" · ") });
    }
    for (const p of lista(dati, "fuori_servizio")) {
      const nome = unaRiga(p.nome, 50) || "Stampante";
      out.stampanti.push({ _ord: "0" + nome.toLowerCase(), _id: s(p.id), titolo: nome, sotto: ["fuori servizio", unaRiga(p.dove, 60)].filter(Boolean).join(" · ") });
    }
    for (const t of lista(dati, "toner")) {
      const pct = num(t.pct);
      if (pct === null || pct > SOGLIA_TONER) continue;
      const nome = unaRiga(t.stampante, 50) || "Stampante", colore = s(t.colore);
      out.stampanti.push({ _ord: "1" + p3(Math.max(0, Math.min(999, r(pct)))) + nome.toLowerCase() + colore, _id: s(t.id),
        titolo: colore.toLowerCase() === "vaschetta" ? nome + " · vaschetta" : nome + " · toner " + colore.toLowerCase(), sotto: r(pct) > 0 ? "stimato circa " + r(pct) + "%" : "stimato finito" });
    }
    for (const sp of lista(dati, "spedizioni")) {
      const stato = s(sp.stato);
      if (stato !== "Spedito" && stato !== "Problema") continue;
      const d = dataDi(sp.data), giorni = d ? od.giorni - d.giorni : null;
      const dove = unaRiga(sp.a, 40), cosa = unaRiga(sp.cosa, 60), sotto = [stato === "Problema" ? "problema segnalato" : "in viaggio"];
      if (giorni !== null) sotto.push("spedita " + daGiorni(giorni));
      if (s(sp.corriere).trim()) sotto.push(unaRiga(sp.corriere, 30));
      if (s(sp.tracking).trim()) sotto.push("tracking " + unaRiga(sp.tracking, 40));
      if (s(sp.destinatario).trim()) sotto.push("per " + unaRiga(sp.destinatario, 40));
      out.spedizioni.push({ _ord: d ? d.iso : "9999", _id: s(sp.id), titolo: [dove ? "Spedizione a " + dove : "Spedizione", cosa].filter(Boolean).join(" · "), sotto: sotto.join(" · ") });
    }
    for (const c of lista(dati, "contatti")) {
      const nome = unaRiga(c.nome, 50);
      if (!nome) continue;
      const ruolo = s(c.ruolo), sotto = [unaRiga(ruolo, 30), unaRiga(c.sede, 30)];
      if (s(c.telefono).trim()) sotto.push("tel. " + unaRiga(c.telefono, 30));
      if (s(c.cellulare).trim()) sotto.push("cell. " + unaRiga(c.cellulare, 30));
      sotto.push(unaRiga(c.email, 50));
      const pos = RUOLI.indexOf(ruolo) >= 0 ? RUOLI.indexOf(ruolo) : 99;
      out.contatti.push({ _ord: p2(pos) + nome.toLowerCase(), _id: s(c.id), titolo: nome, sotto: sotto.filter(Boolean).join(" · ") });
    }
    const sezioni = SEZIONI.map(([chiave, titolo]) => {
      const righe = out[chiave].slice().sort((a, b) => cmp(a._ord, b._ord) || cmp(a._id, b._id));
      return { chiave, titolo, righe: righe.slice(0, cap[chiave]).map(x => ({ titolo: x.titolo, sotto: x.sotto })), altre: Math.max(0, righe.length - cap[chiave]), vuoto: VUOTO[chiave] };
    });
    const dd = dataDi(dal), aa = dataDi(al);
    return { oggi: od.iso, titolo: TITOLO, da: unaRiga(dati.nome, 60), dal: dd ? dd.it : "", al: aa ? aa.it : "", periodo: periodoTesto(dal, al), sezioni, guida: guidaTesto(dati.guida) };
  }

  const api = { compila, periodoTesto, guidaTesto, altreTesto, TITOLO, SEZIONI, MASSIMI, LIMITE_GUIDA, SOGLIA_TONER };
  if (typeof window !== "undefined") window.SOST = api;
  if (typeof document === "undefined" || !document.head || typeof window === "undefined" || !window.OTH || !window.OGGI || !window.REG || typeof getAll !== "function") return;

  /* ================= la pagina (strumento in «Altro») ================= */
  const E = x => s(x).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const $id = id => document.getElementById(id);
  const oggiIso = () => { const n = new Date(); return n.getFullYear() + "-" + p2(n.getMonth() + 1) + "-" + p2(n.getDate()); };
  const MASSIMI_TEL = { interventi: 8, tecnico: 5, stampanti: 6, spedizioni: 6, contatti: 10 };   /* sul telefono il foglio può stare su due pagine */
  const sty = document.createElement("style");
  sty.textContent = `.soT{font-size:12px;font-weight:800;text-transform:uppercase;letter-spacing:.04em;color:var(--navy,#0b2a4a);margin:14px 0 2px}
.soR{margin:6px 0}.soR h3{margin:0 0 2px;font-size:15px}.soR .meta{white-space:normal}.soV{color:#5b6b7b;font-size:14px;margin:2px 0}
#soGuida{min-height:150px}`;
  document.head.appendChild(sty);
  async function datiFoglio() {
    const base = await OGGI.datiOggi();
    const sped = (await REG.lista("spedizione")).map(x => ({ id: x.uid, data: x.dati.data, a: x.dati.a, cosa: x.dati.cosa, corriere: x.dati.corriere, tracking: x.dati.tracking, destinatario: x.dati.destinatario, stato: x.dati.stato }));
    const cont = (await REG.lista("rubrica")).map(x => ({ id: x.uid, nome: x.dati.nome, ruolo: x.dati.ruolo, sede: x.dati.sede, telefono: x.dati.telefono, cellulare: x.dati.cellulare, email: x.dati.email }));
    const g = (await REG.lista("guida")).find(x => s(x.dati.titolo).trim().toLowerCase() === TITOLO_GUIDA.toLowerCase());
    let nome = ""; try { const v = await getMeta("verbSet"); nome = s(v && v.tecnico); } catch (e) { /* niente nome */ }
    return { dati: { nome, interventi: base.interventi, tecnico: base.tecnico, fuori_servizio: base.fuori_servizio, toner: base.toner, spedizioni: sped, contatti: cont, guida: g ? g.dati.testo : "" }, guidaUid: g ? g.uid : null };
  }
  const TITOLO_GUIDA = (window.REG && REG.SOSTITUTO_TITOLO) || "Istruzioni per chi mi sostituisce";
  function html(res) {
    return `<div class="meta">${E(res.periodo ? "Assenza " + res.periodo + "." : "Scegli le date (facoltativo): compaiono in cima al foglio.")}</div>` + res.sezioni.map(g =>
      `<div class="soT">${E(g.titolo)} (${g.righe.length + g.altre})</div>` + (g.righe.length ? g.righe.map(x => `<div class="card soR"><h3>${E(x.titolo)}</h3>${x.sotto ? `<div class="meta">${E(x.sotto)}</div>` : ""}</div>`).join("") + (g.altre ? `<div class="soV">${E(altreTesto(g.altre))}</div>` : "") : `<div class="soV">${E(g.vuoto)}</div>`)).join("");
  }
  async function pdf(res) {
    const blocks = [{ t: "title", s: res.titolo }];
    const sub = [res.periodo ? "Assenza " + res.periodo : "", res.da ? "Preparato da " + res.da : "", "Aggiornato al " + res.oggi.split("-").reverse().join("/")].filter(Boolean).join(" - ");
    blocks.push({ t: "p", s: sub });
    for (const g of res.sezioni) {
      blocks.push({ t: "h", s: g.titolo.toUpperCase() });
      if (!g.righe.length) { blocks.push({ t: "p", s: g.vuoto }); continue; }
      blocks.push({ t: "list", items: g.righe.map(x => x.sotto ? x.titolo + " - " + x.sotto : x.titolo) });
      if (g.altre) blocks.push({ t: "p", s: altreTesto(g.altre) });
    }
    if (res.guida) { blocks.push({ t: "h", s: "ISTRUZIONI" }); for (const riga of res.guida.split("\n")) blocks.push(riga.trim() ? { t: "p", s: riga } : { t: "gap", h: 5 }); }
    return HDExport.makeDocPdf({ logo: await HDExport.loadLogo(), blocks, footer: "Foglio preparato dall'Help Desk" });
  }
  async function apri(host, indietro) {
    host.innerHTML = `<div class="row" style="align-items:center;gap:8px"><div style="flex:0 0 auto"><button class="btn sm" type="button" id="soBack" style="margin:0">←</button></div><h2 style="margin:0;flex:1">🧳 ${E(TITOLO)}</h2></div>
      <div class="hint">Una pagina per chi ti sostituisce: interventi aperti, tecnico, stampanti con problemi, spedizioni, contatti e le tue istruzioni. Niente parte da sola: la crei e la giri tu.</div>
      <div class="row"><div><label for="soDal">Assente dal</label><input id="soDal" type="date"></div><div><label for="soAl">fino al</label><input id="soAl" type="date"></div></div>
      <label for="soGuida">Istruzioni per chi ti sostituisce</label><textarea id="soGuida" placeholder="Es.: dove sono le chiavi dell'armadio toner, come aprire un ticket, chi chiamare per…"></textarea>
      <div class="hint">Restano salvate nella guida «${E(TITOLO_GUIDA)}» (in Altro › Guide da girare ai colleghi) e arrivano anche sul PC. Se superano ${LIMITE_GUIDA} caratteri nel foglio si accorciano.</div>
      <button class="btn" type="button" id="soSalva">💾 Salva le istruzioni</button>
      <button class="btn green" type="button" id="soPdf">📄 Crea il PDF e mandalo</button><div id="soMsg"></div>
      <div id="soRes"><div class="hint">Controllo…</div></div>`;
    $id("soBack").onclick = indietro;
    let guidaUid = null, dati = null;
    const mostra = () => { const res = compila(dati, oggiIso(), $id("soDal").value, $id("soAl").value, MASSIMI_TEL); $id("soRes").innerHTML = html(res); return res; };
    try { const d = await datiFoglio(); dati = d.dati; guidaUid = d.guidaUid; $id("soGuida").value = dati.guida; mostra(); }
    catch (e) { $id("soRes").innerHTML = `<div class="msg err">Non riesco a leggere i dati: ${E(e.message)}</div>`; return; }
    for (const id of ["soDal", "soAl"]) $id(id).addEventListener("change", mostra);
    $id("soGuida").addEventListener("input", () => { dati.guida = $id("soGuida").value; });
    $id("soSalva").onclick = async () => {
      const t = $id("soGuida").value.trim();
      if (!t) return show($id("soMsg"), "Scrivi prima le istruzioni.", true);
      try { guidaUid = await OTH.salvaRec("guida", { titolo: TITOLO_GUIDA, testo: t }, guidaUid); show($id("soMsg"), "Istruzioni salvate. Al prossimo scambio arrivano anche sul PC."); if (window.renderSync) renderSync(); }
      catch (e) { show($id("soMsg"), "Non sono riuscito a salvare: " + e.message, true); }
    };
    $id("soPdf").onclick = async () => {
      show($id("soMsg"), "Creo il PDF…");
      try { const res = compila(dati, oggiIso(), $id("soDal").value, $id("soAl").value, MASSIMI_TEL), bytes = await pdf(res), file = new File([bytes], "Foglio per chi mi sostituisce.pdf", { type: "application/pdf" }); if (await deliver(file, $id("soMsg"))) show($id("soMsg"), "File creato: " + file.name); }
      catch (e) { show($id("soMsg"), "Non sono riuscito a creare il PDF: " + e.message, true); }
    };
  }
  OTH.addTool({ id: "sostituto", icona: "🧳", titolo: TITOLO, sotto: "la pagina per chi ti sostituisce, in PDF", open: apri });
})();
