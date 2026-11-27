"use strict";
/* Scheda «Altro» del telefono: elenchi e moduli delle liste (trasferte, banco di lavoro, checklist, rubrica, linee e SIM,
   sale riunioni, apparati di rete, prese, magazzino). Le regole di pulizia, ordine e conto stanno in registri.js
   (le stesse del programma del PC). Altri moduli (giro stampanti, foto, pianta, aiuto) si agganciano con OTH.addTool. */
(function () {
  const R = window.REG, S = R.SCHEMA;
  R.attach({ getAll: () => getAll("registri"), put: r => put("registri", r), get: u => getKey("registri", u) });

  const oggi = () => localInput().slice(0, 10);
  const adesso = () => toDataOra(localInput());
  const body = () => $("othBody");
  const TOOLS = [];
  const HOOKS = {};
  let st = { v: "hub" }, F = null;       /* st = dove sono; F = stato del modulo aperto */

  const COL = {   /* colori delle etichette di stato [sfondo, testo] */
    "Da configurare": ["#e8edf3", "#33475b"], "In corso": ["#fff1d6", "#8a5200"], "Pronto": ["#d9e8fb", "#0f3d7a"], "Consegnato": ["#e6f4ea", "#14532d"],
    "Funziona": ["#e6f4ea", "#14532d"], "Da controllare": ["#fff1d6", "#8a5200"], "Guasto": ["#fde8ea", "#a91b29"],
    "Attiva": ["#e6f4ea", "#14532d"], "Sospesa": ["#fff1d6", "#8a5200"], "Cessata": ["#e8edf3", "#33475b"],
    "OK": ["#e6f4ea", "#14532d"], "Toner basso": ["#fff1d6", "#8a5200"], "Carta": ["#fff1d6", "#8a5200"], "Errore": ["#fde8ea", "#a91b29"], "Altro": ["#e8edf3", "#33475b"]
  };
  const tagStato = s => s ? `<span class="tag" style="background:${(COL[s] || COL.Altro)[0]};color:${(COL[s] || COL.Altro)[1]}">${esc(s)}</span>` : "";
  const FEM = ["voce", "checklist", "linea", "sala", "presa"];
  const nuovo = sc => (FEM.includes(sc.una) ? "Nuova " : "Nuovo ") + sc.una;
  const AUTO_LOG = ["storico", "movimenti"];     /* si riempiono da soli: si leggono e basta */
  const SCAN = { seriale: "serial", sim: "serial", imei: "imei" };

  /* ---------------- foto: ridotte a misura del file di scambio ---------------- */
  function ridimensiona(src, max, q) {
    return new Promise(resolve => {
      const url = typeof src === "string" ? src : URL.createObjectURL(src), img = new Image();
      img.onload = () => {
        const k = Math.min(1, max / Math.max(img.naturalWidth || img.width, img.naturalHeight || img.height));
        const c = document.createElement("canvas");
        c.width = Math.max(1, Math.round((img.naturalWidth || img.width) * k)); c.height = Math.max(1, Math.round((img.naturalHeight || img.height) * k));
        const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
        if (typeof src !== "string") URL.revokeObjectURL(url);
        resolve(c.toDataURL("image/jpeg", q));
      };
      img.onerror = () => { if (typeof src !== "string") URL.revokeObjectURL(url); resolve(null); };
      img.src = url;
    });
  }
  async function fotoRidotta(src) {
    let data = null;
    for (const [px, q] of [[1000, 0.8], [800, 0.7], [600, 0.6], [450, 0.5]]) {
      data = await ridimensiona(src, px, q);
      if (data && data.length <= 650000) return data;
    }
    return data;
  }

  /* ---------------- salvataggio ---------------- */
  const salvaRec = (coll, dati, uid) => R.salva(coll, dati, uid, nowIso(), oggi());
  async function modelli() { return (await R.lista("modello_cl")).map(r => r.dati); }

  /* ---------------- scheda «Altro» ---------------- */
  async function render(daCapo) {
    if (daCapo || !body().firstChild || st.v === "hub") return hub();
    if (st.v === "list") return risultati();      /* il resto (modulo aperto, strumento) resta com'è: il corpo della scheda non si cancella cambiando scheda */
  }
  async function hub() {
    st = { v: "hub" }; F = null;
    const cards = [];
    for (const c of R.COLL_ORDINE) {
      const righe = await R.lista(c);
      cards.push(`<button type="button" data-coll="${c}">${S[c].icona} ${esc(S[c].titolo)}<small>${esc(R.riepilogo(c, righe))}</small></button>`);
    }
    const tools = TOOLS.map(t => `<button type="button" data-tool="${t.id}">${t.icona} ${esc(t.titolo)}<small>${esc(t.sotto || "")}</small></button>`);
    body().innerHTML = `<h2>Altro</h2><div class="hint">Le liste e gli strumenti che non stanno nelle altre schede. Quello che scrivi qui parte verso il PC insieme al resto, da «Scambio».</div>
      <div class="vgrid" id="othGrid">${cards.join("")}</div>
      ${tools.length ? `<h2 style="margin-top:18px">Strumenti</h2><div class="vgrid" id="othTools">${tools.join("")}</div>` : ""}`;
    $("othGrid").onclick = e => { const b = e.target.closest("button[data-coll]"); if (b) lista(b.dataset.coll); };
    const T = $("othTools"); if (T) T.onclick = e => { const b = e.target.closest("button[data-tool]"); if (b) apriTool(b.dataset.tool); };
  }
  function apriTool(id) {
    const t = TOOLS.find(x => x.id === id); if (!t) return;
    st = { v: "tool", tool: id }; F = null;
    body().innerHTML = `<div id="othToolHost"></div>`;
    window.scrollTo(0, 0);
    t.open($("othToolHost"), () => hub());
  }
  const vaiHub = () => hub();

  /* ---------------- elenco ---------------- */
  const mesiOpzioni = () => { const d = new Date(), out = []; for (let i = 0; i < 18; i++) { const x = new Date(d.getFullYear(), d.getMonth() - i, 1); out.push([`${x.getFullYear()}-${pad(x.getMonth() + 1)}`, `${R.MESI[x.getMonth()]} ${x.getFullYear()}`]); } return out; };
  async function lista(coll, ripristina) {
    if (!ripristina || st.coll !== coll) st = { v: "list", coll, cerca: "", filtri: {}, mese: coll === "trasferta" ? localInput().slice(0, 7) : "" };
    else { st.v = "list"; st.cerca = st.cerca || ""; st.filtri = st.filtri || {}; }
    F = null;
    const sc = S[coll];
    const filtri = sc.filtri.map(f => {
      if (f === "@sotto_soglia") return `<label class="chk"><input type="checkbox" data-f="${f}"> Solo quelli sotto soglia</label>`;
      if (f === "@senza_apparecchio") return `<label class="chk"><input type="checkbox" data-f="${f}"> Solo linee senza apparecchio</label>`;
      const c = sc.campi.find(x => x.k === f), opz = c.t === "sede" ? sediList : c.opz;
      return `<div><label>${esc(c.l.split(" (")[0])}</label><select data-f="${f}"><option value="">Tutti</option>${opz.map(o => `<option>${esc(o)}</option>`).join("")}</select></div>`;
    });
    const sel = filtri.filter(x => x.startsWith("<div>")), chk = filtri.filter(x => !x.startsWith("<div>"));
    let extra = "";
    if (coll === "trasferta") extra = `<div class="vbox card"><label>Mese</label><select id="oMese"><option value="">Tutti i mesi</option>${mesiOpzioni().map(m => `<option value="${m[0]}">${m[1]}</option>`).join("")}</select>
      <div class="row"><div><button class="btn navy" type="button" data-a="pdfmese">📄 PDF del mese</button></div><div><button class="btn" type="button" data-a="calall">📅 Calendario</button></div></div>
      <div class="hint">Il PDF ha il totale dei km e degli importi spesi, con le foto degli scontrini in fondo.</div></div>`;
    if (coll === "checklist") extra = `<div class="row"><div><button class="btn" type="button" data-a="modello" data-t="Nuovo arrivo">Voci «Nuovo arrivo»</button></div><div><button class="btn" type="button" data-a="modello" data-t="Cessazione">Voci «Cessazione»</button></div></div>`;
    body().innerHTML = `<div class="row" style="align-items:center;gap:8px"><div style="flex:0 0 auto"><button class="btn sm" type="button" data-a="hub" style="margin:0">←</button></div><h2 style="margin:0;flex:1">${sc.icona} ${esc(sc.titolo)}</h2></div>
      <button class="btn green" type="button" data-a="new">＋ ${esc(nuovo(sc))}</button>
      ${extra}
      <input id="oSearch" type="search" placeholder="Cerca…" style="margin-top:10px" autocomplete="off">
      ${sel.length ? `<div class="row">${sel.join("")}</div>` : ""}${chk.join("")}
      <div class="hint" id="oSum"></div><div id="oRes"></div><div id="oMsg"></div>`;
    $("oSearch").value = st.cerca;
    if ($("oMese")) $("oMese").value = st.mese;
    body().querySelectorAll("[data-f]").forEach(el => { const v = st.filtri[el.dataset.f]; if (el.type === "checkbox") el.checked = !!v; else el.value = v || ""; });
    await risultati();
  }
  async function risultati() {
    const coll = st.coll; if (!coll || !$("oRes")) return;
    let righe = await R.lista(coll);
    if (coll === "trasferta" && st.mese) righe = righe.filter(r => (r.dati.data || "").startsWith(st.mese + "-"));
    righe = R.ordina(coll, R.filtra(coll, righe, st.filtri).filter(r => R.corrisponde(coll, r.dati, st.cerca)));
    $("oSum").textContent = righe.length ? R.riepilogo(coll, righe) : "";
    $("oRes").innerHTML = righe.length ? righe.map(r => scheda(coll, r)).join("") : `<div class="hint">Niente da mostrare${st.cerca || Object.values(st.filtri).some(Boolean) ? " con questi filtri" : " per ora"}.</div>`;
  }
  const tel = n => n ? `<a class="btn sm navy" href="tel:${esc(n.replace(/[^0-9+]/g, ""))}" style="display:inline-block;margin:4px 6px 0 0">📞 ${esc(n)}</a>` : "";
  function scheda(coll, r) {
    const d = r.dati, righe = [];
    let bottoni = "", testa = "";
    if (coll === "trasferta") {
      const km = d.km ? R.numIt(d.km) + " km" : "", sp = d.speso ? R.numIt(d.speso, true) : "";
      righe.push([d.tipo, [d.partenza, d.arrivo].filter(Boolean).join(" – "), km, sp && "speso " + sp, d.scontrino && d.scontrino.length ? "🧾 " + d.scontrino.length : ""].filter(Boolean).join(" · "));
      bottoni = `<button class="btn sm" type="button" data-a="cal" data-u="${r.uid}">📅 Calendario</button>`;
    } else if (coll === "banco") {
      testa = tagStato(d.stato);
      if (d.ticket) righe.push("Ticket " + d.ticket);
      if (d.data_in) righe.push("Arrivato il " + R.dataIt(d.data_in) + (d.data_fine ? " · consegnato il " + R.dataIt(d.data_fine) : ""));
      const pross = R.bancoProssimo(d.stato);
      if (pross !== d.stato) bottoni = `<button class="btn sm green" type="button" data-a="avanza" data-u="${r.uid}">Passa a «${esc(pross)}»</button>`;
    } else if (coll === "checklist") {
      const [f, t] = R.checksProgresso(d.voci);
      righe.push(`<span class="tbBig${f < t ? "" : ""}" style="margin:6px 0"><b style="width:${t ? Math.round(f * 100 / t) : 0}%;background:${f === t && t ? "#2c954b" : "#1f6fd1"}"></b></span>${f} di ${t} fatte`);
    } else if (coll === "rubrica") {
      bottoni = tel(d.telefono) + tel(d.cellulare) + (d.email ? `<a class="btn sm" href="mailto:${esc(d.email)}" style="display:inline-block;margin:4px 6px 0 0">✉ ${esc(d.email)}</a>` : "");
    } else if (coll === "linea") {
      testa = tagStato(d.stato);
      righe.push([d.sim && "SIM " + d.sim, d.apparecchio && "su " + d.apparecchio, R.senzaApparecchio(d) && "senza apparecchio"].filter(Boolean).join(" · "));
      bottoni = tel(d.numero);
    } else if (coll === "sala") {
      if (d.capienza) righe.push(d.capienza + " posti");
      if (d.problemi && d.problemi.length) righe.push(`⚠ ${d.problemi.length} problemi segnati`);
    } else if (coll === "rete") {
      testa = tagStato(d.stato);
      righe.push([d.modello, d.seriale && "S/N " + d.seriale, d.ip].filter(Boolean).join(" · "));
    } else if (coll === "presa") {
      if (d.sede) righe.push(d.sede);
    } else if (coll === "materiale") {
      const bassa = R.scortaBassa(d);
      testa = `<span class="tag" style="background:${bassa ? "#fde8ea" : "#e6f4ea"};color:${bassa ? "#a91b29" : "#14532d"};font-size:15px">${esc(d.quantita || "0")} ${String(d.quantita || "0").trim() === "1" ? "pezzo" : "pezzi"}</span>${bassa ? `<span class="tag" style="background:#fde8ea;color:#a91b29">sotto soglia (${esc(d.soglia || "0")})</span>` : ""}`;
      bottoni = `<button class="btn sm green" type="button" data-a="consegna" data-u="${r.uid}">− Consegna</button> <button class="btn sm" type="button" data-a="carico" data-u="${r.uid}">+ Carico</button>`;
    }
    const sotto = R.sotto(coll, d);
    return `<div class="card oc" data-u="${r.uid}"><h3>${esc(R.titolo(coll, d))}</h3>${testa ? `<div>${testa}</div>` : ""}${sotto ? `<div class="meta">${esc(sotto)}</div>` : ""}${righe.filter(Boolean).map(x => `<div class="meta">${x.startsWith("<") ? x : esc(x)}</div>`).join("")}${bottoni ? `<div class="obt">${bottoni}</div>` : ""}</div>`;
  }

  /* ---------------- moduli ---------------- */
  const NUMERICI = ["n", "e", "i"];
  function valoreCasella(c, v) {
    if (v == null || v === "") return "";
    if (c.t === "n") return R.numIt(v);
    if (c.t === "e") return R.numIt(v, true).replace(" €", "");
    return String(v);
  }
  function campoHtml(c, d) {
    const id = "of_" + c.k, v = d[c.k], t = c.t, lab = `<label for="${id}">${esc(c.l)}${c.r ? " *" : ""}</label>`;
    const scan = SCAN[c.k] ? ` data-scan="${SCAN[c.k]}"` : "";
    if (t === "b") return `<label class="chk"><input type="checkbox" id="${id}" ${v ? "checked" : ""}> ${esc(c.l)}</label>`;
    if (t === "a") return `${lab}<textarea id="${id}" rows="3">${esc(v || "")}</textarea>`;
    if (t === "s") return `${lab}<select id="${id}">${c.opz.map(o => `<option${o === (v || c.default) ? " selected" : ""}>${esc(o)}</option>`).join("")}</select>`;
    if (t === "d") return `${lab}<input id="${id}" type="date" value="${esc(v || "")}">`;
    if (t === "o") return `${lab}<input id="${id}" type="time" value="${esc(v || "")}">`;
    if (t === "tel") return `${lab}<input id="${id}" type="tel" value="${esc(v || "")}" autocomplete="off">`;
    if (t === "mail") return `${lab}<input id="${id}" type="email" value="${esc(v || "")}" autocapitalize="off" autocomplete="off">`;
    if (NUMERICI.includes(t)) return `${lab}<input id="${id}" type="text" inputmode="${t === "i" ? "numeric" : "decimal"}" value="${esc(valoreCasella(c, v))}" autocomplete="off">`;
    if (t === "c") return `${lab}<div id="${id}" class="ochk"></div><div class="row"><div><input id="${id}_n" type="text" placeholder="Aggiungi una voce" autocomplete="off"></div><div style="flex:0 0 auto"><button class="btn sm" type="button" data-a="addcheck" data-k="${c.k}" style="margin-top:0;height:100%">＋</button></div></div>`;
    if (t === "g") return `${lab}<div id="${id}" class="olog"></div>` + (AUTO_LOG.includes(c.k) ? "" : `<div class="row"><div><input id="${id}_n" type="text" placeholder="Scrivi e tocca ＋" autocomplete="off"></div><div style="flex:0 0 auto"><button class="btn sm" type="button" data-a="addlog" data-k="${c.k}" style="margin-top:0;height:100%">＋</button></div></div>`);
    if (t === "f") return `${lab}<div id="${id}" class="thumbs"></div><label class="btn">📷 Aggiungi foto<input type="file" accept="image/*" data-a="foto" data-k="${c.k}" multiple></label>`;
    return `${lab}<input id="${id}" type="text" value="${esc(v || "")}" autocomplete="off"${scan}>`;
  }
  function modulo(coll, rec, prefill) {
    const sc = S[coll], d = rec ? rec.dati : R.puliscRecord(coll, Object.assign({}, prefill || {}), oggi());
    st = Object.assign({ cerca: "", filtri: {}, mese: "" }, st, { v: "form", coll, uid: rec ? rec.uid : null });
    F = { coll, rec, checks: {}, logs: {}, fotos: {}, dopo: null };
    for (const c of sc.campi) { if (c.t === "c") F.checks[c.k] = (d[c.k] || []).map(x => ({ t: x.t, ok: x.ok })); if (c.t === "g") F.logs[c.k] = (d[c.k] || []).slice(); if (c.t === "f") F.fotos[c.k] = (d[c.k] || []).slice(); }
    if (coll === "checklist" && !rec && !F.checks.voci.length) vociPer(d.tipo || "Nuovo arrivo");
    let html = "", i = 0;
    const cs = sc.campi;
    while (i < cs.length) {
      const c = cs[i], n = cs[i + 1];
      if (n && c.t === n.t && ["o", "n", "e", "i", "d"].includes(c.t) && !(coll === "banco")) { html += `<div class="row"><div>${campoHtml(c, d)}</div><div>${campoHtml(n, d)}</div></div>`; i += 2; }
      else { html += campoHtml(c, d); i++; }
    }
    body().innerHTML = `<div class="row" style="align-items:center;gap:8px"><div style="flex:0 0 auto"><button class="btn sm" type="button" data-a="indietro" style="margin:0">←</button></div><h2 style="margin:0;flex:1">${sc.icona} ${rec ? "Modifica " + esc(sc.una) : esc(nuovo(sc))}</h2></div>
      <div id="oForm">${html}</div><div id="oErr"></div>
      <button class="btn green" type="button" data-a="salva">Salva</button>
      ${rec && coll === "trasferta" ? `<button class="btn" type="button" data-a="cal" data-u="${rec.uid}">📅 Aggiungi al calendario</button>` : ""}
      ${rec && HOOKS.extra ? HOOKS.extra(coll, rec) : ""}
      ${rec ? `<button class="btn red" type="button" data-a="elimina">Elimina</button>` : ""}
      <button class="btn" type="button" data-a="indietro">Annulla</button>`;
    for (const c of sc.campi) {
      if (c.t === "c") disegnaChecks(c.k); if (c.t === "g") disegnaLog(c.k); if (c.t === "f") disegnaFoto(c.k);
    }
    for (const c of sc.campi) { const el = $("of_" + c.k); if (!el) continue; if (c.t === "p") autoComplete(el, userItems); if (c.t === "sede") autoComplete(el, sedeItems); }
    if (coll === "checklist" && !rec) { const t = $("of_tipo"); if (t) t.onchange = () => { vociPer(t.value); disegnaChecks("voci"); }; }
    window.scrollTo(0, 0);
  }
  async function vociPer(tipo) { F.checks.voci = R.vociDaModello(tipo, await modelli()); disegnaChecks("voci"); }
  function disegnaChecks(k) {
    const el = $("of_" + k); if (!el) return;
    const v = F.checks[k];
    el.innerHTML = v.map((x, i) => `<div class="vr"><label class="chk" style="margin:0;flex:1"><input type="checkbox" data-i="${i}" ${x.ok ? "checked" : ""}> <span>${esc(x.t)}</span></label><button class="x" type="button" data-a="delcheck" data-k="${k}" data-i="${i}" aria-label="Togli">×</button></div>`).join("") || `<div class="hint">Nessuna voce: aggiungine una qui sotto.</div>`;
    el.querySelectorAll("input[type=checkbox]").forEach(cb => cb.onchange = () => { v[+cb.dataset.i].ok = cb.checked ? 1 : 0; });
  }
  function disegnaLog(k) {
    const el = $("of_" + k); if (!el) return;
    const v = F.logs[k];
    el.innerHTML = v.length ? v.slice().reverse().map(x => `<div class="meta" style="padding:4px 0;border-bottom:1px solid #e6edf4">${esc(x.d ? R.dataIt(x.d.slice(0, 10)) + (x.d.length > 10 ? " " + x.d.slice(11) : "") + " — " : "")}${esc(x.t)}</div>`).join("") : `<div class="hint">Ancora niente.</div>`;
  }
  function disegnaFoto(k) {
    const el = $("of_" + k); if (!el) return;
    el.innerHTML = F.fotos[k].map((p, i) => `<div><img src="${p.data}" alt=""><button class="x" type="button" data-a="delfoto" data-k="${k}" data-i="${i}">×</button>${window.FOTO ? `<button class="edf" type="button" data-a="annota" data-k="${k}" data-i="${i}" aria-label="Disegna sopra la foto">✏</button>` : ""}</div>`).join("");
  }
  function raccogli() {
    const out = {};
    for (const c of S[F.coll].campi) {
      const el = $("of_" + c.k), t = c.t;
      if (t === "c") out[c.k] = F.checks[c.k]; else if (t === "g") out[c.k] = F.logs[c.k]; else if (t === "f") out[c.k] = F.fotos[c.k];
      else if (t === "b") out[c.k] = el && el.checked ? 1 : 0;
      else out[c.k] = el ? el.value : "";
    }
    return out;
  }
  const MSG_ERR = { d: "«%»: scrivi una data valida.", o: "«%»: scrivi l'ora come 08:30.", n: "«%»: scrivi un numero (per esempio 45 oppure 12,5).", e: "«%»: scrivi una cifra in euro (per esempio 12,50).", i: "«%»: scrivi un numero intero.", mail: "«%»: l'indirizzo email non va bene." };
  async function salvaModulo() {
    const coll = F.coll, rec = F.rec, grezzo = raccogli(), pulito = R.puliscRecord(coll, grezzo, "");
    const errori = [];
    for (const c of S[coll].campi) if (["d", "o", "n", "e", "i", "mail"].includes(c.t) && R.unaRiga(grezzo[c.k]) && !pulito[c.k]) errori.push(MSG_ERR[c.t].replace("%", c.l.split(" (")[0]));
    for (const c of S[coll].campi) if (c.t === "p" && pulito[c.k]) pulito[c.k] = normName(pulito[c.k]);
    errori.push(...R.valida(coll, pulito));
    if (errori.length) { $("oErr").innerHTML = `<div class="msg err">${errori.map(esc).join("<br>")}</div>`; $("oErr").scrollIntoView({ block: "center" }); return false; }
    let dati = pulito;
    const ora = adesso();
    if (coll === "banco") {
      if (rec) { const vecchio = rec.dati, nuovo = dati.stato; dati.stato = vecchio.stato; dati.storico = vecchio.storico || dati.storico || []; dati = R.bancoImposta(dati, nuovo, ora); }
      else { dati.storico = R.logAggiungi([], `Arrivato (${dati.stato})`, ora); if (dati.stato === "Consegnato" && !dati.data_fine) dati.data_fine = ora.slice(0, 10); }
    }
    if (coll === "materiale" && rec) dati.movimenti = rec.dati.movimenti || dati.movimenti || [];
    const uid = await salvaRec(coll, dati, rec ? rec.uid : null);
    if (window.renderSync) renderSync();
    return uid;
  }

  /* ---------------- azioni (tocchi) ---------------- */
  async function trovaRec(uid) { return (await R.lista(st.coll || "")).find(r => r.uid === uid) || (await getKey("registri", uid)); }
  async function creaIcs(righe, nome) {
    const testo = R.ics(righe, new Date().toISOString());
    const file = new File([testo], nome, { type: "text/calendar" });
    return deliver(file, $("oMsg") || $("oErr") || document.createElement("div"));
  }
  async function pdfMese(anno, mese) {
    const righe = await R.lista("trasferta");
    const { voci, tot } = R.trasferteMese(righe, anno, mese);
    const nomeMese = `${R.MESI[mese - 1]} ${anno}`;
    const rows = voci.map(r => { const d = r.dati; return [R.dataIt(d.data), d.tipo || "", [d.sede, d.luogo].filter(Boolean).join(" · "), [d.partenza, d.arrivo].filter(Boolean).join(" – "), R.numIt(d.km), d.speso ? R.numIt(d.speso, true) : "", d.motivo || "", d.scontrino && d.scontrino.length ? d.scontrino.length + " in fondo" : ""]; });
    const foto = [], dida = [];
    for (const r of voci) for (const f of r.dati.scontrino || []) {
      try { foto.push(await HDExport.toJpegImg(f.data, 1400, 0.85)); dida.push(`${R.dataIt(r.dati.data)} · ${[r.dati.sede, r.dati.luogo].filter(Boolean).join(" · ")}${r.dati.speso ? " · " + R.numIt(r.dati.speso, true) : ""}`); } catch (e) { /* foto illeggibile: la salto */ }
    }
    const totale = `TOTALE: ${tot.n} ${tot.n === 1 ? "trasferta" : "trasferte"} · ${R.kmTesto(tot.km10)} km · importo speso ${R.euroTesto(tot.cent)}`;
    const blocks = [{ t: "title", s: `Trasferte di ${nomeMese}` }];
    if (voci.length) blocks.push({ t: "table", head: ["Data", "Tipo", "Dove", "Orario", "Km", "Speso", "Motivo", "Scontrini"], weights: [22, 24, 55, 30, 18, 24, 70, 28], rows }, { t: "gap", h: 6 }, { t: "p", bold: true, s: totale });
    else blocks.push({ t: "p", s: "Nessuna trasferta in questo mese." });
    return HDExport.makeDocPdf({ logo: await HDExport.loadLogo(), blocks, photos: foto, photoTitle: "SCONTRINI ALLEGATI", photoCaps: dida, footer: "Copia generata dal telefono il " + fmtDt(adesso()) });
  }
  function scegliMese(titolo) {
    return new Promise(resolve => {
      const m = $("modal"), d = new Date();
      m.innerHTML = `<div class="card"><h3>${esc(titolo)}</h3><label>Mese</label><select id="pmM">${R.MESI.map((x, i) => `<option value="${i + 1}"${i === d.getMonth() ? " selected" : ""}>${x}</option>`).join("")}</select>
        <label>Anno</label><select id="pmA">${[0, 1, 2, 3].map(k => `<option>${d.getFullYear() - k}</option>`).join("")}<option>${d.getFullYear() + 1}</option></select>
        <button class="btn green" type="button" id="pmOk">Crea il PDF</button><button class="btn" type="button" id="pmNo">Annulla</button></div>`;
      m.classList.remove("hidden");
      $("pmOk").onclick = () => { const r = [+$("pmA").value, +$("pmM").value]; m.classList.add("hidden"); resolve(r); };
      $("pmNo").onclick = () => { m.classList.add("hidden"); resolve(null); };
    });
  }
  function chiediPezzi(rec, segno) {
    return new Promise(resolve => {
      const m = $("modal"), d = rec.dati;
      m.innerHTML = `<div class="card"><h3>${segno < 0 ? "Consegna" : "Carico"}: ${esc(d.nome)}</h3><div class="meta">Ne restano ${esc(d.quantita || "0")}.</div>
        <label>Quanti pezzi</label><input id="mpN" type="text" inputmode="numeric" value="1">
        <label>${segno < 0 ? "A chi lo consegni" : "Da chi / bolla"}</label><input id="mpC" type="text" autocomplete="off">
        <div id="mpE"></div><button class="btn green" type="button" id="mpOk">${segno < 0 ? "Consegna" : "Registra il carico"}</button><button class="btn" type="button" id="mpNo">Annulla</button></div>`;
      m.classList.remove("hidden");
      if (segno < 0) autoComplete($("mpC"), userItems);
      $("mpOk").onclick = () => {
        const n = parseInt(R.puliscInt($("mpN").value), 10);
        if (!(n > 0)) return show($("mpE"), "Scrivi quanti pezzi (un numero maggiore di zero).", true);
        if (segno < 0 && n > (parseInt(d.quantita || "0", 10) || 0)) return show($("mpE"), `Ne restano solo ${d.quantita || 0}.`, true);
        const chi = $("mpC").value.trim(); m.classList.add("hidden"); resolve({ n, chi: segno < 0 ? normName(chi) : chi });
      };
      $("mpNo").onclick = () => { m.classList.add("hidden"); resolve(null); };
    });
  }
  async function modelloChecklist(tipo) {
    const lista_ = await R.lista("modello_cl"), esistente = lista_.find(r => r.dati.tipo === tipo);
    const voci = R.vociDaModello(tipo, await modelli());
    const m = $("modal");
    m.innerHTML = `<div class="card"><h3>Voci della checklist «${esc(tipo)}»</h3><div class="hint">Una voce per riga. Valgono per le checklist nuove (quelle già fatte non cambiano).</div>
      <textarea id="mcT" rows="12">${esc(voci.map(x => x.t).join("\n"))}</textarea><div id="mcE"></div>
      <button class="btn green" type="button" id="mcOk">Salva</button><button class="btn" type="button" id="mcNo">Annulla</button></div>`;
    m.classList.remove("hidden");
    $("mcNo").onclick = () => m.classList.add("hidden");
    $("mcOk").onclick = async () => {
      const nuove = R.puliscChecks($("mcT").value.split("\n").map(t => ({ t, ok: 0 })));
      if (!nuove.length) return show($("mcE"), "Scrivi almeno una voce.", true);
      await salvaRec("modello_cl", { tipo, voci: nuove }, esistente ? esistente.uid : null);
      m.classList.add("hidden"); show($("oMsg"), `Voci «${tipo}» salvate (${nuove.length}).`);
    };
  }

  async function clic(e) {
    const a = e.target.closest("[data-a]");
    if (!a) {
      const c = e.target.closest(".oc");
      if (c && !e.target.closest("a")) { const r = await trovaRec(c.dataset.u); if (r) modulo(st.coll, r); }
      return;
    }
    const act = a.dataset.a;
    if (a.tagName === "INPUT") return;      /* il campo foto si gestisce con onchange */
    e.stopPropagation();
    if (act === "hub") return vaiHub();
    if (act === "new") return modulo(st.coll, null);
    if (act === "indietro") return lista(st.coll, true);
    if (act === "salva") { const u = await salvaModulo(); if (u) { const dopo = F.dopo; await lista(st.coll, true); if (dopo) dopo(u); } return; }
    if (act === "elimina") { if (!confirm("Eliminare questa voce dal telefono? (Al prossimo scambio sparisce anche dal PC.)")) return; await R.elimina(F.rec.uid, nowIso()); if (window.renderSync) renderSync(); return lista(st.coll, true); }
    if (act === "addcheck") { const i = $("of_" + a.dataset.k + "_n"), t = R.unaRiga(i.value, 120); if (t) { F.checks[a.dataset.k].push({ t, ok: 0 }); i.value = ""; disegnaChecks(a.dataset.k); } return; }
    if (act === "delcheck") { F.checks[a.dataset.k].splice(+a.dataset.i, 1); return disegnaChecks(a.dataset.k); }
    if (act === "addlog") { const i = $("of_" + a.dataset.k + "_n"); F.logs[a.dataset.k] = R.logAggiungi(F.logs[a.dataset.k], i.value, adesso()); i.value = ""; return disegnaLog(a.dataset.k); }
    if (act === "delfoto") { F.fotos[a.dataset.k].splice(+a.dataset.i, 1); return disegnaFoto(a.dataset.k); }
    if (act === "annota") {
      const k = a.dataset.k, i = +a.dataset.i, p = F.fotos[k][i]; if (!p) return;
      const nuova = await FOTO.annota(p.data); if (nuova) { const r = await fotoRidotta(nuova); if (r) F.fotos[k][i] = { nome: p.nome, data: r }; disegnaFoto(k); }
      return;
    }
    if (act === "pdfmese") {
      const sel = st.mese ? st.mese.split("-").map(Number) : null, scelta = sel || await scegliMese("PDF delle trasferte");
      if (!scelta) return;
      show($("oMsg"), "Creo il PDF…");
      try { const bytes = await pdfMese(scelta[0], scelta[1]); const file = new File([bytes], `Trasferte ${R.MESI[scelta[1] - 1]} ${scelta[0]}.pdf`, { type: "application/pdf" }); if (await deliver(file, $("oMsg"))) show($("oMsg"), `File creato: ${file.name}`); }
      catch (err) { show($("oMsg"), "Non sono riuscito a creare il PDF: " + err.message, true); }
      return;
    }
    if (act === "cal" || act === "calall") {
      const righe = act === "cal" ? [await trovaRec(a.dataset.u)].filter(Boolean) : (await R.lista("trasferta")).filter(r => r.dati.data);
      if (!righe.length) return show($("oMsg") || $("oErr"), "Non c'è niente con una data da mettere nel calendario.", true);
      const ok = await creaIcs(righe, act === "cal" ? "Appuntamento.ics" : "Trasferte e appuntamenti.ics");
      if (ok) show($("oMsg") || $("oErr"), "Calendario pronto: aprilo e scegli «Aggiungi al calendario».");
      return;
    }
    if (act === "avanza") {
      const r = await trovaRec(a.dataset.u); if (!r) return;
      const nuovo = R.bancoProssimo(r.dati.stato);
      await salvaRec("banco", R.bancoImposta(r.dati, nuovo, adesso()), r.uid);
      await risultati(); if (window.renderSync) renderSync();
      if (nuovo === "Consegnato" && HOOKS.bancoConsegnato) HOOKS.bancoConsegnato(r.uid);
      return;
    }
    if (act === "consegna" || act === "carico") {
      const r = await trovaRec(a.dataset.u); if (!r) return;
      const segno = act === "consegna" ? -1 : 1, x = await chiediPezzi(r, segno); if (!x) return;
      try {
        const nuovo = R.matSposta(r.dati, segno * x.n, x.chi, adesso(), "");
        await salvaRec("materiale", nuovo, r.uid); await risultati(); if (window.renderSync) renderSync();
        show($("oMsg"), `${segno < 0 ? "Consegnati" : "Caricati"} ${x.n}: ora ne restano ${nuovo.quantita}.` + (R.scortaBassa(nuovo) ? " ⚠ Sei sotto la soglia." : ""));
        if (segno < 0 && HOOKS.materialeConsegnato) HOOKS.materialeConsegnato(r.uid, x.n, x.chi, nuovo);
      } catch (err) { show($("oMsg"), err.message, true); }
      return;
    }
    if (act === "modello") return modelloChecklist(a.dataset.t);
    if (act === "verbale") { const r = await trovaRec(a.dataset.u); if (r) verbaleBanco(r, false); return; }
  }

  function cambio(e) {
    const el = e.target;
    if (el.dataset && el.dataset.a === "foto") {
      const k = el.dataset.k, files = [...el.files]; el.value = "";
      (async () => {
        for (const f of files) {
          if (F.fotos[k].length >= (S[F.coll].campi.find(c => c.k === k).max || 3)) { show($("oErr"), "Al massimo " + (S[F.coll].campi.find(c => c.k === k).max || 3) + " foto.", true); break; }
          const data = await fotoRidotta(f);
          if (data) F.fotos[k].push({ nome: `foto_${Date.now()}_${F.fotos[k].length + 1}.jpg`, data });
        }
        disegnaFoto(k);
      })();
      return;
    }
    if (el.id === "oMese") { st.mese = el.value; return risultati(); }
    if (el.dataset && el.dataset.f) { st.filtri[el.dataset.f] = el.type === "checkbox" ? el.checked : el.value; return risultati(); }
  }
  function scrittura(e) { if (e.target.id === "oSearch") { st.cerca = e.target.value; risultati(); } }

  function init() {
    const b = body(); if (!b) return;
    b.addEventListener("click", clic); b.addEventListener("change", cambio); b.addEventListener("input", scrittura);
  }
  function addTool(t) { TOOLS.push(t); }
  /* ---- dal banco di lavoro e dal magazzino ai verbali (la persona, l'apparato e il ticket arrivano già scritti) ---- */
  const utenteDi = nome => (window.users || []).find(x => x.key === keyOf(nome || "")) || {};
  async function verbaleBanco(r, chiedi) {
    if (!window.VER) return;
    if (chiedi && (await VER.ask3("Consegnato", "Creo adesso il verbale di consegna, già compilato con la persona e l'apparato?", ["Sì, crea il verbale", "No, grazie"])) !== 0) return;
    const d = r.dati, u = utenteDi(d.persona);
    VER.apriNuovo("presa_in_carico", { tipologia: ({ PC: "Notebook", Cellulare: "Smartphone" })[d.tipo] || "Altro", marca_modello: d.modello || "", seriale: d.seriale || "",
      utente: u.matricola ? `${d.persona} (matricola ${u.matricola})` : (d.persona || ""), inc: VER.chiaveTicket(d.ticket) });
  }
  HOOKS.bancoConsegnato = async uid => { const r = await trovaRec(uid); if (r) verbaleBanco(r, true); };
  HOOKS.materialeConsegnato = async (uid, n, chi, nuovo) => {
    if (!chi || !window.VER) return;
    if ((await VER.ask3("Consegnato", `Metto il pezzo nel verbale di assegnazione di ${chi}?`, ["Sì, crea il verbale", "No, grazie"])) !== 0) return;
    VER.apriNuovo("assegnazione", { utente: chi, matricola: utenteDi(chi).matricola || "", dotazione: [{ tipo: "Altro", modello: (nuovo.nome || "") + (n > 1 ? ` (x${n})` : ""), codice: "", iccid: "", numero: "" }] });
  };
  HOOKS.extra = (coll, rec) => coll === "banco" ? `<button class="btn" type="button" data-a="verbale" data-u="${esc(rec.uid)}">📝 Crea il verbale di consegna</button>`
    : coll === "checklist" ? `<div class="hint">📄 Il Word di restituzione apparati si crea dal programma sul PC (Altro › Checklist › «Word di restituzione…»): dal telefono il Word non si può creare.</div>` : "";

  window.OTH = { lista_: coll => R.lista(coll), salva_: (coll, dati, uid) => salvaRec(coll, dati, uid), render, hub, lista, modulo, addTool, apriTool, hooks: HOOKS, ridimensiona, fotoRidotta, salvaRec, oggi, adesso, tagStato, pdfMese, init, _st: () => st, _F: () => F };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
